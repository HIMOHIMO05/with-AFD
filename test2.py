import io
import traceback
from datetime import datetime

import numpy as np
import pandas as pd
from flask import Flask, jsonify, render_template, request, send_file
from scipy.linalg import eigh

app = Flask(__name__)


class AFD:
    def __init__(self):
        self.W = None
        self.B = None
        self.WinvB = None
        self.eigenvalues = None
        self.eigenvectors = None
        self.explainedvarianceratio = None
        self.axes = None
        self.classmeans = None
        self.globalmean = None
        self.maxaxes = None
        self.classes = None

    def fit(self, X, y):
        X = np.array(X, dtype=float)
        y = np.array(y)

        n_samples, n_features = X.shape
        classes = np.unique(y)
        n_classes = len(classes)

        self.classes = classes.tolist()
        self.globalmean = np.mean(X, axis=0)

        self.W = np.zeros((n_features, n_features))
        self.classmeans = {}

        for c in classes:
            Xc = X[y == c]
            meanc = np.mean(Xc, axis=0)
            self.classmeans[str(c)] = meanc
            Xc_centered = Xc - meanc
            self.W += Xc_centered.T @ Xc_centered

        self.B = np.zeros((n_features, n_features))
        for c in classes:
            Xc = X[y == c]
            nc = len(Xc)
            meanc = self.classmeans[str(c)]
            diff = (meanc - self.globalmean).reshape(-1, 1)
            self.B += nc * diff @ diff.T

        reg = 1e-6 * np.trace(self.W) / n_features if n_features > 0 else 1e-6
        Wreg = self.W + reg * np.eye(n_features)

        self.WinvB = np.linalg.solve(Wreg, self.B)

        try:
            self.eigenvalues, self.eigenvectors = np.linalg.eig(self.WinvB)
            self.eigenvalues = np.real(self.eigenvalues)
            self.eigenvectors = np.real(self.eigenvectors)
        except np.linalg.LinAlgError:
            try:
                self.eigenvalues, self.eigenvectors = eigh(self.B, Wreg)
            except Exception:
                Winv = np.linalg.pinv(Wreg)
                M = Winv @ self.B
                self.eigenvalues, self.eigenvectors = np.linalg.eig(M)
                self.eigenvalues = np.real(self.eigenvalues)
                self.eigenvectors = np.real(self.eigenvectors)

        idx = np.argsort(self.eigenvalues)[::-1]
        self.eigenvalues = self.eigenvalues[idx]
        self.eigenvectors = self.eigenvectors[:, idx]

        valid_idx = self.eigenvalues > 1e-10
        self.eigenvalues = self.eigenvalues[valid_idx]
        self.eigenvectors = self.eigenvectors[:, valid_idx]

        total = np.sum(self.eigenvalues)
        self.explainedvarianceratio = (
            self.eigenvalues / total if total > 0 else np.zeros_like(self.eigenvalues)
        )

        self.maxaxes = min(n_classes - 1, n_features, len(self.eigenvalues))
        self.maxaxes = max(1, self.maxaxes)

        self.eigenvalues = self.eigenvalues[:self.maxaxes]
        self.eigenvectors = self.eigenvectors[:, :self.maxaxes]
        self.axes = self.eigenvectors.copy()

        for i in range(self.maxaxes):
            norm = np.linalg.norm(self.axes[:, i])
            if norm > 0:
                self.axes[:, i] /= norm

        return self

    def transform(self, X):
        X = np.array(X, dtype=float)
        return X @ self.axes

    def getcentroidsprojected(self):
        centroidsproj = {}
        for label, mean in self.classmeans.items():
            centroidsproj[label] = (mean @ self.axes).tolist()
        return centroidsproj

    def getdiagonalmatrix(self):
        if self.eigenvalues is None:
            return None
        return np.diag(self.eigenvalues)


class PCAAnalyzer:
    @staticmethod
    def _sort_eigens(matrix):
        eigenvalues, eigenvectors = np.linalg.eigh(matrix)
        idx = np.argsort(eigenvalues)[::-1]
        eigenvalues = eigenvalues[idx]
        eigenvectors = eigenvectors[:, idx]
        return eigenvalues, eigenvectors

    @staticmethod
    def _select_components(eigenvalues, selectioncriteria="kaiser", threshold=80):
        if selectioncriteria == "kaiser":
            selected = [i for i, val in enumerate(eigenvalues) if val > 1]
            if not selected:
                selected = [0]
            return selected

        total = np.sum(eigenvalues)
        if total <= 0:
            return [0]

        cumulative = np.cumsum(eigenvalues) / total * 100
        selected = []
        for i, c in enumerate(cumulative):
            selected.append(i)
            if c >= threshold:
                break

        if not selected:
            selected = [0]

        return selected

    @staticmethod
    def calculate_pca_normee(X, variables, observationnames, selectioncriteria="kaiser", threshold=80):
        X = np.array(X, dtype=float)
        n, p = X.shape

        mean = np.mean(X, axis=0)
        std = np.std(X, axis=0, ddof=1)
        std[std == 0] = 1e-10

        Z = (X - mean) / std
        R = np.corrcoef(Z, rowvar=False)

        eigenvalues, eigenvectors = PCAAnalyzer._sort_eigens(R)
        selectedindices = PCAAnalyzer._select_components(eigenvalues, selectioncriteria, threshold)

        selectedeigenvalues = eigenvalues[selectedindices]
        principalcomponents = Z @ eigenvectors[:, selectedindices]

        correlationmatrix = []
        for i in range(p):
            row = []
            for j in range(len(selectedindices)):
                row.append(float(eigenvectors[i, selectedindices[j]] * np.sqrt(selectedeigenvalues[j])))
            correlationmatrix.append(row)

        explainedvariance = float(np.sum(selectedeigenvalues))
        totalvariance = float(np.sum(eigenvalues))

        return {
            "success": True,
            "variables": variables,
            "observationnames": observationnames,
            "originaldata": X.tolist(),
            "mean": mean.tolist(),
            "std": std.tolist(),
            "Z": Z.tolist(),
            "R": R.tolist(),
            "eigenvalues": eigenvalues.tolist(),
            "eigenvectors": eigenvectors.T.tolist(),
            "selectedindices": selectedindices,
            "selectedeigenvalues": selectedeigenvalues.tolist(),
            "principalcomponents": principalcomponents.tolist(),
            "correlationmatrix": correlationmatrix,
            "explainedvariance": explainedvariance,
            "totalvariance": totalvariance,
        }

    @staticmethod
    def calculate_pca_nonnormee(X, variables, observationnames, datatype="homogeneous", threshold=80):
        X = np.array(X, dtype=float)
        n, p = X.shape

        mean = np.mean(X, axis=0)
        std = np.std(X, axis=0, ddof=1)
        std[std == 0] = 1e-10

        Xc = X - mean
        V = (1 / n) * (Xc.T @ Xc)
        V = (V + V.T) / 2

        metricmatrix = None
        matrix_for_eigen = V

        if datatype == "heterogeneous":
            diag_vals = np.diag(V).copy()
            diag_vals[diag_vals == 0] = 1e-10
            metricmatrix = np.diag(1 / diag_vals)
            matrix_for_eigen = metricmatrix @ V
            matrix_for_eigen = (matrix_for_eigen + matrix_for_eigen.T) / 2

        eigenvalues, eigenvectors = PCAAnalyzer._sort_eigens(matrix_for_eigen)
        selectedindices = PCAAnalyzer._select_components(eigenvalues, "qualite", threshold)

        selectedeigenvalues = eigenvalues[selectedindices]
        principalcomponents = Xc @ eigenvectors[:, selectedindices]

        correlationmatrix = []
        for i in range(p):
            row = []
            for j in range(len(selectedindices)):
                val = eigenvectors[i, selectedindices[j]] * np.sqrt(max(selectedeigenvalues[j], 0))
                row.append(float(val))
            correlationmatrix.append(row)

        result = {
            "success": True,
            "variables": variables,
            "observationnames": observationnames,
            "originaldata": X.tolist(),
            "mean": mean.tolist(),
            "std": std.tolist(),
            "Xc": Xc.tolist(),
            "V": V.tolist(),
            "eigenvalues": eigenvalues.tolist(),
            "eigenvectors": eigenvectors.T.tolist(),
            "selectedindices": selectedindices,
            "selectedeigenvalues": selectedeigenvalues.tolist(),
            "principalcomponents": principalcomponents.tolist(),
            "correlationmatrix": correlationmatrix,
            "explainedvariance": float(np.sum(selectedeigenvalues)),
            "totalvariance": float(np.sum(eigenvalues)),
        }

        if datatype == "heterogeneous":
            result["metricmatrix"] = metricmatrix.tolist()
            result["Vmetric"] = matrix_for_eigen.tolist()

        return result


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/calculateafd", methods=["POST"])
def calculateafd():
    try:
        data = request.json.get("data")
        variables = request.json.get("variables")
        observationnames = request.json.get("observationnames")
        classlabels = request.json.get("classlabels")

        if not data or not classlabels:
            return jsonify({"success": False, "error": "Données ou classes manquantes"})

        X = np.array(data, dtype=float)
        y = np.array(classlabels)

        if X.shape[0] != len(y):
            return jsonify({"success": False, "error": "Nombre d'observations incohérent"})

        if len(np.unique(y)) < 2:
            return jsonify({"success": False, "error": "Au moins 2 classes sont nécessaires pour l'AFD"})

        afd = AFD()
        afd.fit(X, y)

        Xprojected = afd.transform(X)
        centroidsproj = afd.getcentroidsprojected()
        diagonalmatrix = afd.getdiagonalmatrix()

        result = {
            "success": True,
            "variables": variables,
            "observationnames": observationnames if observationnames else [str(i + 1) for i in range(X.shape[0])],
            "classes": afd.classes,
            "nclasses": len(afd.classes),
            "maxaxes": afd.maxaxes,
            "W": afd.W.tolist(),
            "B": afd.B.tolist(),
            "WinvB": afd.WinvB.tolist() if afd.WinvB is not None else None,
            "diagonalmatrix": diagonalmatrix.tolist() if diagonalmatrix is not None else None,
            "eigenvalues": afd.eigenvalues.tolist(),
            "explainedvarianceratio": afd.explainedvarianceratio.tolist(),
            "axes": afd.axes.tolist(),
            "projectiondata": Xprojected.tolist(),
            "projectionclasses": y.tolist(),
            "centroidsproj": centroidsproj,
            "classmeans": {k: v.tolist() for k, v in afd.classmeans.items()},
            "globalmean": afd.globalmean.tolist(),
        }

        return jsonify(result)

    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e),
            "traceback": traceback.format_exc()
        })


@app.route("/calculatepca", methods=["POST"])
def calculatepca():
    try:
        data = request.json
        X = np.array(data["data"], dtype=float)
        variables = data["variables"]
        observationnames = data.get("observationnames")
        acptype = data.get("acptype", "normee")
        datatype = data.get("datatype", "homogeneous")
        selectioncriteria = data.get("selectioncriteria", "kaiser")
        threshold = data.get("threshold", 80)

        if observationnames is None:
            observationnames = [f"Ind{i+1}" for i in range(X.shape[0])]

        if acptype == "normee":
            result = PCAAnalyzer.calculate_pca_normee(
                X, variables, observationnames, selectioncriteria, threshold
            )
        else:
            result = PCAAnalyzer.calculate_pca_nonnormee(
                X, variables, observationnames, datatype, threshold
            )

        return jsonify(result)

    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e),
            "traceback": traceback.format_exc()
        })


@app.route("/calculatecontributions", methods=["POST"])
def calculatecontributions():
    try:
        data = request.json
        X = np.array(data["data"], dtype=float)
        datatype = data.get("datatype", "homogeneous")

        mean = np.mean(X, axis=0)
        Xc = X - mean
        n = X.shape[0]

        V = (1 / n) * np.dot(Xc.T, Xc)
        V = (V + V.T) / 2

        metricmatrix = None
        matrix_for_eigen = V

        if datatype == "heterogeneous":
            diag_vals = np.diag(V).copy()
            diag_vals[diag_vals == 0] = 1e-10
            metricmatrix = np.diag(1 / diag_vals)
            matrix_for_eigen = metricmatrix @ V
            matrix_for_eigen = (matrix_for_eigen + matrix_for_eigen.T) / 2

        eigenvalues, eigenvectors = np.linalg.eigh(matrix_for_eigen)
        idx = np.argsort(eigenvalues)[::-1]
        eigenvalues = eigenvalues[idx]
        eigenvectors = eigenvectors[:, idx]

        selected = [i for i, val in enumerate(eigenvalues) if val > 1e-10]
        if not selected:
            selected = [0]

        selectedeigenvalues = eigenvalues[selected]
        principalcomponents = Xc @ eigenvectors[:, selected]

        contributions = []
        p = len(selectedeigenvalues)

        for i in range(n):
            row = []
            for j in range(p):
                val = (1 / n) * (principalcomponents[i, j] ** 2) / selectedeigenvalues[j]
                row.append(float(val))
            contributions.append(row)

        cos2 = []
        for i in range(n):
            if datatype == "homogeneous":
                d2 = np.sum(Xc[i] ** 2)
            else:
                d2 = np.dot(np.dot(Xc[i], metricmatrix), Xc[i])

            if d2 == 0:
                d2 = 1e-10

            row = []
            for j in range(p):
                val = (principalcomponents[i, j] ** 2) / d2
                row.append(float(val))
            cos2.append(row)

        return jsonify({
            "success": True,
            "contributions": contributions,
            "cos2": cos2
        })

    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e),
            "traceback": traceback.format_exc()
        })


@app.route("/checkexcelsheets", methods=["POST"])
def checkexcelsheets():
    try:
        file = request.files["file"]

        if file.filename.endswith((".xlsx", ".xls")):
            dfdict = pd.read_excel(file, sheet_name=None)
            sheetsinfo = []
            for name, df in dfdict.items():
                sheetsinfo.append({
                    "name": name,
                    "rows": len(df),
                    "cols": len(df.columns)
                })
            return jsonify({
                "success": True,
                "hasmultiplesheets": len(sheetsinfo) > 1,
                "sheets": sheetsinfo
            })
        else:
            return jsonify({
                "success": True,
                "hasmultiplesheets": False,
                "sheets": []
            })

    except Exception as e:
        return jsonify({"success": False, "error": str(e)})


@app.route("/uploadexcelsheet", methods=["POST"])
def uploadexcelsheet():
    try:
        file = request.files["file"]
        sheetindex = int(request.form.get("sheetindex", 0))
        analysismethod = request.form.get("analysismethod", "acp")

        if file.filename.endswith((".xlsx", ".xls")):
            dfdict = pd.read_excel(file, sheet_name=None)
            sheetnames = list(dfdict.keys())
            df = dfdict[sheetnames[sheetindex]]
        else:
            df = pd.read_csv(file)
            sheetnames = ["Data"]

        if analysismethod == "afd":
            firstcol = df.columns[0]
            secondcol = df.columns[1] if len(df.columns) > 1 else None

            classlabels = df[firstcol].astype(str).tolist()

            if secondcol:
                observationnames = df[secondcol].astype(str).tolist()
                variablescols = df.columns[2:].tolist()
            else:
                observationnames = df.index.astype(str).tolist()
                variablescols = df.columns[1:].tolist()

            numericvars = []
            for col in variablescols:
                if pd.api.types.is_numeric_dtype(df[col]):
                    numericvars.append(col)

            variables = numericvars
            data = df[variables].values.tolist() if variables else []

            return jsonify({
                "success": True,
                "data": data,
                "variables": variables,
                "observationnames": observationnames,
                "classlabels": classlabels,
                "sheetname": sheetnames[sheetindex] if sheetnames else "Data"
            })

        else:
            firstcol = df.columns[0]
            observationnames = df[firstcol].astype(str).tolist()
            variablescols = df.columns[1:].tolist()

            numericvars = []
            for col in variablescols:
                if pd.api.types.is_numeric_dtype(df[col]):
                    numericvars.append(col)

            variables = numericvars
            data = df[variables].values.tolist() if variables else []

            return jsonify({
                "success": True,
                "data": data,
                "variables": variables,
                "observationnames": observationnames,
                "sheetname": sheetnames[sheetindex] if sheetnames else "Data"
            })

    except Exception as e:
        return jsonify({"success": False, "error": str(e)})


@app.route("/exportafd", methods=["POST"])
def exportafd():
    try:
        data = request.json
        output = io.BytesIO()

        with pd.ExcelWriter(output, engine="openpyxl") as writer:
            dfW = pd.DataFrame(data["W"], index=data["variables"], columns=data["variables"])
            dfW.to_excel(writer, sheet_name="MatriceIntraW")

            dfB = pd.DataFrame(data["B"], index=data["variables"], columns=data["variables"])
            dfB.to_excel(writer, sheet_name="MatriceInterB")

            if data.get("WinvB"):
                dfWinvB = pd.DataFrame(data["WinvB"], index=data["variables"], columns=data["variables"])
                dfWinvB.to_excel(writer, sheet_name="MatriceWinvB")

            dfeigen = pd.DataFrame({
                "Axe": [f"Axe{i+1}" for i in range(len(data["eigenvalues"]))],
                "Valeur Propre": data["eigenvalues"],
                "Pourcentage": [v * 100 for v in data["explainedvarianceratio"]]
            })
            dfeigen.to_excel(writer, sheet_name="ValeursPropres", index=False)

            dfaxes = pd.DataFrame(
                data["axes"],
                index=data["variables"],
                columns=[f"Axe{i+1}" for i in range(len(data["axes"][0]))]
            )
            dfaxes.to_excel(writer, sheet_name="AxesDiscriminants")

            dfprojection = pd.DataFrame(
                data["projectiondata"],
                index=data["observationnames"],
                columns=[f"Axe{i+1}" for i in range(len(data["projectiondata"][0]))]
            )
            dfprojection.insert(0, "Classe", data["projectionclasses"])
            dfprojection.to_excel(writer, sheet_name="ProjectionIndividus")

            dfcentroids = pd.DataFrame(data["centroidsproj"]).T
            if len(dfcentroids.columns) > 0:
                dfcentroids.columns = [f"Axe{i+1}" for i in range(len(dfcentroids.columns))]
            dfcentroids.to_excel(writer, sheet_name="CentroidesProjetes")

        output.seek(0)
        return send_file(
            output,
            as_attachment=True,
            download_name=f"afd_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        )

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/exportmatrices", methods=["POST"])
def exportmatrices():
    try:
        data = request.json
        pcaresult = data["pcaresult"]
        acptype = data["acptype"]
        datatype = data.get("datatype", "homogeneous")
        output = io.BytesIO()

        with pd.ExcelWriter(output, engine="openpyxl") as writer:
            if acptype == "normee":
                dfR = pd.DataFrame(pcaresult["R"], index=pcaresult["variables"], columns=pcaresult["variables"])
                dfR.to_excel(writer, sheet_name="MatriceCorrelationR")
            else:
                if datatype == "heterogeneous":
                    dfmetric = pd.DataFrame(
                        pcaresult["metricmatrix"],
                        index=pcaresult["variables"],
                        columns=pcaresult["variables"]
                    )
                    dfmetric.to_excel(writer, sheet_name="MatriceMetriqueM")

                    dfVmetric = pd.DataFrame(
                        pcaresult["Vmetric"],
                        index=pcaresult["variables"],
                        columns=pcaresult["variables"]
                    )
                    dfVmetric.to_excel(writer, sheet_name="MatriceVM")
                else:
                    dfV = pd.DataFrame(
                        pcaresult["V"],
                        index=pcaresult["variables"],
                        columns=pcaresult["variables"]
                    )
                    dfV.to_excel(writer, sheet_name="MatriceVarianceV")

        output.seek(0)
        return send_file(
            output,
            as_attachment=True,
            download_name=f"matrices_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        )

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/exporteigen", methods=["POST"])
def exporteigen():
    try:
        data = request.json
        pcaresult = data["pcaresult"]
        output = io.BytesIO()

        with pd.ExcelWriter(output, engine="openpyxl") as writer:
            dfeigen = pd.DataFrame({
                "Rang": range(1, len(pcaresult["eigenvalues"]) + 1),
                "ValeurPropre": pcaresult["eigenvalues"],
                "PourcentageVariance": [
                    v / sum(pcaresult["eigenvalues"]) * 100 for v in pcaresult["eigenvalues"]
                ],
                "CumulPourcentage": [
                    sum(pcaresult["eigenvalues"][:i + 1]) / sum(pcaresult["eigenvalues"]) * 100
                    for i in range(len(pcaresult["eigenvalues"]))
                ],
                "Retenue": [
                    i in pcaresult["selectedindices"] for i in range(len(pcaresult["eigenvalues"]))
                ]
            })
            dfeigen.to_excel(writer, sheet_name="ValeursPropres", index=False)

            dfvectors = pd.DataFrame(
                pcaresult["eigenvectors"],
                index=pcaresult["variables"],
                columns=[f"Vecteur{i+1}" for i in range(len(pcaresult["eigenvalues"]))]
            )
            dfvectors.to_excel(writer, sheet_name="VecteursPropres")

        output.seek(0)
        return send_file(
            output,
            as_attachment=True,
            download_name=f"eigen_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        )

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/exportcomponents", methods=["POST"])
def exportcomponents():
    try:
        data = request.json
        pcaresult = data["pcaresult"]
        output = io.BytesIO()

        with pd.ExcelWriter(output, engine="openpyxl") as writer:
            componentscols = [f"CP{i+1}" for i in range(len(pcaresult["principalcomponents"][0]))]
            dfcomponents = pd.DataFrame(
                pcaresult["principalcomponents"],
                index=pcaresult["observationnames"],
                columns=componentscols
            )
            dfcomponents.to_excel(writer, sheet_name="ComposantesPrincipales")

        output.seek(0)
        return send_file(
            output,
            as_attachment=True,
            download_name=f"components_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        )

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/exportcontributions", methods=["POST"])
def exportcontributions():
    try:
        data = request.json
        pcaresult = data["pcaresult"]
        method = data.get("contributionmethod", "relative")
        output = io.BytesIO()

        with pd.ExcelWriter(output, engine="openpyxl") as writer:
            if method == "relative":
                contributions = pcaresult.get("contributions")
                title = "ContributionsRelativesCTR"
            else:
                contributions = pcaresult.get("cos2")
                title = "COS2Qualite"

            if contributions:
                componentscols = [f"CP{i+1}" for i in range(len(contributions[0]))]
                dfcontrib = pd.DataFrame(
                    contributions,
                    index=pcaresult["observationnames"],
                    columns=componentscols
                )
                dfcontrib.to_excel(writer, sheet_name=title)

        output.seek(0)
        return send_file(
            output,
            as_attachment=True,
            download_name=f"contributions_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        )

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/exportallmatrices", methods=["POST"])
def exportallmatrices():
    try:
        data = request.json
        pcaresult = data["pcaresult"]
        acptype = data["acptype"]
        datatype = data.get("datatype", "homogeneous")
        output = io.BytesIO()

        with pd.ExcelWriter(output, engine="openpyxl") as writer:
            dforiginal = pd.DataFrame(
                pcaresult["originaldata"],
                index=pcaresult["observationnames"],
                columns=pcaresult["variables"]
            )
            dforiginal.to_excel(writer, sheet_name="DonneesOriginales")

            if acptype == "normee":
                dfZ = pd.DataFrame(
                    pcaresult["Z"],
                    index=pcaresult["observationnames"],
                    columns=pcaresult["variables"]
                )
                dfZ.to_excel(writer, sheet_name="MatriceZStandardisee")

                dfR = pd.DataFrame(
                    pcaresult["R"],
                    index=pcaresult["variables"],
                    columns=pcaresult["variables"]
                )
                dfR.to_excel(writer, sheet_name="MatriceCorrelationR")
            else:
                dfXc = pd.DataFrame(
                    pcaresult["Xc"],
                    index=pcaresult["observationnames"],
                    columns=pcaresult["variables"]
                )
                dfXc.to_excel(writer, sheet_name="MatriceXcCentree")

                if datatype == "heterogeneous":
                    dfmetric = pd.DataFrame(
                        pcaresult["metricmatrix"],
                        index=pcaresult["variables"],
                        columns=pcaresult["variables"]
                    )
                    dfmetric.to_excel(writer, sheet_name="MatriceMetriqueM")

                    dfVmetric = pd.DataFrame(
                        pcaresult["Vmetric"],
                        index=pcaresult["variables"],
                        columns=pcaresult["variables"]
                    )
                    dfVmetric.to_excel(writer, sheet_name="MatriceVM")
                else:
                    dfV = pd.DataFrame(
                        pcaresult["V"],
                        index=pcaresult["variables"],
                        columns=pcaresult["variables"]
                    )
                    dfV.to_excel(writer, sheet_name="MatriceVarianceV")

        output.seek(0)
        return send_file(
            output,
            as_attachment=True,
            download_name=f"pca_matrices_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        )

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


if __name__ == "__main__":
    print("=" * 80)
    print("DASHBOARD ANALYSE FACTORIELLE - Version avec ACP et AFD")
    print("=" * 80)
    print("Interface 3D originale conservée")
    print("ACP Normée / ACP Non Normée / AFD")
    print("Format des fichiers:")
    print("- ACP: première colonne = noms des individus")
    print("- AFD: colonne 1 = CLASSE, colonne 2 = NOM, colonnes suivantes = VARIABLES")
    print("=" * 80)
    app.run(debug=True, host="0.0.0.0", port=5000)
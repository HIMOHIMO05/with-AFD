@ -0,0 +1,1750 @@
let defaultData = [
    [9, 12, 10],
    [15, 9, 10],
    [5, 10, 8],
    [11, 13, 14],
    [11, 13, 8],
    [3, 15, 10]
];

let variables = ["X1", "X2", "X3"];
let observationNames = ["Ind1", "Ind2", "Ind3", "Ind4", "Ind5", "Ind6"];
let classLabels = ["A", "A", "A", "B", "B", "B"];

let pcaResult = null;
let afdResult = null;

let analysisMethod = "acp";
let acpType = "normee";
let dataType = "homogeneous";
let selectionCriteria = "kaiser";
let contributionMethod = "relative";

let isDarkMode = false;
let isSidebarCollapsed = false;
let currentVarIndex = -1;

let currentFile = null;
let availableSheets = [];
let selectedSheet = null;

document.addEventListener("DOMContentLoaded", () => {
    loadPreferences();
    init();
    document.addEventListener("click", (e) => {
        const palette = document.getElementById("colorPalette");
        if (!palette) return;
        if (!e.target.closest(".control-btn")) {
            palette.classList.remove("active");
        }
    });
});

function init() {
    initTable();
    updateBadges();
    updateNavigation();
    document.getElementById("afdLoading").style.display = "none";
    document.getElementById("loading").style.display = "none";
}

function toggleSidebar() {
    const sidebar = document.getElementById("sidebar");
    isSidebarCollapsed = !isSidebarCollapsed;
    sidebar.classList.toggle("collapsed", isSidebarCollapsed);
    localStorage.setItem("sidebarCollapsed", isSidebarCollapsed);
}

function toggleTheme() {
    isDarkMode = !isDarkMode;
    document.documentElement.setAttribute("data-theme", isDarkMode ? "dark" : "light");
    localStorage.setItem("theme", isDarkMode ? "dark" : "light");

    const icon = document.getElementById("themeIcon");
    if (isDarkMode) {
        icon.classList.remove("fa-moon");
        icon.classList.add("fa-sun");
    } else {
        icon.classList.remove("fa-sun");
        icon.classList.add("fa-moon");
    }

    if (pcaResult) updateCharts(pcaResult);
    if (afdResult) createAFDProjectionPlot(afdResult);
}

function toggleColorPalette() {
    document.getElementById("colorPalette").classList.toggle("active");
}

function setThemeColor(color) {
    document.body.setAttribute("data-color", color);
    localStorage.setItem("themeColor", color);
    document.getElementById("colorPalette").classList.remove("active");

    if (pcaResult) updateCharts(pcaResult);
    if (afdResult) createAFDProjectionPlot(afdResult);
}

function loadPreferences() {
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "dark") {
        isDarkMode = true;
        document.documentElement.setAttribute("data-theme", "dark");
        const icon = document.getElementById("themeIcon");
        if (icon) {
            icon.classList.remove("fa-moon");
            icon.classList.add("fa-sun");
        }
    }

    const savedColor = localStorage.getItem("themeColor");
    if (savedColor) {
        document.body.setAttribute("data-color", savedColor);
    }

    const savedSidebar = localStorage.getItem("sidebarCollapsed");
    if (savedSidebar === "true") {
        isSidebarCollapsed = true;
        document.getElementById("sidebar").classList.add("collapsed");
    }
}

function updateNavigation() {
    const links = document.querySelectorAll(".nav-link");
    links.forEach(link => link.classList.remove("active"));

    const sections = [
        "algorithmSelection",
        "dataInput",
        "dashboardCard",
        "pcaCalculation",
        "matrices",
        "eigenAnalysis",
        "components",
        "contributions",
        "visualizations",
        "afdResults"
    ];

    const visibleSection = sections.find(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains("hidden");
    });

    if (!visibleSection) return;

    links.forEach(link => {
        const action = link.getAttribute("onclick") || "";
        if (action.includes(`showSection('${visibleSection}')`) || action.includes(`showSection("${visibleSection}")`)) {
            link.classList.add("active");
        }
    });
}

function showSection(sectionId) {
    const sections = [
        "algorithmSelection",
        "dataInput",
        "dashboardCard",
        "pcaCalculation",
        "matrices",
        "eigenAnalysis",
        "components",
        "contributions",
        "visualizations",
        "afdResults"
    ];

    sections.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add("hidden");
    });

    const target = document.getElementById(sectionId);
    if (target) target.classList.remove("hidden");

    updateNavigation();

    if (sectionId === "matrices" && pcaResult) loadMatricesContent();
    if (sectionId === "eigenAnalysis" && pcaResult) loadEigenContent();
    if (sectionId === "components" && pcaResult) loadComponentsContent();
    if (sectionId === "contributions" && pcaResult) loadContributionsContent();
    if (sectionId === "visualizations" && pcaResult) updateCharts(pcaResult);
}

function showAFDSection(sectionId) {
    const sections = ["matricesafd", "eigenafd", "axesafd", "centroidsafd", "projectionafd", "graphafd"];
    sections.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove("active");
    });

    const btns = document.querySelectorAll(".afd-submenu-btn");
    btns.forEach(btn => btn.classList.remove("active"));

    const target = document.getElementById(sectionId);
    if (target) target.classList.add("active");

    const btnMap = {
        matricesafd: 0,
        eigenafd: 1,
        axesafd: 2,
        centroidsafd: 3,
        projectionafd: 4,
        graphafd: 5
    };

    if (btnMap[sectionId] !== undefined && btns[btnMap[sectionId]]) {
        btns[btnMap[sectionId]].classList.add("active");
    }

    if (afdResult && sectionId === "graphafd") {
        createAFDProjectionPlot(afdResult);
    }
}

function selectAnalysisMethod(method) {
    analysisMethod = method;

    document.querySelectorAll("#algorithmSelection .selection-3d-card").forEach(card => {
        card.classList.remove("selected");
    });

    document.getElementById(method === "acp" ? "methodACP" : "methodAFD").classList.add("selected");

    if (method === "acp") {
        document.getElementById("acpConfig").style.display = "block";
        document.getElementById("afdConfig").style.display = "none";
        document.getElementById("acpMenuSection").classList.remove("hidden");
        document.getElementById("afdMenuSection").classList.add("hidden");
        document.getElementById("methodBadge").innerHTML = "ACP";
        document.getElementById("dashboardResults").innerHTML = `
            <div class="stat-dash-info">
                <h3>Résultats</h3>
                <div class="stat-dash-value">ACP</div>
            </div>
            <div class="stat-dash-icon"><i class="fas fa-calculator"></i></div>
        `;
        document.getElementById("exportAllBtn").style.display = "none";
    } else {
        document.getElementById("acpConfig").style.display = "none";
        document.getElementById("afdConfig").style.display = "block";
        document.getElementById("acpMenuSection").classList.add("hidden");
        document.getElementById("afdMenuSection").classList.remove("hidden");
        document.getElementById("methodBadge").innerHTML = "AFD";
        document.getElementById("dashboardResults").innerHTML = `
            <div class="stat-dash-info">
                <h3>Résultats</h3>
                <div class="stat-dash-value">AFD</div>
            </div>
            <div class="stat-dash-icon"><i class="fas fa-project-diagram"></i></div>
        `;
        document.getElementById("exportAllBtn").style.display = "none";
    }

    initTable();
    updateBadges();
}

function selectACPType(type) {
    acpType = type;

    document.querySelectorAll("#acpConfig .selection-3d-card").forEach(card => {
        card.classList.remove("selected");
    });

    if (type === "normee") {
        document.getElementById("acpNormee").classList.add("selected");
        document.getElementById("dataTypeSelector").classList.add("hidden");
        document.getElementById("contributionDashboardCard").classList.add("hidden");
        document.getElementById("contribNavItem").classList.add("hidden");
        document.getElementById("acpTypeBadge").innerHTML = "ACP Norme";
        document.getElementById("acpTypeBadgeCalc").innerHTML = "ACP Norme";
    } else {
        document.getElementById("acpNonNormee").classList.add("selected");
        document.getElementById("dataTypeSelector").classList.remove("hidden");
        document.getElementById("contributionDashboardCard").classList.remove("hidden");
        document.getElementById("contribNavItem").classList.remove("hidden");
        document.getElementById("acpTypeBadge").innerHTML = "ACP Non Norme";
        document.getElementById("acpTypeBadgeCalc").innerHTML = "ACP Non Norme";
    }

    updateBadges();
}

function selectDataType(type) {
    dataType = type;
    document.querySelectorAll("#dataTypeSelector .selection-3d-card").forEach(card => {
        card.classList.remove("selected");
    });

    document.getElementById(type === "homogeneous" ? "dataHomogeneous" : "dataHeterogeneous").classList.add("selected");
    document.getElementById("dataTypeBadge").innerHTML = type === "homogeneous" ? "Homogène" : "Hétérogène";
}

function selectCriteria(criteria) {
    selectionCriteria = criteria;
    document.querySelectorAll("#criteriaOptions .selection-3d-card").forEach(card => {
        card.classList.remove("selected");
    });
    document.getElementById(criteria === "kaiser" ? "criteriaKaiser" : "criteriaQualite").classList.add("selected");
}

function selectContributionMethod(method) {
    contributionMethod = method;
    document.querySelectorAll("#contribContent .selection-3d-card").forEach(opt => {
        opt.classList.remove("selected");
    });
    document.getElementById(method === "relative" ? "contribRelative" : "contribCos2").classList.add("selected");

    if (pcaResult && acpType === "non-normee") {
        loadContributionsContent();
    }
}

function confirmChoice() {
    showSection("dataInput");
    updateBadges();
}

function updateBadges() {
    document.getElementById("methodBadge").innerHTML = analysisMethod === "acp" ? "ACP" : "AFD";

    if (analysisMethod === "acp") {
        document.getElementById("acpTypeBadge").classList.remove("hidden");
        if (acpType === "non-normee") {
            document.getElementById("dataTypeBadge").classList.remove("hidden");
        } else {
            document.getElementById("dataTypeBadge").classList.add("hidden");
        }
    } else {
        document.getElementById("acpTypeBadge").classList.add("hidden");
        document.getElementById("dataTypeBadge").classList.add("hidden");
    }
}

function initTable() {
    const header = document.getElementById("tableHeader");
    const tbody = document.getElementById("tableBody");

    let headerHtml = `<th>Nom / Label</th>`;
    if (analysisMethod === "afd") {
        headerHtml += `<th style="background: var(--accent-gold); color: #1e293b;">Classe / Groupe</th>`;
    }

    for (let i = 0; i < variables.length; i++) {
        headerHtml += `
            <th>
                <input
                    type="text"
                    value="${variables[i]}"
                    class="input-3d"
                    style="font-weight: 700;"
                    onchange="variables[${i}] = this.value"
                />
            </th>
        `;
    }

    header.innerHTML = headerHtml;
    tbody.innerHTML = "";

    for (let i = 0; i < defaultData.length; i++) {
        let rowHtml = `<tr>`;
        rowHtml += `
            <td>
                <input
                    type="text"
                    value="${observationNames[i] ?? `Ind${i + 1}`}"
                    class="input-3d"
                    style="font-weight:700; color: var(--accent-primary);"
                    onchange="observationNames[${i}] = this.value"
                />
            </td>
        `;

        if (analysisMethod === "afd") {
            rowHtml += `
                <td>
                    <input
                        type="text"
                        value="${classLabels[i] ?? ""}"
                        class="input-3d"
                        style="background: var(--stat-gradient); color: white; font-weight: bold;"
                        onchange="classLabels[${i}] = this.value"
                    />
                </td>
            `;
        }

        for (let j = 0; j < defaultData[i].length; j++) {
            rowHtml += `
                <td>
                    <input
                        type="number"
                        value="${defaultData[i][j]}"
                        class="input-3d"
                        step="0.1"
                        onchange="defaultData[${i}][${j}] = parseFloat(this.value || 0)"
                    />
                </td>
            `;
        }

        rowHtml += `</tr>`;
        tbody.innerHTML += rowHtml;
    }

    updateTableInfo();
}

function updateTableInfo() {
    document.getElementById("tableDimensions").textContent = `${defaultData.length} × ${variables.length}`;
    document.getElementById("variablesCount").textContent = `${variables.length} variables`;
    document.getElementById("observationsCount").textContent = `${defaultData.length} observations`;
}

function addRow() {
    defaultData.push(new Array(variables.length).fill(0));
    observationNames.push(`Ind${defaultData.length}`);
    classLabels.push("");
    initTable();
    showAlert("success", "Ligne ajoutée");
}

function removeRow() {
    if (defaultData.length <= 2) {
        showAlert("error", "Minimum 2 lignes requises");
        return;
    }

    defaultData.pop();
    observationNames.pop();
    classLabels.pop();
    initTable();
    showAlert("success", "Ligne supprimée");
}

function addColumn() {
    const newVar = prompt("Nom de la nouvelle variable", `X${variables.length + 1}`);
    if (!newVar) return;

    variables.push(newVar);
    defaultData = defaultData.map(row => [...row, 0]);
    initTable();
    showAlert("success", "Colonne ajoutée");
}

function resetData() {
    if (!confirm("Réinitialiser toutes les données ?")) return;

    defaultData = [
        [9, 12, 10],
        [15, 9, 10],
        [5, 10, 8],
        [11, 13, 14],
        [11, 13, 8],
        [3, 15, 10]
    ];
    variables = ["X1", "X2", "X3"];
    observationNames = ["Ind1", "Ind2", "Ind3", "Ind4", "Ind5", "Ind6"];
    classLabels = ["A", "A", "A", "B", "B", "B"];

    initTable();
    showAlert("success", "Données réinitialisées");
}

function openSheetModal(sheets) {
    availableSheets = sheets;
    selectedSheet = null;

    const container = document.getElementById("sheetsContainer");
    container.innerHTML = "";

    sheets.forEach((sheet, index) => {
        const card = document.createElement("div");
        card.className = "sheet-card";
        card.onclick = () => selectSheet(index);
        card.innerHTML = `
            <div class="sheet-icon"><i class="fas fa-file-excel"></i></div>
            <div class="sheet-name">${sheet.name}</div>
            <div class="sheet-info">${sheet.rows} lignes · ${sheet.cols} colonnes</div>
        `;
        container.appendChild(card);
    });

    document.getElementById("sheetModal").classList.add("active");
}

function selectSheet(index) {
    selectedSheet = index;
    const cards = document.querySelectorAll(".sheet-card");
    cards.forEach((card, i) => card.classList.toggle("selected", i === index));
}

function closeSheetModal() {
    document.getElementById("sheetModal").classList.remove("active");
    document.getElementById("importBtn").style.display = "none";
}

function confirmSheetSelection() {
    if (selectedSheet === null) {
        showAlert("error", "Veuillez sélectionner une feuille");
        return;
    }

    document.getElementById("sheetModal").classList.remove("active");
    document.getElementById("importBtn").style.display = "inline-flex";
    showAlert("success", "Feuille sélectionnée. Cliquez sur Importer pour charger les données.");
}

async function importSelectedSheet() {
    if (!currentFile || selectedSheet === null) return;

    const formData = new FormData();
    formData.append("file", currentFile);
    formData.append("sheetindex", selectedSheet);
    formData.append("analysismethod", analysisMethod);

    try {
        const response = await fetch("/uploadexcelsheet", {
            method: "POST",
            body: formData
        });

        const result = await response.json();

        if (!result.success) throw new Error(result.error || "Erreur d'import");

        defaultData = result.data || [];
        variables = result.variables || [];
        observationNames = result.observationnames || [];

        if (analysisMethod === "afd") {
            classLabels = result.classlabels || [];
        }

        initTable();
        document.getElementById("importBtn").style.display = "none";
        showAlert("success", `Feuille ${result.sheetname} importée avec succès`);
    } catch (error) {
        showAlert("error", error.message);
    }
}

function handleFileSelect(input) {
    const file = input.files[0];
    if (!file) return;

    currentFile = file;
    document.getElementById("fileNameDisplay").textContent = file.name;
    checkAndUploadFile(file);
}

async function checkAndUploadFile(file) {
    const formData = new FormData();
    formData.append("file", file);

    try {
        const response = await fetch("/checkexcelsheets", {
            method: "POST",
            body: formData
        });

        const result = await response.json();

        if (!result.success) throw new Error(result.error || "Erreur de lecture du fichier");

        if (result.hasmultiplesheets) {
            openSheetModal(result.sheets);
        } else {
            selectedSheet = 0;
            document.getElementById("importBtn").style.display = "inline-flex";
            showAlert("success", "Fichier chargé. Cliquez sur Importer pour charger les données.");
        }
    } catch (error) {
        showAlert("error", error.message);
    }
}

function formatNumber(value) {
    if (value === null || value === undefined || Number.isNaN(value)) return "NA";
    if (Math.abs(value - Math.round(value)) < 1e-10) return Math.round(value).toString();

    let str = Number(value).toFixed(4);
    str = str.replace(/\.?0+$/, "");
    return str;
}

function showAlert(type, message) {
    const alert = document.getElementById(type === "success" ? "successAlert" : "errorAlert");
    alert.innerHTML = `<i class="fas fa-${type === "success" ? "check-circle" : "exclamation-circle"}" style="margin-right: 10px;"></i>${message}`;
    alert.style.display = "block";

    setTimeout(() => {
        alert.style.display = "none";
    }, type === "success" ? 3000 : 5000);
}

async function runAnalysis() {
    if (analysisMethod === "acp") {
        await calculatePCA();
    } else {
        await calculateAFD();
    }
}

/* =========================
   AFD
========================= */
async function calculateAFD() {
    if (defaultData.length < 2 || variables.length < 1) {
        showAlert("error", "Minimum 2 observations et 1 variable requises");
        return;
    }

    const X = defaultData.map(row => row.map(v => parseFloat(v)));
    const y = classLabels.map((c, i) => (c && c.trim() ? c.trim() : `Groupe ${Math.floor(i / 3) + 1}`));

    document.getElementById("afdLoading").style.display = "block";
    document.getElementById("matricesafd").innerHTML = "";
    document.getElementById("eigenafd").innerHTML = "";
    document.getElementById("axesafd").innerHTML = "";
    document.getElementById("centroidsafd").innerHTML = "";
    document.getElementById("projectionafd").innerHTML = "";
    document.getElementById("graphafd").innerHTML = "";

    try {
        const response = await fetch("/calculateafd", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                data: X,
                variables: variables,
                observationnames: observationNames,
                classlabels: y
            })
        });

        const result = await response.json();
        document.getElementById("afdLoading").style.display = "none";

        if (!result.success) throw new Error(result.error || "Erreur AFD");

        afdResult = result;
        pcaResult = null;

        displayAFDMatrices(result);
        displayAFDEigen(result);
        displayAFDAxes(result);
        displayAFDCentroids(result);
        displayAFDProjection(result);
        displayAFDGraph(result);

        showSection("afdResults");
        showAFDSection("matricesafd");
        showAlert("success", "Analyse AFD terminée avec succès !");
    } catch (error) {
        document.getElementById("afdLoading").style.display = "none";
        showAlert("error", error.message);
    }
}

function displayAFDMatrices(result) {
    let html = "";

    html += `
        <div class="matrix-3d-container">
            <div class="matrix-3d-title"><i class="fas fa-border-all"></i> Matrice intra-classe W</div>
            <div class="matrix-3d-formula">W = somme intra-classe</div>
            <div class="matrix-3d-wrapper">
                <table class="matrix-3d">
                    <thead>
                        <tr>
                            <th>Variables</th>
                            ${result.variables.map(v => `<th>${v}</th>`).join("")}
                        </tr>
                    </thead>
                    <tbody>
                        ${result.W.map((row, i) => `
                            <tr>
                                <th>${result.variables[i]}</th>
                                ${row.map(cell => `<td>${formatNumber(cell)}</td>`).join("")}
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    html += `
        <div class="matrix-3d-container">
            <div class="matrix-3d-title"><i class="fas fa-border-all"></i> Matrice inter-classe B</div>
            <div class="matrix-3d-formula">B = somme inter-classe</div>
            <div class="matrix-3d-wrapper">
                <table class="matrix-3d">
                    <thead>
                        <tr>
                            <th>Variables</th>
                            ${result.variables.map(v => `<th>${v}</th>`).join("")}
                        </tr>
                    </thead>
                    <tbody>
                        ${result.B.map((row, i) => `
                            <tr>
                                <th>${result.variables[i]}</th>
                                ${row.map(cell => `<td>${formatNumber(cell)}</td>`).join("")}
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    if (result.WinvB) {
        html += `
            <div class="matrix-3d-container">
                <div class="matrix-3d-title"><i class="fas fa-times-circle"></i> Matrice W⁻¹B</div>
                <div class="matrix-3d-formula">W⁻¹B</div>
                <div class="matrix-3d-wrapper">
                    <table class="matrix-3d">
                        <thead>
                            <tr>
                                <th>Variables</th>
                                ${result.variables.map(v => `<th>${v}</th>`).join("")}
                            </tr>
                        </thead>
                        <tbody>
                            ${result.WinvB.map((row, i) => `
                                <tr>
                                    <th>${result.variables[i]}</th>
                                    ${row.map(cell => `
                                        <td style="${Math.abs(cell) > 1 ? "background: var(--accent-gold); color: white;" : ""}">
                                            ${formatNumber(cell)}
                                        </td>
                                    `).join("")}
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    document.getElementById("matricesafd").innerHTML = html;
}

function displayAFDEigen(result) {
    let html = `
        <div class="matrix-3d-container">
            <div class="matrix-3d-title"><i class="fas fa-chalkboard"></i> Valeurs propres</div>
            <div style="display:flex; gap:20px; justify-content:center; flex-wrap:wrap;">
                ${result.eigenvalues.map((val, idx) => `
                    <div class="badge-3d" style="background: var(--stat-gradient); color: white; font-size: 16px; padding: 12px 24px;">
                        Axe ${idx + 1}: ${formatNumber(val)} (${formatNumber((result.explainedvarianceratio[idx] || 0) * 100)}%)
                    </div>
                `).join("")}
            </div>
    `;

    if (result.diagonalmatrix && result.diagonalmatrix.length > 0) {
        html += `
            <div style="margin-top: 30px; width:100%;">
                <div class="matrix-3d-title"><i class="fas fa-chalkboard"></i> Matrice diagonale</div>
                <div class="matrix-3d-formula">diag(λ₁, λ₂, ...)</div>
                <div class="matrix-3d-wrapper">
                    <table class="matrix-3d">
                        <thead>
                            <tr>
                                <th></th>
                                ${Array.from({ length: result.diagonalmatrix.length }, (_, i) => `<th>Axe ${i + 1}</th>`).join("")}
                            </tr>
                        </thead>
                        <tbody>
                            ${result.diagonalmatrix.map((row, i) => `
                                <tr>
                                    <th>Axe ${i + 1}</th>
                                    ${row.map((cell, j) => `
                                        <td class="${i === j ? "diagonal-cell-highlight" : ""}">
                                            ${formatNumber(cell)}
                                        </td>
                                    `).join("")}
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    html += `</div>`;
    document.getElementById("eigenafd").innerHTML = html;
}

function displayAFDAxes(result) {
    let html = `
        <div class="matrix-3d-container">
            <div class="matrix-3d-title"><i class="fas fa-vector-square"></i> Axes discriminants</div>
            <div class="matrix-3d-formula">Vecteurs propres</div>
            <div class="eigen-grid">
    `;

    const nAxes = result.axes[0] ? result.axes[0].length : 0;

    for (let j = 0; j < nAxes; j++) {
        const vectorSet = result.axes.map(row => formatNumber(row[j])).join(", ");
        html += `
            <div class="eigen-card">
                <div class="eigen-vector-name">Axe discriminant ${j + 1}</div>
                <div class="eigen-vector-set">${vectorSet}</div>
                <div class="eigen-values-list">
                    ${result.variables.map((v, i) => `
                        <div class="eigen-value-item">
                            <span class="var-name">${v}</span>
                            <span class="var-coef">${formatNumber(result.axes[i][j])}</span>
                        </div>
                    `).join("")}
                </div>
            </div>
        `;
    }

    html += `</div></div>`;
    document.getElementById("axesafd").innerHTML = html;
}

function displayAFDCentroids(result) {
    const nAxes = result.axes[0] ? result.axes[0].length : 0;
    let html = `
        <div class="matrix-3d-container">
            <div class="matrix-3d-title"><i class="fas fa-chart-line"></i> Centroïdes projetés</div>
            <div class="matrix-3d-formula">c' = cA</div>
            <div class="matrix-3d-wrapper">
                <table class="matrix-3d">
                    <thead>
                        <tr>
                            <th>Groupe</th>
                            ${Array.from({ length: nAxes }, (_, i) => `<th>Axe ${i + 1}</th>`).join("")}
                        </tr>
                    </thead>
                    <tbody>
                        ${Object.keys(result.centroidsproj).map(c => `
                            <tr>
                                <th><span class="badge-3d" style="background: var(--accent-primary); color: white;">${c}</span></th>
                                ${result.centroidsproj[c].map(v => `<td>${formatNumber(v)}</td>`).join("")}
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    document.getElementById("centroidsafd").innerHTML = html;
}

function displayAFDProjection(result) {
    const nAxes = result.axes[0] ? result.axes[0].length : 0;
    let html = `
        <div class="matrix-3d-container">
            <div class="matrix-3d-title"><i class="fas fa-chart-line"></i> Projection des individus</div>
            <div class="matrix-3d-formula">C = XA</div>
            <div class="matrix-3d-wrapper">
                <table class="matrix-3d">
                    <thead>
                        <tr>
                            <th>Individu</th>
                            <th>Classe</th>
                            ${Array.from({ length: nAxes }, (_, i) => `<th>Axe ${i + 1}</th>`).join("")}
                        </tr>
                    </thead>
                    <tbody>
                        ${result.projectiondata.map((row, i) => `
                            <tr>
                                <th>${result.observationnames[i]}</th>
                                <td><span class="badge-3d" style="background: var(--accent-primary); color: white;">${result.projectionclasses[i]}</span></td>
                                ${row.map(v => `<td>${formatNumber(v)}</td>`).join("")}
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    document.getElementById("projectionafd").innerHTML = html;
}

function displayAFDGraph() {
    document.getElementById("graphafd").innerHTML = `<div class="afd-projection-plot" id="afdProjectionPlot"></div>`;
    createAFDProjectionPlot(afdResult);
}

function createAFDProjectionPlot(result) {
    if (!result || !result.projectiondata || !result.projectiondata.length) return;
    if (!document.getElementById("afdProjectionPlot")) return;

    const colors = ["#FF6B6B", "#4ECDC4", "#45B7D1", "#96CEB4", "#FFEAA7", "#DDA0DD", "#98D8C8", "#F7DC6F", "#FF9F7C", "#B5EAD7"];
    const uniqueClasses = [...new Set(result.projectionclasses)];
    const traces = [];

    for (let i = 0; i < uniqueClasses.length; i++) {
        const className = uniqueClasses[i];
        const indices = result.projectionclasses
            .map((c, idx) => c === className ? idx : -1)
            .filter(idx => idx !== -1);

        const xVals = indices.map(idx => result.projectiondata[idx][0] || 0);
        const yVals = indices.map(idx => result.projectiondata[idx][1] || 0);
        const texts = indices.map(idx => result.observationnames[idx]);

        traces.push({
            x: xVals,
            y: yVals,
            mode: "markers+text",
            text: texts,
            textposition: "top center",
            name: `Groupe ${className}`,
            marker: {
                size: 14,
                color: colors[i % colors.length],
                line: { color: "white", width: 2 },
                symbol: "circle"
            },
            type: "scatter"
        });

        const centroid = result.centroidsproj[className];
        if (centroid && centroid.length >= 2) {
            traces.push({
                x: [centroid[0]],
                y: [centroid[1]],
                mode: "markers",
                name: `Centroïde ${className}`,
                marker: {
                    size: 20,
                    color: colors[i % colors.length],
                    symbol: "x",
                    line: { color: "black", width: 2 }
                },
                type: "scatter",
                showlegend: false
            });
        }
    }

    const textColor = isDarkMode ? "#f1f5f9" : "#1e293b";
    const layout = {
        title: {
            text: "Projection des données sur les axes discriminants",
            font: { size: 16, color: textColor, family: "Inter" }
        },
        xaxis: {
            title: `Axe discriminant 1 (${formatNumber((result.explainedvarianceratio[0] || 0) * 100)}%)`,
            gridcolor: "rgba(128,128,128,0.2)",
            zerolinecolor: "rgba(128,128,128,0.25)",
            color: textColor
        },
        yaxis: {
            title: `Axe discriminant 2 (${formatNumber((result.explainedvarianceratio[1] || 0) * 100)}%)`,
            gridcolor: "rgba(128,128,128,0.2)",
            zerolinecolor: "rgba(128,128,128,0.25)",
            color: textColor
        },
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",
        hovermode: "closest",
        legend: {
            orientation: "v",
            x: 1.05,
            y: 1,
            xanchor: "left",
            font: { color: textColor }
        },
        margin: { t: 60, l: 60, r: 80, b: 60 }
    };

    Plotly.newPlot("afdProjectionPlot", traces, layout, { responsive: true });
}

async function exportAFDResults() {
    if (!afdResult) {
        showAlert("error", "Aucun résultat AFD à exporter");
        return;
    }

    try {
        const response = await fetch("/exportafd", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(afdResult)
        });

        if (!response.ok) throw new Error("Erreur lors de l'export AFD");

        const blob = await response.blob();
        downloadBlob(blob, `afd_export_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.xlsx`);
        showAlert("success", "Export AFD terminé !");
    } catch (error) {
        showAlert("error", error.message);
    }
}

/* =========================
   PCA
========================= */
async function calculatePCA() {
    if (defaultData.length < 2 || variables.length < 2) {
        showAlert("error", "Minimum 2 lignes et 2 colonnes requises");
        return;
    }

    showSection("pcaCalculation");
    document.getElementById("loading").style.display = "block";
    document.getElementById("varsSection").classList.add("hidden");

    try {
        const response = await fetch("/calculatepca", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                data: defaultData,
                variables: variables,
                observationnames: observationNames,
                acptype: acpType,
                datatype: dataType,
                selectioncriteria: selectionCriteria,
                threshold: 80
            })
        });

        const result = await response.json();
        if (!result.success) throw new Error(result.error || "Erreur ACP");

        pcaResult = result;
        afdResult = null;

        displayVariableCards(result);
        displayResults(result);
        loadMatricesContent();
        loadEigenContent();
        loadComponentsContent();
        updateCharts(result);

        if (acpType === "non-normee") {
            await calculateContributions();
        }

        document.getElementById("matrixCount").textContent =
            acpType === "normee" ? 3 : (dataType === "homogeneous" ? 3 : 4);
        document.getElementById("eigenCount").textContent = result.selectedindices.length;
        document.getElementById("exportAllBtn").style.display = "inline-flex";

        setTimeout(() => showSection("dashboardCard"), 800);
        showAlert("success", "Analyse ACP terminée avec succès !");
    } catch (error) {
        showAlert("error", error.message);
    } finally {
        document.getElementById("loading").style.display = "none";
    }
}

async function calculateContributions() {
    try {
        const response = await fetch("/calculatecontributions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                data: defaultData,
                variables: variables,
                observationnames: observationNames,
                datatype: dataType
            })
        });

        const result = await response.json();
        if (result.success) {
            pcaResult.contributions = result.contributions;
            pcaResult.cos2 = result.cos2;
        } else {
            calculateContributionsFromResult();
        }
    } catch (error) {
        console.error("Erreur calcul contributions:", error);
        calculateContributionsFromResult();
    }
}

function calculateContributionsFromResult() {
    if (!pcaResult || !pcaResult.principalcomponents || !pcaResult.selectedeigenvalues) return;

    const n = pcaResult.principalcomponents.length;
    const p = pcaResult.selectedeigenvalues.length;

    const contributions = [];
    const cos2 = [];

    for (let i = 0; i < n; i++) {
        const ctrRow = [];
        const cos2Row = [];

        let d2 = 0;
        if (dataType === "homogeneous") {
            for (let k = 0; k < pcaResult.Xc[i].length; k++) {
                d2 += pcaResult.Xc[i][k] * pcaResult.Xc[i][k];
            }
        } else if (pcaResult.metricmatrix) {
            for (let j = 0; j < pcaResult.Xc[i].length; j++) {
                for (let k = 0; k < pcaResult.Xc[i].length; k++) {
                    d2 += pcaResult.Xc[i][j] * pcaResult.metricmatrix[j][k] * pcaResult.Xc[i][k];
                }
            }
        }

        if (d2 === 0) d2 = 1e-10;

        for (let j = 0; j < p; j++) {
            const c = pcaResult.principalcomponents[i][j];
            const lambda = pcaResult.selectedeigenvalues[j] || 1e-10;
            ctrRow.push((1 / n) * (c * c) / lambda);
            cos2Row.push((c * c) / d2);
        }

        contributions.push(ctrRow);
        cos2.push(cos2Row);
    }

    pcaResult.contributions = contributions;
    pcaResult.cos2 = cos2;
}

function displayVariableCards(result) {
    const container = document.getElementById("varsContainer");
    let html = "";

    for (let i = 0; i < result.variables.length; i++) {
        html += `
            <div class="var-card" onclick="showVarDetails(${i})" id="varCard${i}">
                <div class="var-icon"><i class="fas fa-chart-bar"></i></div>
                <div class="var-name">${result.variables[i]}</div>
                <div class="var-hint">Cliquez pour voir les détails</div>
            </div>
        `;
    }

    container.innerHTML = html;
    document.getElementById("varsSection").classList.remove("hidden");
}

function showVarDetails(index) {
    if (!pcaResult) return;

    currentVarIndex = index;
    document.querySelectorAll(".var-card").forEach((card, i) => card.classList.toggle("active", i === index));
    document.getElementById("varDetailsTitle").textContent = `Variable ${pcaResult.variables[index]}`;

    const mean = pcaResult.mean[index];
    const std = pcaResult.std ? pcaResult.std[index] : 0;
    const variance = std * std;
    const sum = mean * defaultData.length;

    const statsGrid = document.getElementById("varStatsGrid");
    statsGrid.innerHTML = `
        <div class="var-stat-card">
            <div class="var-stat-label">Moyenne</div>
            <div class="var-stat-value">${formatNumber(mean)}</div>
            <div class="var-stat-symbol">μ</div>
        </div>
        <div class="var-stat-card">
            <div class="var-stat-label">Écart-type</div>
            <div class="var-stat-value">${formatNumber(std)}</div>
            <div class="var-stat-symbol">σ</div>
        </div>
        <div class="var-stat-card">
            <div class="var-stat-label">Variance</div>
            <div class="var-stat-value">${formatNumber(variance)}</div>
            <div class="var-stat-symbol">σ²</div>
        </div>
        <div class="var-stat-card">
            <div class="var-stat-label">Somme</div>
            <div class="var-stat-value">${formatNumber(sum)}</div>
            <div class="var-stat-symbol">Σ</div>
        </div>
    `;

    document.getElementById("varDetailsPanel").classList.add("active");
}

function closeVarDetails() {
    document.getElementById("varDetailsPanel").classList.remove("active");
    document.querySelectorAll(".var-card").forEach(card => card.classList.remove("active"));
    currentVarIndex = -1;
}

function createMatrix3D(matrix, rowLabels, colLabels, matrixName, formula = null) {
    let html = `
        <div class="matrix-3d-container">
            <div class="matrix-3d-title"><i class="fas fa-table" style="color: var(--accent-primary);"></i> ${matrixName}</div>
            ${formula ? `<div class="matrix-3d-formula">${formula}</div>` : ""}
            <div class="matrix-3d-wrapper">
                <table class="matrix-3d">
                    <thead>
                        <tr>
                            <th></th>
                            ${colLabels.map(label => `<th>${label}</th>`).join("")}
                        </tr>
                    </thead>
                    <tbody>
                        ${matrix.map((row, i) => `
                            <tr>
                                <th>${rowLabels[i] ?? i + 1}</th>
                                ${row.map(cell => `<td>${formatNumber(cell)}</td>`).join("")}
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    return html;
}

function loadMatricesContent() {
    if (!pcaResult) return;

    let html = "";
    html += createMatrix3D(
        pcaResult.originaldata,
        pcaResult.observationnames || Array.from({ length: pcaResult.originaldata.length }, (_, i) => `Ind ${i + 1}`),
        pcaResult.variables,
        "Matrice X"
    );

    if (acpType === "normee") {
        html += createMatrix3D(
            pcaResult.Z,
            pcaResult.observationnames || Array.from({ length: pcaResult.Z.length }, (_, i) => `Ind ${i + 1}`),
            pcaResult.variables,
            "Matrice Z Standardisée",
            "Z = (X - μ) / σ"
        );

        html += createMatrix3D(
            pcaResult.R,
            pcaResult.variables,
            pcaResult.variables,
            "Matrice R Corrélation",
            "R"
        );
    } else {
        html += createMatrix3D(
            pcaResult.Xc,
            pcaResult.observationnames || Array.from({ length: pcaResult.Xc.length }, (_, i) => `Ind ${i + 1}`),
            pcaResult.variables,
            "Matrice Xc Centrée",
            "Xc = X - μ"
        );

        if (dataType === "heterogeneous") {
            html += createMatrix3D(
                pcaResult.metricmatrix,
                pcaResult.variables,
                pcaResult.variables,
                "Matrice M Métrique",
                "M"
            );

            html += createMatrix3D(
                pcaResult.Vmetric,
                pcaResult.variables,
                pcaResult.variables,
                "Matrice VM",
                "VM"
            );
        } else {
            html += createMatrix3D(
                pcaResult.V,
                pcaResult.variables,
                pcaResult.variables,
                "Matrice V Variance-Covariance",
                "V"
            );
        }
    }

    document.getElementById("matricesContent").innerHTML = html;
}

function loadEigenContent() {
    if (!pcaResult) return;

    const totalTrace = pcaResult.eigenvalues.reduce((a, b) => a + b, 0);
    let html = `
        <div class="matrix-3d-container">
            <div class="matrix-3d-title"><i class="fas fa-wave-square" style="color: var(--accent-primary);"></i> Valeurs Propres</div>
            <div class="matrix-3d-formula">${acpType === "normee" ? "R" : (dataType === "homogeneous" ? "V" : "VM")} → λ</div>
            <div style="display:flex; flex-wrap:wrap; gap:20px; justify-content:center; width:100%;">
    `;

    pcaResult.eigenvalues.forEach((value, i) => {
        const percentage = totalTrace > 0 ? value / totalTrace * 100 : 0;
        const isSelected = pcaResult.selectedindices.includes(i);
        const statusColor = isSelected ? "var(--accent-success)" : "var(--accent-danger)";
        const statusText = isSelected ? "RETENUE" : "REJETÉE";

        html += `
            <div class="var-stat-card" style="min-width:160px; ${isSelected ? "border:2px solid var(--accent-success);" : "border:2px solid var(--accent-danger);"} opacity:0.95;">
                <div class="var-stat-label">λ${i + 1}</div>
                <div class="var-stat-value" style="color: var(--accent-primary); font-size:24px;">${formatNumber(value)}</div>
                <div style="font-size:12px; color: var(--text-secondary); margin: 5px 0;">${formatNumber(percentage)}%</div>
                <div style="font-size:11px; padding:4px 12px; border-radius:20px; background:${statusColor}; color:white; font-weight:700; display:inline-block;">
                    ${statusText}
                </div>
            </div>
        `;
    });

    html += `</div>`;

    if (pcaResult.selectedindices && pcaResult.selectedindices.length > 0) {
        html += `
            <div class="matrix-3d-container" style="margin-top: 30px; width:100%;">
                <div class="matrix-3d-title"><i class="fas fa-vector-square" style="color: var(--accent-primary);"></i> Vecteurs Propres - Axes Retenus</div>
                <div class="matrix-3d-formula">A = [v₁, v₂, ...]</div>
                <div class="eigen-grid">
        `;

        for (let idx = 0; idx < pcaResult.selectedindices.length; idx++) {
            const j = pcaResult.selectedindices[idx];
            let vectorCoeffs = [];
            for (let i = 0; i < pcaResult.variables.length; i++) {
                vectorCoeffs.push(pcaResult.eigenvectors[j][i]);
            }

            let vectorSetString = vectorCoeffs.map(c => formatNumber(c)).join(", ");

            html += `
                <div class="eigen-card">
                    <div class="eigen-vector-name">V${j + 1}</div>
                    <div class="eigen-vector-set">${vectorSetString}</div>
                    <div class="eigen-values-list">
                        ${pcaResult.variables.map((v, i) => {
                            const coef = pcaResult.eigenvectors[j][i];
                            const highlightStyle = Math.abs(coef) >= 0.7 ? "color: var(--accent-gold); font-weight: 800;" : "";
                            return `
                                <div class="eigen-value-item">
                                    <span class="var-name">${v}</span>
                                    <span class="var-coef" style="${highlightStyle}">${formatNumber(coef)}</span>
                                </div>
                            `;
                        }).join("")}
                    </div>
                </div>
            `;
        }

        html += `</div></div>`;
    }

    html += `</div>`;
    document.getElementById("eigenContent").innerHTML = html;
}

function loadComponentsContent() {
    if (!pcaResult) return;

    const numComponents = pcaResult.principalcomponents[0].length;
    let html = `
        <div class="matrix-3d-container">
            <div class="matrix-3d-title"><i class="fas fa-cube" style="color: var(--accent-primary);"></i> Composantes Principales C</div>
            <div class="matrix-3d-formula">${acpType === "normee" ? "C = Z A" : (dataType === "homogeneous" ? "C = Xc A" : "C = Xc M A")}</div>
            <div class="matrix-3d-wrapper">
                <table class="matrix-3d">
                    <thead>
                        <tr>
                            <th>Ind</th>
                            ${Array.from({ length: numComponents }, (_, i) => `<th>CP${i + 1}</th>`).join("")}
                        </tr>
                    </thead>
                    <tbody>
                        ${pcaResult.principalcomponents.map((row, i) => `
                            <tr>
                                <th>${pcaResult.observationnames ? pcaResult.observationnames[i] : i + 1}</th>
                                ${row.map(cell => `<td>${formatNumber(cell)}</td>`).join("")}
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    document.getElementById("componentsContent").innerHTML = html;
}

function loadContributionsContent() {
    if (!pcaResult) return;

    if (acpType === "normee") {
        document.getElementById("contribNormeeMessage").style.display = "block";
        document.getElementById("contribContent").classList.add("hidden");
        return;
    } else {
        document.getElementById("contribNormeeMessage").style.display = "none";
        document.getElementById("contribContent").classList.remove("hidden");
    }

    if (!pcaResult.contributions || !pcaResult.cos2) {
        calculateContributionsFromResult();
    }

    const numComponents = pcaResult.selectedeigenvalues.length;
    const numIndividuals = pcaResult.principalcomponents.length;

    document.getElementById("contribTableTitle").textContent =
        contributionMethod === "relative" ? "Contributions Relatives CTR" : "COS² Qualité";

    const contribData = contributionMethod === "relative" ? pcaResult.contributions : pcaResult.cos2;

    let headerHtml = `<tr><th>Individu</th>`;
    for (let j = 0; j < numComponents; j++) headerHtml += `<th>CP${j + 1}</th>`;
    headerHtml += `<th>Total</th></tr>`;
    document.getElementById("contribTableHead").innerHTML = headerHtml;

    let html = "";
    for (let i = 0; i < numIndividuals; i++) {
        const total = contribData[i].reduce((a, b) => a + b, 0);
        html += `
            <tr>
                <th>${pcaResult.observationnames[i]}</th>
                ${contribData[i].map(v => `<td>${formatNumber(v)}</td>`).join("")}
                <td style="font-weight:800; color: var(--accent-primary);">${formatNumber(total)}</td>
            </tr>
        `;
    }

    document.getElementById("contribTableBody").innerHTML = html;
    document.getElementById("contribTableContainer").classList.remove("hidden");
}

function displayResults(result) {
    const typeText = acpType === "normee" ? "Normée" : "Non Normée";
    const dataTypeText = acpType === "non-normee" ? (dataType === "homogeneous" ? " - Homogène" : " - Hétérogène") : "";
    const totalTrace = result.eigenvalues.reduce((a, b) => a + b, 0);
    const explainedPct = totalTrace > 0 ? result.explainedvariance / totalTrace * 100 : 0;

    document.getElementById("resultsContent").innerHTML = `
        <div class="info-3d-box" style="text-align:center;">
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:30px;">
                <div>
                    <div style="font-size:12px; color: var(--text-secondary); margin-bottom:8px; font-weight:700; text-transform:uppercase;">Type d'ACP</div>
                    <div style="font-size:20px; font-weight:800; color: var(--accent-primary);">${typeText}${dataTypeText}</div>
                </div>
                <div>
                    <div style="font-size:12px; color: var(--text-secondary); margin-bottom:8px; font-weight:700; text-transform:uppercase;">Axes retenus</div>
                    <div style="font-size:20px; font-weight:800; color: var(--accent-primary);">${result.selectedindices.length} / ${result.eigenvalues.length}</div>
                </div>
                <div>
                    <div style="font-size:12px; color: var(--text-secondary); margin-bottom:8px; font-weight:700; text-transform:uppercase;">Variance expliquée</div>
                    <div style="font-size:20px; font-weight:800; color: var(--accent-primary);">${formatNumber(explainedPct)}%</div>
                </div>
            </div>
        </div>
    `;
}

function updateCharts(result) {
    if (!result) return;

    const textColor = isDarkMode ? "#f1f5f9" : "#1e293b";
    const gridColor = "rgba(128,128,128,0.2)";
    const paperBg = "rgba(0,0,0,0)";
    const plotBg = "rgba(0,0,0,0)";

    const totalTrace = result.eigenvalues.reduce((a, b) => a + b, 0);
    const explained = result.eigenvalues.map(v => totalTrace > 0 ? (v / totalTrace) * 100 : 0);
    const cumulative = explained.map((_, i) => explained.slice(0, i + 1).reduce((a, b) => a + b, 0));
    const labels = result.eigenvalues.map((_, i) => `CP${i + 1}`);

    Plotly.newPlot("screePlot", [
        {
            x: labels,
            y: result.eigenvalues,
            type: "bar",
            marker: { color: "#6366f1" },
            name: "Valeurs propres"
        }
    ], {
        title: { text: "Scree Plot", font: { color: textColor, family: "Inter" } },
        paper_bgcolor: paperBg,
        plot_bgcolor: plotBg,
        xaxis: { color: textColor, gridcolor: gridColor },
        yaxis: { color: textColor, gridcolor: gridColor },
        margin: { t: 60, l: 50, r: 20, b: 50 }
    }, { responsive: true });

    if (result.correlationmatrix && result.correlationmatrix.length && result.selectedindices.length >= 2) {
        const x = result.correlationmatrix.map(r => r[0] || 0);
        const y = result.correlationmatrix.map(r => r[1] || 0);

        const circleTheta = [];
        const circleX = [];
        const circleY = [];
        for (let i = 0; i <= 360; i += 2) {
            const rad = i * Math.PI / 180;
            circleTheta.push(i);
            circleX.push(Math.cos(rad));
            circleY.push(Math.sin(rad));
        }

        Plotly.newPlot("correlationCircle", [
            {
                x: circleX,
                y: circleY,
                mode: "lines",
                type: "scatter",
                line: { color: "#94a3b8", dash: "dot" },
                name: "Cercle"
            },
            {
                x: x,
                y: y,
                mode: "markers+text",
                text: result.variables,
                textposition: "top center",
                type: "scatter",
                marker: { size: 12, color: "#f59e0b" },
                name: "Variables"
            }
        ], {
            title: { text: "Cercle de corrélation", font: { color: textColor, family: "Inter" } },
            paper_bgcolor: paperBg,
            plot_bgcolor: plotBg,
            xaxis: { range: [-1.2, 1.2], color: textColor, gridcolor: gridColor, zerolinecolor: gridColor },
            yaxis: { range: [-1.2, 1.2], color: textColor, gridcolor: gridColor, zerolinecolor: gridColor, scaleanchor: "x", scaleratio: 1 },
            margin: { t: 60, l: 50, r: 20, b: 50 }
        }, { responsive: true });
    } else {
        Plotly.newPlot("correlationCircle", [], {
            title: { text: "Cercle de corrélation", font: { color: textColor } },
            annotations: [{ text: "Au moins 2 axes sont nécessaires", showarrow: false, font: { color: textColor } }],
            paper_bgcolor: paperBg,
            plot_bgcolor: plotBg
        }, { responsive: true });
    }

    if (result.principalcomponents && result.principalcomponents.length && result.principalcomponents[0].length >= 2) {
        Plotly.newPlot("scatterPlot", [
            {
                x: result.principalcomponents.map(r => r[0]),
                y: result.principalcomponents.map(r => r[1]),
                mode: "markers+text",
                text: result.observationnames,
                textposition: "top center",
                type: "scatter",
                marker: {
                    size: 14,
                    color: "#10b981",
                    line: { color: "white", width: 2 }
                }
            }
        ], {
            title: { text: "Projection des individus", font: { color: textColor, family: "Inter" } },
            paper_bgcolor: paperBg,
            plot_bgcolor: plotBg,
            xaxis: { title: "CP1", color: textColor, gridcolor: gridColor },
            yaxis: { title: "CP2", color: textColor, gridcolor: gridColor },
            margin: { t: 60, l: 50, r: 20, b: 50 }
        }, { responsive: true });
    } else {
        Plotly.newPlot("scatterPlot", [], {
            title: { text: "Projection des individus", font: { color: textColor } },
            annotations: [{ text: "Au moins 2 composantes sont nécessaires", showarrow: false, font: { color: textColor } }],
            paper_bgcolor: paperBg,
            plot_bgcolor: plotBg
        }, { responsive: true });
    }

    Plotly.newPlot("variancePlot", [{
        labels: labels,
        values: explained,
        type: "pie",
        hole: 0.45,
        textinfo: "label+percent",
        marker: {
            colors: ["#6366f1", "#8b5cf6", "#10b981", "#f59e0b", "#06b6d4", "#ef4444"]
        }
    }], {
        title: { text: "Variance expliquée", font: { color: textColor, family: "Inter" } },
        paper_bgcolor: paperBg,
        plot_bgcolor: plotBg,
        font: { color: textColor, family: "Inter" },
        legend: {
            orientation: "v",
            y: 0.5,
            x: 1.05,
            xanchor: "left",
            yanchor: "middle",
            bgcolor: isDarkMode ? "rgba(30,41,59,0.7)" : "rgba(255,255,255,0.7)",
            bordercolor: isDarkMode ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)",
            borderwidth: 1
        },
        margin: { t: 60, b: 40, l: 40, r: 120 },
        annotations: [{
            text: `<b>${result.selectedindices.length} CPs</b><br>retenues`,
            x: 0.5,
            y: 0.5,
            showarrow: false,
            font: { size: 16, color: "#10b981", family: "Inter" }
        }]
    }, { responsive: true });
}

/* =========================
   Exports PCA
========================= */
async function exportMatrices() {
    if (!pcaResult) {
        showAlert("error", "Aucune analyse ACP effectuée");
        return;
    }

    try {
        const response = await fetch("/exportmatrices", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                pcaresult: pcaResult,
                acptype: acpType,
                datatype: dataType
            })
        });

        if (!response.ok) throw new Error("Erreur lors de l'export");
        const blob = await response.blob();
        downloadBlob(blob, `matrices_export_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.xlsx`);
        showAlert("success", "Export terminé !");
    } catch (error) {
        showAlert("error", error.message);
    }
}

async function exportEigen() {
    if (!pcaResult) {
        showAlert("error", "Aucune analyse ACP effectuée");
        return;
    }

    try {
        const response = await fetch("/exporteigen", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pcaresult: pcaResult })
        });

        if (!response.ok) throw new Error("Erreur lors de l'export");
        const blob = await response.blob();
        downloadBlob(blob, `eigen_export_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.xlsx`);
        showAlert("success", "Export terminé !");
    } catch (error) {
        showAlert("error", error.message);
    }
}

async function exportComponents() {
    if (!pcaResult) {
        showAlert("error", "Aucune analyse ACP effectuée");
        return;
    }

    try {
        const response = await fetch("/exportcomponents", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pcaresult: pcaResult })
        });

        if (!response.ok) throw new Error("Erreur lors de l'export");
        const blob = await response.blob();
        downloadBlob(blob, `components_export_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.xlsx`);
        showAlert("success", "Export terminé !");
    } catch (error) {
        showAlert("error", error.message);
    }
}

async function exportContributions() {
    if (!pcaResult || acpType === "normee") {
        showAlert("error", "Contributions disponibles uniquement pour ACP Non Norme");
        return;
    }

    try {
        const response = await fetch("/exportcontributions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                pcaresult: pcaResult,
                contributionmethod: contributionMethod
            })
        });

        if (!response.ok) throw new Error("Erreur lors de l'export");
        const blob = await response.blob();
        downloadBlob(blob, `contributions_export_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.xlsx`);
        showAlert("success", "Export terminé !");
    } catch (error) {
        showAlert("error", error.message);
    }
}

function newAnalysis() {
    pcaResult = null;
    afdResult = null;
    currentVarIndex = -1;
    document.getElementById("exportAllBtn").style.display = "none";
    showSection("algorithmSelection");
}

async function exportAllMatrices() {
    if (pcaResult) {
        await exportAllMatricesPCA();
    } else if (afdResult && analysisMethod === "afd") {
        await exportAFDResults();
    }
}

async function exportAllMatricesPCA() {
    try {
        const response = await fetch("/exportallmatrices", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                pcaresult: pcaResult,
                acptype: acpType,
                datatype: dataType
            })
        });

        if (!response.ok) throw new Error("Erreur lors de l'export");
        const blob = await response.blob();
        downloadBlob(blob, `pca_matrices_export_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.xlsx`);
        showAlert("success", "Export global terminé !");
    } catch (error) {
        showAlert("error", error.message);
    }
}

function downloadBlob(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
}    

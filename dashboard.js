const ROAD_ROWS = 6;

const state = {
  me: null,
  tables: [],
  users: [],
  records: [],
  report: null,
  selectedTableId: "ALL",
  filters: {
    tableId: "ALL",
    winner: "ALL",
  },
};

const refs = {};

document.addEventListener("DOMContentLoaded", () => {
  bindRefs();
  bindEvents();
  document.getElementById("roundAt").value = formatDateTimeLocal(new Date());
  boot();
});

function bindRefs() {
  refs.loginView = document.getElementById("loginView");
  refs.appView = document.getElementById("appView");
  refs.loginForm = document.getElementById("loginForm");
  refs.loginError = document.getElementById("loginError");
  refs.logoutBtn = document.getElementById("logoutBtn");
  refs.heroTitle = document.getElementById("heroTitle");
  refs.dataModeBadge = document.getElementById("dataModeBadge");
  refs.currentUserName = document.getElementById("currentUserName");
  refs.currentUserRole = document.getElementById("currentUserRole");
  refs.statGrid = document.getElementById("statGrid");
  refs.tableGrid = document.getElementById("tableGrid");
  refs.recordForm = document.getElementById("recordForm");
  refs.recordTableId = document.getElementById("recordTableId");
  refs.tableFilter = document.getElementById("tableFilter");
  refs.winnerFilter = document.getElementById("winnerFilter");
  refs.tableFocus = document.getElementById("tableFocus");
  refs.reportPills = document.getElementById("reportPills");
  refs.hourlyChart = document.getElementById("hourlyChart");
  refs.tableSummaryBody = document.getElementById("tableSummaryBody");
  refs.historyBody = document.getElementById("historyBody");
  refs.beadRoad = document.getElementById("beadRoad");
  refs.bigRoad = document.getElementById("bigRoad");
  refs.refreshBtn = document.getElementById("refreshBtn");
  refs.exportBtn = document.getElementById("exportBtn");
  refs.clearBtn = document.getElementById("clearBtn");
  refs.seedBtn = document.getElementById("seedBtn");
  refs.tableModal = document.getElementById("tableModal");
  refs.tableForm = document.getElementById("tableForm");
  refs.openTableModalBtn = document.getElementById("openTableModalBtn");
  refs.closeTableModalBtn = document.getElementById("closeTableModalBtn");
  refs.userAdminPanel = document.getElementById("userAdminPanel");
  refs.userForm = document.getElementById("userForm");
  refs.userBody = document.getElementById("userBody");
  refs.flash = document.getElementById("flashMessage");
}

function bindEvents() {
  refs.loginForm.addEventListener("submit", handleLogin);
  refs.logoutBtn.addEventListener("click", handleLogout);
  refs.recordForm.addEventListener("submit", handleCreateRecord);
  refs.tableFilter.addEventListener("change", handleFilterChange);
  refs.winnerFilter.addEventListener("change", handleFilterChange);
  refs.recordTableId.addEventListener("change", handleRecordTableChange);
  refs.refreshBtn.addEventListener("click", loadDashboard);
  refs.exportBtn.addEventListener("click", exportRecords);
  refs.seedBtn.addEventListener("click", seedDemoRounds);
  refs.clearBtn.addEventListener("click", clearSelectedTableRecords);
  refs.openTableModalBtn.addEventListener("click", () => refs.tableModal.classList.remove("hidden"));
  refs.closeTableModalBtn.addEventListener("click", () => refs.tableModal.classList.add("hidden"));
  refs.tableForm.addEventListener("submit", handleCreateTable);
  refs.userForm.addEventListener("submit", handleCreateUser);
}

async function boot() {
  const me = await api("/api/auth/me", { allowFail: true });
  if (!me || !me.authenticated) {
    refs.loginView.classList.remove("hidden");
    refs.appView.classList.add("hidden");
    return;
  }

  state.me = me.user;
  refs.loginView.classList.add("hidden");
  refs.appView.classList.remove("hidden");
  refs.dataModeBadge.textContent = "MySQL Connected";
  await loadDashboard();
}

async function handleLogin(event) {
  event.preventDefault();
  refs.loginError.textContent = "";
  refs.loginError.classList.add("hidden");
  const formData = new FormData(event.currentTarget);

  try {
    const result = await api("/api/auth/login", {
      method: "POST",
      body: {
        username: String(formData.get("username") || "").trim(),
        password: String(formData.get("password") || ""),
      },
    });

    state.me = result.user;
    refs.loginView.classList.add("hidden");
    refs.appView.classList.remove("hidden");
    await loadDashboard();
    showFlash("เข้าสู่ระบบสำเร็จ", true);
  } catch (error) {
    refs.loginError.textContent = error.message;
    refs.loginError.classList.remove("hidden");
  }
}

async function handleLogout() {
  await api("/api/auth/logout", { method: "POST" });
  state.me = null;
  refs.loginView.classList.remove("hidden");
  refs.appView.classList.add("hidden");
}

async function loadDashboard() {
  const query = new URLSearchParams();
  if (state.filters.tableId !== "ALL") {
    query.set("tableId", state.filters.tableId);
  }
  if (state.filters.winner !== "ALL") {
    query.set("winner", state.filters.winner);
  }

  const [tables, records, report, users] = await Promise.all([
    api("/api/tables"),
    api(`/api/rounds?${query.toString()}`),
    api(`/api/reports/overview?${query.toString()}`),
    state.me.role === "admin" ? api("/api/users") : Promise.resolve([]),
  ]);

  state.tables = tables;
  state.records = records;
  state.report = report;
  state.users = users;
  if (!state.selectedTableId || !state.tables.find((item) => String(item.id) === String(state.selectedTableId))) {
    state.selectedTableId = state.tables[0] ? String(state.tables[0].id) : "ALL";
  }

  refs.currentUserName.textContent = state.me.displayName;
  refs.currentUserRole.textContent = state.me.role.toUpperCase();
  refs.heroTitle.textContent = state.report?.focusTableName ? `ภาพรวมโต๊ะ ${state.report.focusTableName}` : "ศูนย์ควบคุมบาคาร่า";
  refs.tableFocus.textContent = state.report?.focusTableName || "ทุกโต๊ะ";
  renderTableOptions();
  renderStats();
  renderTableCards();
  renderReportPills();
  renderHourlyChart();
  renderTableSummary();
  renderHistory();
  renderRoads();
  renderUsers();
}

function renderTableOptions() {
  const options = ['<option value="ALL">ทุกโต๊ะ</option>']
    .concat(state.tables.map((table) => `<option value="${table.id}">${escapeHtml(table.name)}</option>`))
    .join("");
  refs.tableFilter.innerHTML = options;
  refs.recordTableId.innerHTML = state.tables.map((table) => `<option value="${table.id}">${escapeHtml(table.name)}</option>`).join("");
  refs.tableFilter.value = state.filters.tableId;
  if (state.tables.length) {
    refs.recordTableId.value = state.selectedTableId === "ALL" ? String(state.tables[0].id) : String(state.selectedTableId);
  }
}

function renderStats() {
  const summary = state.report?.summary || {};
  const items = [
    ["จำนวนตาทั้งหมด", summary.totalRounds || 0, "ข้อมูลตามตัวกรอง"],
    ["PLAYER", summary.playerWins || 0, percent(summary.playerWins, summary.totalRounds)],
    ["BANKER", summary.bankerWins || 0, percent(summary.bankerWins, summary.totalRounds)],
    ["TIE", summary.tieWins || 0, percent(summary.tieWins, summary.totalRounds)],
    ["Pair Rate", `${summary.pairRate || 0}%`, "คู่รวมทั้งหมด"],
    ["Natural Rate", `${summary.naturalRate || 0}%`, "ธรรมชาติ"],
    ["Avg/Hour", summary.avgPerHour || 0, "ความหนาแน่นการบันทึก"],
    ["Longest Streak", `${summary.longestStreakWinner || "-"} ${summary.longestStreak || 0}`, "ไม่รวม Tie"],
  ];

  refs.statGrid.innerHTML = items.map(([label, value, sub]) => `
    <article class="stat-card">
      <span>${label}</span>
      <strong>${value}</strong>
      <span>${sub}</span>
    </article>
  `).join("");
}

function renderTableCards() {
  if (!state.tables.length) {
    refs.tableGrid.innerHTML = '<div class="empty-state">ยังไม่มีโต๊ะ กรุณาสร้างโต๊ะก่อน</div>';
    return;
  }

  refs.tableGrid.innerHTML = state.tables.map((table) => {
    const active = String(table.id) === String(state.selectedTableId);
    const latest = state.report?.latestByTable?.find((item) => item.tableId === table.id);
    const rec = table.recommendation || {};
    const confidenceClass = rec.confidence === "high" ? "high" : rec.confidence === "medium" ? "medium" : "low";

    return `
      <article class="table-card ${active ? "active" : ""}" data-table-id="${table.id}">
        <div class="inline-group">
          <span class="table-chip">${escapeHtml(table.code || "-")}</span>
          <span class="table-chip">${escapeHtml(table.status || "ACTIVE")}</span>
        </div>
        <h3>${escapeHtml(table.name)}</h3>
        ${table.dealerName ? `<div class="table-meta">🎭 ${escapeHtml(table.dealerName)}</div>` : ""}
        ${table.betMinPlayer && table.betMaxPlayer ? `<div class="table-meta">💰 ${table.betMinPlayer}-${table.betMaxPlayer}</div>` : ""}
        <div class="table-meta">ผู้ดูแล: ${escapeHtml(table.assignedOperatorName || "ไม่ระบุ")}</div>
        
        ${rec.suggestion ? `
        <div class="recommendation-box ${rec.color} ${confidenceClass}">
          <div class="rec-header">
            <span class="rec-badge ${rec.color}">${rec.suggestion}</span>
            <span class="rec-confidence">${rec.confidence === "high" ? "⭐⭐⭐" : rec.confidence === "medium" ? "⭐⭐" : "⭐"}</span>
          </div>
          <div class="rec-reason">${escapeHtml(rec.reason)}</div>
          ${rec.stats ? `<div class="rec-stats">10 ตาล่าสุด: B:${rec.stats.banker} P:${rec.stats.player} T:${rec.stats.tie}</div>` : ""}
        </div>
        ` : ""}
        
        <div class="table-score">
          <div class="score-box player">
            <div>PLAYER</div>
            <strong>${latest?.playerWins || 0}</strong>
          </div>
          <div class="score-box banker">
            <div>BANKER</div>
            <strong>${latest?.bankerWins || 0}</strong>
          </div>
        </div>
        <button class="small-btn" type="button">เปิดโต๊ะนี้</button>
      </article>
    `;
  }).join("");

  refs.tableGrid.querySelectorAll(".table-card").forEach((card) => {
    card.addEventListener("click", () => {
      state.selectedTableId = card.dataset.tableId;
      state.filters.tableId = card.dataset.tableId;
      refs.tableFilter.value = card.dataset.tableId;
      refs.recordTableId.value = card.dataset.tableId;
      loadDashboard();
    });
  });
}

function renderReportPills() {
  const report = state.report || {};
  const pills = [
    `โต๊ะแอคทีฟ ${report.activeTables || 0}`,
    `ผู้ใช้ทั้งหมด ${report.totalUsers || 0}`,
    `ผู้ปฏิบัติการ ${report.operatorCount || 0}`,
    `โต๊ะสูงสุด ${escapeHtml(report.bestTableName || "-")}`,
  ];
  refs.reportPills.innerHTML = pills.map((text) => `<div class="report-pill">${text}</div>`).join("");
}

function renderHourlyChart() {
  const hourly = state.report?.hourlyBreakdown || [];
  if (!hourly.length) {
    refs.hourlyChart.innerHTML = '<div class="empty-state">ยังไม่มีข้อมูลรายชั่วโมง</div>';
    return;
  }

  const max = Math.max(...hourly.map((item) => item.total), 1);
  refs.hourlyChart.innerHTML = hourly.map((item) => {
    const height = Math.max(8, Math.round((item.total / max) * 100));
    return `
      <div class="chart-column">
        <div class="chart-bar-shell"><div class="chart-bar" style="height:${height}%"></div></div>
        <strong class="chart-value">${item.total}</strong>
        <span class="chart-label">${item.hour}:00</span>
      </div>
    `;
  }).join("");
}

function renderTableSummary() {
  const rows = state.report?.tableSummary || [];
  refs.tableSummaryBody.innerHTML = rows.length ? rows.map((row) => `
    <tr>
      <td>${escapeHtml(row.tableName)}</td>
      <td>${row.dealerName ? escapeHtml(row.dealerName.split('/')[0]) : "-"}</td>
      <td>${row.betMinPlayer && row.betMaxPlayer ? `${row.betMinPlayer}-${row.betMaxPlayer}` : "-"}</td>
      <td>${row.totalRounds}</td>
      <td>${row.playerWins}</td>
      <td>${row.bankerWins}</td>
      <td>${row.tieWins}</td>
      <td>${row.pairRate}%</td>
      <td>${row.naturalRate}%</td>
      <td>${row.lastWinner || "-"}</td>
    </tr>
  `).join("") : '<tr><td colspan="10"><div class="empty-state">ยังไม่มีสรุปโต๊ะ</div></td></tr>';
}

function renderHistory() {
  const recentRecords = state.records.slice(0, 50);
  refs.historyBody.innerHTML = recentRecords.length ? recentRecords.map((record) => `
    <tr>
      <td>${formatDate(record.roundAt)}</td>
      <td>${escapeHtml(record.tableName)}</td>
      <td>${record.roundNumber ?? "-"}</td>
      <td><span class="tag ${String(record.winner).toLowerCase()}">${getWinnerShort(record.winner)}</span></td>
      <td>${scoreText(record)}</td>
      <td>${record.playerPair || record.bankerPair ? [record.playerPair ? "P" : "", record.bankerPair ? "B" : ""].filter(Boolean).join("/") : "-"}</td>
      <td>${record.natural ? "Y" : "-"}</td>
      <td>${escapeHtml(record.note || "-")}</td>
      <td>${escapeHtml(record.createdByName || "-")}</td>
      <td><button class="small-btn" data-delete-id="${record.id}" type="button">ลบ</button></td>
    </tr>
  `).join("") : '<tr><td colspan="10"><div class="empty-state">ยังไม่มีประวัติการบันทึก</div></td></tr>';

  refs.historyBody.querySelectorAll("[data-delete-id]").forEach((button) => {
    button.addEventListener("click", async () => {
      await api(`/api/rounds/${button.dataset.deleteId}`, { method: "DELETE" });
      await loadDashboard();
      showFlash("ลบข้อมูลเรียบร้อย", true);
    });
  });
}

function renderRoads() {
  const roadRecords = getVisibleRecordsForRoad();
  refs.beadRoad.innerHTML = renderBeadRoad(roadRecords);
  refs.bigRoad.innerHTML = renderBigRoad(roadRecords);
}

function renderBeadRoad(records) {
  if (!records.length) {
    return '<div class="empty-state">ยังไม่มีข้อมูลสำหรับ Bead Plate</div>';
  }
  const recent = records.slice(0, 30);
  return recent.map((record) => `<div class="road-cell ${String(record.winner).toLowerCase()}" title="${escapeHtml(record.tableName)}">${getWinnerShort(record.winner)}</div>`).join("");
}

function renderBigRoad(records) {
  const sequence = records.filter((item) => item.winner !== "TIE").slice(0, 50);
  if (!sequence.length) {
    return '<div class="empty-state">Big Road จะเริ่มเมื่อมี PLAYER/BANKER</div>';
  }

  const columns = [];
  sequence.forEach((record) => {
    const lastColumn = columns[columns.length - 1];
    if (!lastColumn || lastColumn[0].winner !== record.winner) {
      columns.push([record]);
      return;
    }
    lastColumn.push(record);
  });

  const normalized = [];
  columns.forEach((column) => {
    for (let row = 0; row < ROAD_ROWS; row += 1) {
      normalized.push(column[row] || null);
    }
  });

  return normalized.map((record) => {
    if (!record) {
      return '<div class="road-cell empty"></div>';
    }
    return `<div class="road-cell ${String(record.winner).toLowerCase()}" title="${escapeHtml(record.tableName)}">${getWinnerShort(record.winner)}</div>`;
  }).join("");
}

function renderUsers() {
  if (state.me.role !== "admin") {
    refs.userAdminPanel.classList.add("hidden");
    return;
  }

  refs.userAdminPanel.classList.remove("hidden");
  refs.userBody.innerHTML = state.users.length ? state.users.map((user) => `
    <tr>
      <td>${escapeHtml(user.username)}</td>
      <td>${escapeHtml(user.displayName)}</td>
      <td><span class="tag ${user.role}">${user.role}</span></td>
      <td>${user.active ? "Active" : "Inactive"}</td>
      <td>${formatDate(user.createdAt)}</td>
    </tr>
  `).join("") : '<tr><td colspan="5"><div class="empty-state">ยังไม่มีผู้ใช้</div></td></tr>';
}

function getVisibleRecordsForRoad() {
  return [...state.records].sort((a, b) => new Date(a.roundAt) - new Date(b.roundAt));
}

async function handleCreateRecord(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  await api("/api/rounds", {
    method: "POST",
    body: {
      tableId: Number(formData.get("tableId")),
      roundNumber: normalizeNumber(formData.get("roundNumber")),
      roundAt: formData.get("roundAt") || new Date().toISOString(),
      winner: String(formData.get("winner") || "").trim(),
      playerScore: normalizeNumber(formData.get("playerScore")),
      bankerScore: normalizeNumber(formData.get("bankerScore")),
      playerPair: formData.get("playerPair") === "on",
      bankerPair: formData.get("bankerPair") === "on",
      natural: formData.get("natural") === "on",
      note: String(formData.get("note") || "").trim(),
    },
  });
  event.currentTarget.reset();
  refs.recordTableId.value = state.selectedTableId === "ALL" ? refs.recordTableId.value : state.selectedTableId;
  document.getElementById("roundAt").value = formatDateTimeLocal(new Date());
  await loadDashboard();
  showFlash("บันทึกข้อมูลรอบสำเร็จ", true);
}

async function handleCreateTable(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  await api("/api/tables", {
    method: "POST",
    body: {
      name: String(formData.get("name") || "").trim(),
      code: String(formData.get("code") || "").trim(),
      status: String(formData.get("status") || "ACTIVE").trim(),
      assignedOperatorId: normalizeNumber(formData.get("assignedOperatorId")),
    },
  });
  refs.tableModal.classList.add("hidden");
  event.currentTarget.reset();
  await loadDashboard();
  showFlash("สร้างโต๊ะเรียบร้อย", true);
}

async function handleCreateUser(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  await api("/api/users", {
    method: "POST",
    body: {
      username: String(formData.get("username") || "").trim(),
      password: String(formData.get("password") || ""),
      displayName: String(formData.get("displayName") || "").trim(),
      role: String(formData.get("role") || "operator"),
    },
  });
  event.currentTarget.reset();
  await loadDashboard();
  showFlash("เพิ่มผู้ใช้ใหม่เรียบร้อย", true);
}

function handleFilterChange() {
  state.filters.tableId = refs.tableFilter.value;
  state.filters.winner = refs.winnerFilter.value;
  state.selectedTableId = refs.tableFilter.value === "ALL" ? state.selectedTableId : refs.tableFilter.value;
  loadDashboard();
}

function handleRecordTableChange() {
  state.selectedTableId = refs.recordTableId.value;
}

async function exportRecords() {
  const payload = JSON.stringify(state.records, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `baccarat-report-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function seedDemoRounds() {
  if (!state.tables.length) {
    showFlash("ต้องมีโต๊ะก่อนจึงจะใส่ข้อมูลตัวอย่างได้");
    return;
  }
  await api("/api/seed/demo", { method: "POST" });
  await loadDashboard();
  showFlash("เติมข้อมูลตัวอย่างสำเร็จ", true);
}

async function clearSelectedTableRecords() {
  const message = state.filters.tableId === "ALL" ? "ลบข้อมูลทั้งหมดหรือไม่?" : "ลบข้อมูลของโต๊ะที่เลือกหรือไม่?";
  if (!window.confirm(message)) {
    return;
  }
  const target = state.filters.tableId === "ALL" ? "all=1" : `tableId=${state.filters.tableId}`;
  await api(`/api/rounds?${target}`, { method: "DELETE" });
  await loadDashboard();
  showFlash("ลบข้อมูลเรียบร้อย", true);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    credentials: "include",
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    if (options.allowFail) {
      return null;
    }
    const error = await response.json().catch(() => ({ message: "Request failed" }));
    throw new Error(error.message || "Request failed");
  }

  return response.json();
}

function showFlash(message, success = false) {
  refs.flash.className = success ? "success-banner" : "error-banner";
  refs.flash.textContent = message;
  refs.flash.classList.remove("hidden");
  window.clearTimeout(showFlash.timer);
  showFlash.timer = window.setTimeout(() => refs.flash.classList.add("hidden"), 3000);
}

function percent(value, total) {
  if (!total) {
    return "0%";
  }
  return `${((Number(value || 0) / Number(total)) * 100).toFixed(1)}%`;
}

function scoreText(record) {
  const player = record.playerScore ?? "-";
  const banker = record.bankerScore ?? "-";
  return `${player} / ${banker}`;
}

function normalizeNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : null;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function formatDateTimeLocal(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function escapeHtml(text) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
  return String(text).replace(/[&<>"']/g, (m) => map[m]);
}

function getWinnerShort(winner) {
  if (winner === "BANKER") return "B";
  if (winner === "PLAYER") return "P";
  if (winner === "TIE") return "T";
  return winner;
}

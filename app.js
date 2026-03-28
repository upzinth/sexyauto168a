const STORAGE_KEY = "baccarat-data-vault-records";
const ROAD_ROWS = 6;
const API_URL = "/api/records";

const form = document.getElementById("recordForm");
const historyBody = document.getElementById("historyBody");
const headlineStats = document.getElementById("headlineStats");
const insightStrip = document.getElementById("insightStrip");
const tableFilterInput = document.getElementById("tableFilter");
const winnerFilterSelect = document.getElementById("winnerFilter");
const exportBtn = document.getElementById("exportBtn");
const importInput = document.getElementById("importInput");
const clearBtn = document.getElementById("clearBtn");
const seedBtn = document.getElementById("seedBtn");
const beadRoad = document.getElementById("beadRoad");
const bigRoad = document.getElementById("bigRoad");
const statCardTemplate = document.getElementById("statCardTemplate");
const dataModeBadge = document.getElementById("dataModeBadge");

let records = [];
let storageMode = "local";

form.roundAt.value = formatDateTimeLocal(new Date());
initializeApp();

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(form);
  const record = {
    id: crypto.randomUUID(),
    tableName: String(formData.get("tableName") || "").trim(),
    roundNumber: normalizeNumber(formData.get("roundNumber")),
    roundAt: formData.get("roundAt") || new Date().toISOString(),
    winner: String(formData.get("winner") || "").trim(),
    playerScore: normalizeNumber(formData.get("playerScore")),
    bankerScore: normalizeNumber(formData.get("bankerScore")),
    playerPair: formData.get("playerPair") === "on",
    bankerPair: formData.get("bankerPair") === "on",
    natural: formData.get("natural") === "on",
    note: String(formData.get("note") || "").trim(),
    createdAt: new Date().toISOString(),
  };

  if (!record.tableName || !record.winner) {
    return;
  }

  records = [record, ...records].sort((a, b) => new Date(b.roundAt) - new Date(a.roundAt));
  await persistRecords();
  form.reset();
  form.roundAt.value = formatDateTimeLocal(new Date());
  render();
});

tableFilterInput.addEventListener("input", render);
winnerFilterSelect.addEventListener("change", render);

exportBtn.addEventListener("click", () => {
  const payload = JSON.stringify(records, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `baccarat-records-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
});

importInput.addEventListener("change", async (event) => {
  const [file] = event.target.files || [];
  if (!file) {
    return;
  }

  const text = await file.text();
  const imported = JSON.parse(text);
  if (!Array.isArray(imported)) {
    return;
  }

  const normalized = imported
    .map((item) => ({
      id: item.id || crypto.randomUUID(),
      tableName: String(item.tableName || "").trim(),
      roundNumber: normalizeNumber(item.roundNumber),
      roundAt: item.roundAt || new Date().toISOString(),
      winner: String(item.winner || "").trim().toUpperCase(),
      playerScore: normalizeNumber(item.playerScore),
      bankerScore: normalizeNumber(item.bankerScore),
      playerPair: Boolean(item.playerPair),
      bankerPair: Boolean(item.bankerPair),
      natural: Boolean(item.natural),
      note: String(item.note || "").trim(),
      createdAt: item.createdAt || new Date().toISOString(),
    }))
    .filter((item) => item.tableName && ["PLAYER", "BANKER", "TIE"].includes(item.winner));

  records = normalized.sort((a, b) => new Date(b.roundAt) - new Date(a.roundAt));
  await persistRecords();
  render();
  event.target.value = "";
});

clearBtn.addEventListener("click", async () => {
  const confirmed = window.confirm("ต้องการล้างข้อมูลทั้งหมดหรือไม่?");
  if (!confirmed) {
    return;
  }

  records = [];
  await persistRecords();
  render();
});

seedBtn.addEventListener("click", async () => {
  const samples = generateSampleRecords();
  records = [...samples, ...records].sort((a, b) => new Date(b.roundAt) - new Date(a.roundAt));
  await persistRecords();
  render();
});

async function initializeApp() {
  records = await loadRecords();
  render();
}

function render() {
  updateDataModeBadge();
  const visibleRecords = getFilteredRecords();
  renderHeadlineStats(visibleRecords);
  renderInsights(visibleRecords);
  renderHistory(visibleRecords);
  renderBeadRoad(visibleRecords);
  renderBigRoad(visibleRecords);
}

function getFilteredRecords() {
  const keyword = tableFilterInput.value.trim().toLowerCase();
  const winner = winnerFilterSelect.value;

  return [...records]
    .sort((a, b) => new Date(a.roundAt) - new Date(b.roundAt))
    .filter((record) => {
      const matchesTable = !keyword || record.tableName.toLowerCase().includes(keyword);
      const matchesWinner = winner === "ALL" || record.winner === winner;
      return matchesTable && matchesWinner;
    });
}

function renderHeadlineStats(visibleRecords) {
  headlineStats.innerHTML = "";

  const total = visibleRecords.length;
  const playerCount = visibleRecords.filter((item) => item.winner === "PLAYER").length;
  const bankerCount = visibleRecords.filter((item) => item.winner === "BANKER").length;
  const tieCount = visibleRecords.filter((item) => item.winner === "TIE").length;
  const pairCount = visibleRecords.filter((item) => item.playerPair || item.bankerPair).length;
  const naturalCount = visibleRecords.filter((item) => item.natural).length;

  const cards = [
    { label: "จำนวนรายการ", value: total, sub: "ตาที่ตรงกับตัวกรอง" },
    { label: "PLAYER ชนะ", value: playerCount, sub: percentage(playerCount, total) },
    { label: "BANKER ชนะ", value: bankerCount, sub: percentage(bankerCount, total) },
    { label: "TIE", value: tieCount, sub: percentage(tieCount, total) },
    { label: "มี Pair", value: pairCount, sub: percentage(pairCount, total) },
    { label: "Natural", value: naturalCount, sub: percentage(naturalCount, total) },
  ];

  cards.forEach((card) => {
    const fragment = statCardTemplate.content.cloneNode(true);
    fragment.querySelector(".stat-label").textContent = card.label;
    fragment.querySelector(".stat-value").textContent = card.value;
    fragment.querySelector(".stat-sub").textContent = card.sub;
    headlineStats.appendChild(fragment);
  });
}

function renderInsights(visibleRecords) {
  insightStrip.innerHTML = "";

  const latest = visibleRecords[visibleRecords.length - 1];
  const streak = calculateStreak(visibleRecords);
  const topTable = getTopTable(visibleRecords);
  const pairs = visibleRecords.filter((item) => item.playerPair || item.bankerPair).length;

  const insights = [
    latest
      ? `ล่าสุด ${latest.tableName} ออก ${latest.winner}`
      : "ยังไม่มีข้อมูลในระบบ",
    streak ? `สตรีคล่าสุด ${streak.winner} ${streak.count} ตา` : "ยังไม่มีสตรีค",
    topTable ? `โต๊ะบันทึกมากสุด ${topTable.name} (${topTable.count})` : "ยังไม่มีโต๊ะเด่น",
    `คู่รวม ${pairs} รายการ`,
  ];

  insights.forEach((text) => {
    const pill = document.createElement("div");
    pill.className = "insight-pill";
    pill.textContent = text;
    insightStrip.appendChild(pill);
  });
}

function renderHistory(visibleRecords) {
  historyBody.innerHTML = "";

  const ordered = [...visibleRecords].sort((a, b) => new Date(b.roundAt) - new Date(a.roundAt));
  if (!ordered.length) {
    historyBody.innerHTML = '<tr><td colspan="9"><div class="empty-state">ยังไม่มีข้อมูลที่ตรงกับตัวกรอง</div></td></tr>';
    return;
  }

  ordered.forEach((record) => {
    const row = document.createElement("tr");
    const pairText = [record.playerPair ? "P" : "", record.bankerPair ? "B" : ""].filter(Boolean).join("/") || "-";
    row.innerHTML = `
      <td>${formatDate(record.roundAt)}</td>
      <td>${escapeHtml(record.tableName)}</td>
      <td>${record.roundNumber ?? "-"}</td>
      <td><span class="tag ${record.winner.toLowerCase()}">${record.winner}</span></td>
      <td>${scoreText(record)}</td>
      <td>${pairText}</td>
      <td>${record.natural ? "Yes" : "-"}</td>
      <td>${escapeHtml(record.note || "-")}</td>
      <td><button class="row-action" data-id="${record.id}" type="button">ลบ</button></td>
    `;
    historyBody.appendChild(row);
  });

  historyBody.querySelectorAll(".row-action").forEach((button) => {
    button.addEventListener("click", async () => {
      records = records.filter((record) => record.id !== button.dataset.id);
      await persistRecords();
      render();
    });
  });
}

function renderBeadRoad(visibleRecords) {
  beadRoad.innerHTML = "";

  if (!visibleRecords.length) {
    beadRoad.innerHTML = '<div class="empty-state">ยังไม่มีข้อมูลสำหรับแสดง Bead Plate</div>';
    return;
  }

  visibleRecords.forEach((record) => {
    const cell = document.createElement("div");
    cell.className = `road-cell ${record.winner.toLowerCase()}`;
    cell.textContent = record.winner.charAt(0);
    cell.title = `${record.tableName} - ${formatDate(record.roundAt)}`;
    beadRoad.appendChild(cell);
  });
}

function renderBigRoad(visibleRecords) {
  bigRoad.innerHTML = "";

  const sequence = visibleRecords.filter((item) => item.winner !== "TIE");
  if (!sequence.length) {
    bigRoad.innerHTML = '<div class="empty-state">Big Road จะเริ่มเมื่อมีข้อมูล PLAYER/BANKER</div>';
    return;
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

  normalized.forEach((record) => {
    const cell = document.createElement("div");
    if (!record) {
      cell.className = "road-cell empty";
      bigRoad.appendChild(cell);
      return;
    }

    cell.className = `road-cell ${record.winner.toLowerCase()}`;
    cell.textContent = record.winner.charAt(0);
    cell.title = `${record.tableName} - ${formatDate(record.roundAt)}`;
    bigRoad.appendChild(cell);
  });
}

function calculateStreak(visibleRecords) {
  const sequence = visibleRecords.filter((item) => item.winner !== "TIE");
  if (!sequence.length) {
    return null;
  }

  const last = sequence[sequence.length - 1].winner;
  let count = 0;
  for (let index = sequence.length - 1; index >= 0; index -= 1) {
    if (sequence[index].winner !== last) {
      break;
    }
    count += 1;
  }

  return { winner: last, count };
}

function getTopTable(visibleRecords) {
  const tableCounts = new Map();
  visibleRecords.forEach((record) => {
    tableCounts.set(record.tableName, (tableCounts.get(record.tableName) || 0) + 1);
  });

  let best = null;
  tableCounts.forEach((count, name) => {
    if (!best || count > best.count) {
      best = { name, count };
    }
  });

  return best;
}

function percentage(value, total) {
  if (!total) {
    return "0% ของข้อมูล";
  }
  return `${((value / total) * 100).toFixed(1)}% ของข้อมูล`;
}

function scoreText(record) {
  const hasPlayer = typeof record.playerScore === "number";
  const hasBanker = typeof record.bankerScore === "number";
  if (!hasPlayer && !hasBanker) {
    return "-";
  }
  return `${hasPlayer ? record.playerScore : "-"} / ${hasBanker ? record.bankerScore : "-"}`;
}

function normalizeNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : null;
}

async function loadRecords() {
  try {
    const response = await fetch(API_URL, {
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      throw new Error("API unavailable");
    }

    const parsed = await response.json();
    storageMode = "api";
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    storageMode = "local";
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}

async function persistRecords() {
  if (storageMode === "api") {
    try {
      const response = await fetch(API_URL, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(records),
      });

      if (!response.ok) {
        throw new Error("API save failed");
      }

      return;
    } catch {
      storageMode = "local";
    }
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function updateDataModeBadge() {
  dataModeBadge.textContent = storageMode === "api"
    ? "เชื่อมต่อ API แล้ว - บันทึกลงไฟล์ข้อมูล"
    : "โหมดสำรอง - บันทึกลง localStorage";
}

function formatDate(value) {
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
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
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function generateSampleRecords() {
  const winners = ["PLAYER", "BANKER", "PLAYER", "PLAYER", "BANKER", "TIE", "BANKER", "PLAYER", "BANKER", "BANKER"];
  return winners.map((winner, index) => ({
    id: crypto.randomUUID(),
    tableName: `Baccarat ${index % 2 === 0 ? "A01" : "VIP02"}`,
    roundNumber: 200 + index,
    roundAt: new Date(Date.now() - (winners.length - index) * 600000).toISOString(),
    winner,
    playerScore: Math.floor(Math.random() * 10),
    bankerScore: Math.floor(Math.random() * 10),
    playerPair: Math.random() > 0.76,
    bankerPair: Math.random() > 0.78,
    natural: Math.random() > 0.72,
    note: index % 3 === 0 ? "ตัวอย่างข้อมูล" : "",
    createdAt: new Date().toISOString(),
  }));
}

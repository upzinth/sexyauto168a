const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

loadEnvFile();

const config = {
  mysqlHost: process.env.MYSQL_HOST || "127.0.0.1",
  mysqlPort: Number(process.env.MYSQL_PORT || 3306),
  mysqlUser: process.env.MYSQL_USER || "sexyauto168_baccarat",
  mysqlPassword: process.env.MYSQL_PASSWORD || "GTqp6H76gKeGMsarghu9",
  mysqlDatabase: process.env.MYSQL_DATABASE || "sexyauto168_baccarat",
  sourceBaseUrl: process.env.SFCDF_BASE_URL || "https://sfcdf.jzv7r.com",
  sourceJsessionId: process.env.SFCDF_JSESSIONID || "",
  sourceDm: process.env.SFCDF_DM || "1",
  sourceTitle: process.env.SFCDF_TITLE || "1",
  sourceSrw: process.env.SFCDF_SRW || "1",
  sourceHallType: process.env.SFCDF_HALL_TYPE || "1",
};

if (!config.sourceJsessionId) {
  console.error("Missing SFCDF_JSESSIONID in .env");
  process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

async function main() {
  const pool = await mysql.createPool({
    host: config.mysqlHost,
    port: config.mysqlPort,
    user: config.mysqlUser,
    password: config.mysqlPassword,
    database: config.mysqlDatabase,
    connectionLimit: 5,
    charset: "utf8mb4",
  });

  const sessionPath = `/player/webMain.jsp;jsessionid=${config.sourceJsessionId}?dm=${config.sourceDm}&title=${config.sourceTitle}&srw=${config.sourceSrw}`;
  const referer = `${config.sourceBaseUrl}${sessionPath}`;

  const init = await postForm(`${config.sourceBaseUrl}/player/query/queryInitWebGameHall;jsessionid=${config.sourceJsessionId}`, { gameGroupId: "-1" }, referer);
  const info = await postForm(`${config.sourceBaseUrl}/player/query/queryWebGameHallInformation;jsessionid=${config.sourceJsessionId}`, { hallType: config.sourceHallType, tableID: "-1" }, referer);

  const initTables = extractInitTables(init);
  const roadInfoMap = extractRoadInfoMap(init);
  const infoTables = extractInfoTables(info, config.sourceHallType);
  const mergedTables = mergeTables(initTables, infoTables);
  const roadPayload = buildRoadPayload(mergedTables);
  const road = roadPayload.length
    ? await postForm(`${config.sourceBaseUrl}/player/query/queryWebGameHallRoad;jsessionid=${config.sourceJsessionId}`, { hallType: config.sourceHallType, tableStampTimes: JSON.stringify(roadPayload) }, referer)
    : null;

  const roadMap = extractRoadMap(road);
  await upsertSourceTables(pool, mergedTables, roadMap, roadInfoMap);

  console.log(`Imported ${mergedTables.length} tables from ${config.sourceBaseUrl}`);
  await pool.end();
}

function extractInitTables(payload) {
  const tableItems = payload?.tableItems || [];
  return tableItems.map((item) => {
    const tableInfo = item.tableInfo || {};
    return normalizeTable({
      tableID: tableInfo.tableID,
      tableName: tableInfo.tableName,
      gameHall: tableInfo.gameHall,
      currentGameShoe: tableInfo.gameShoe,
      currentGameRound: tableInfo.gameRound,
      maintenance: tableInfo.maintenance,
      shuffle: tableInfo.shuffle,
      dealerID: tableInfo.dealerID,
      stampTime: tableInfo.stampTime,
      source: item,
    });
  }).filter(Boolean).filter(table => isThaiTable(table));
}

function extractRoadInfoMap(payload) {
  const tableItems = payload?.tableItems || [];
  const map = new Map();
  tableItems.forEach((item) => {
    const tableID = Number(item?.tableInfo?.tableID);
    if (!Number.isFinite(tableID)) {
      return;
    }
    if (item.roadInfo) {
      map.set(tableID, item.roadInfo);
    }
  });
  return map;
}

function extractInfoTables(payload, hallType) {
  const dataList = payload?.dataList || [];
  const hall = dataList.find((item) => String(item?.hallInfo?.hallCode) === String(hallType) || (Array.isArray(item?.tableList) && item.tableList.length));
  const tableList = hall?.tableList || [];
  return tableList.map((table) => normalizeTable(table)).filter(Boolean).filter(table => isThaiTable(table));
}

function isThaiTable(table) {
  const dealerID = String(table?.dealerID || "");
  const tableName = String(table?.tableName || "");

  return dealerID.includes("Thailand") || tableName.match(/^[CT]\d+$/);
}

function normalizeTable(table) {
  const tableID = Number(table?.tableID);
  if (!Number.isFinite(tableID)) {
    return null;
  }
  return {
    tableID,
    tableName: String(table?.tableName || tableID),
    gameHall: table?.gameHall ?? null,
    currentGameShoe: nullableNumber(table?.currentGameShoe),
    currentGameRound: nullableNumber(table?.currentGameRound),
    maintenance: Number(table?.maintenance || 0),
    shuffle: Number(table?.shuffle || 0),
    dealerID: table?.dealerID ? String(table.dealerID) : null,
    stampTime: nullableNumber(table?.stampTime) || countdownStart(table),
    countdownBetTime: nullableNumber(table?.countdown?.betTime),
    countdownRoundStartTime: nullableNumber(table?.countdown?.roundStartTime),
    currentBet: table?.currentBet || null,
  };
}

function mergeTables(initTables, infoTables) {
  const map = new Map();
  [...initTables, ...infoTables].forEach((table) => {
    if (!table) {
      return;
    }
    const existing = map.get(table.tableID) || {};
    map.set(table.tableID, {
      ...existing,
      ...table,
      tableID: table.tableID,
      tableName: table.tableName || existing.tableName,
    });
  });
  return Array.from(map.values()).sort((a, b) => a.tableID - b.tableID);
}

function buildRoadPayload(tables) {
  return tables.slice(0, 50).map((table) => ({
    tID: table.tableID,
    sTi: table.stampTime || 0,
    dTi: table.countdownRoundStartTime || 0,
  }));
}

function extractRoadMap(payload) {
  const tableList = payload?.tableList || payload?.dataList || [];
  const map = new Map();
  if (!Array.isArray(tableList)) {
    return map;
  }
  tableList.forEach((table) => {
    const id = Number(table?.tableID || table?.tID);
    if (!Number.isFinite(id)) {
      return;
    }
    map.set(id, table?.roads || table?.road || table || {});
  });
  return map;
}

async function upsertSourceTables(pool, tables, roadMap, roadInfoMap) {
  const [adminUser] = await pool.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  const createdBy = adminUser[0]?.id || 1;

  for (const table of tables) {
    const code = `SFCDF-${table.tableID}`;
    const status = table.maintenance ? "MAINTENANCE" : "ACTIVE";
    const name = `SFCDF ${table.tableName}`;
    const [result] = await pool.query(
      `INSERT INTO baccarat_tables (name, code, status)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), status = VALUES(status), id=LAST_INSERT_ID(id)`,
      [name, code, status]
    );

    const tableId = result.insertId || result.lastInsertId;
    const roadInfo = roadInfoMap.get(table.tableID);
    const road = roadMap.get(table.tableID);

    if (roadInfo && roadInfo.bigRoads && roadInfo.bigRoads.length > 0) {
      const rounds = decodeBigRoads(roadInfo.bigRoads, table.currentGameShoe);
      console.log(`Table ${table.tableName}: ${rounds.length} rounds decoded`);

      for (const round of rounds) {
        await pool.query(
          `INSERT INTO baccarat_rounds (table_id, created_by, round_number, round_at, winner, player_score, banker_score, player_pair, banker_pair, natural_flag, note)
           VALUES (?, ?, ?, FROM_UNIXTIME(?), ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE winner = VALUES(winner), player_pair = VALUES(player_pair), banker_pair = VALUES(banker_pair)`,
          [
            tableId,
            createdBy,
            round.roundNumber,
            round.stampTime / 1000,
            round.winner,
            round.playerScore,
            round.bankerScore,
            round.playerPair,
            round.bankerPair,
            round.naturalFlag,
            round.note,
          ]
        );
      }
    }

    const snapshot = {
      source: "sfcdf",
      tableID: table.tableID,
      tableName: table.tableName,
      currentGameShoe: table.currentGameShoe,
      currentGameRound: table.currentGameRound,
      dealerID: table.dealerID,
      stampTime: table.stampTime,
      winCounts: roadInfo?.winCounts,
      roundsDecoded: roadInfo?.bigRoads?.length || 0,
    };

    console.log(JSON.stringify(snapshot));
  }
}

function decodeBigRoads(bigRoads, gameShoe) {
  const sorted = bigRoads.slice().sort((a, b) => a.stampTime - b.stampTime);
  const rounds = [];

  for (let i = 0; i < sorted.length; i++) {
    const cell = sorted[i];
    const decoded = decodeRoadCell(cell);
    if (decoded) {
      rounds.push({
        roundNumber: i + 1,
        stampTime: cell.stampTime,
        winner: decoded.winner,
        playerScore: null,
        bankerScore: null,
        playerPair: decoded.playerPair,
        bankerPair: decoded.bankerPair,
        naturalFlag: 0,
        note: `shoe:${gameShoe} code:${cell.road}`,
      });
    }
  }

  return rounds;
}

function decodeRoadCell(cell) {
  const code = Number(cell.road);
  const count = Number(cell.count || 0);

  const roadMap = {
    0: { winner: "BANKER", playerPair: 0, bankerPair: 0 },
    1: { winner: "BANKER", playerPair: 1, bankerPair: 0 },
    2: { winner: "TIE", playerPair: 0, bankerPair: 0 },
    3: { winner: "TIE", playerPair: 1, bankerPair: 1 },
    4: { winner: "BANKER", playerPair: 0, bankerPair: 1 },
    5: { winner: "BANKER", playerPair: 1, bankerPair: 1 },
    6: { winner: "TIE", playerPair: 0, bankerPair: 1 },
    8: { winner: "PLAYER", playerPair: 0, bankerPair: 0 },
    9: { winner: "PLAYER", playerPair: 1, bankerPair: 0 },
    10: { winner: "TIE", playerPair: 1, bankerPair: 0 },
    11: { winner: "PLAYER", playerPair: 1, bankerPair: 1 },
    12: { winner: "PLAYER", playerPair: 0, bankerPair: 1 },
    13: { winner: "PLAYER", playerPair: 1, bankerPair: 1 },
    14: { winner: "BANKER", playerPair: 1, bankerPair: 1 },
  };

  if (roadMap[code]) {
    return roadMap[code];
  }

  return null;
}

async function postForm(url, form, referer) {
  const body = new URLSearchParams();
  Object.entries(form).forEach(([key, value]) => {
    body.set(key, String(value));
  });

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Accept: "application/json, text/javascript, */*; q=0.01",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      Referer: referer,
      Origin: config.sourceBaseUrl,
      "X-Requested-With": "XMLHttpRequest",
      Cookie: `JSESSIONID=${config.sourceJsessionId}`,
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
    },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${response.statusText} for ${url}`);
  }

  const payload = await response.json();
  if (String(payload?.status) !== "200") {
    throw new Error(`Unexpected source response from ${url}: ${JSON.stringify(payload).slice(0, 400)}`);
  }
  return payload;
}

function countdownStart(table) {
  return nullableNumber(table?.countdown?.roundStartTime);
}

function nullableNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }
  const content = fs.readFileSync(envPath, "utf8");
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }
    const index = trimmed.indexOf("=");
    if (index === -1) {
      return;
    }
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  });
}

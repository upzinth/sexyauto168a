const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mysql = require("mysql2/promise");
const { URL } = require("url");

const ROOT_DIR = __dirname;
const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE = "baccarat_session";

loadEnvFile();

const config = {
  port: Number(process.env.PORT || PORT),
  mysqlHost: process.env.MYSQL_HOST || "127.0.0.1",
  mysqlPort: Number(process.env.MYSQL_PORT || 3306),
  mysqlUser: process.env.MYSQL_USER || "sexyauto168_baccarat",
  mysqlPassword: process.env.MYSQL_PASSWORD || "GTqp6H76gKeGMsarghu9",
  mysqlDatabase: process.env.MYSQL_DATABASE || "sexyauto168_baccarat",
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 24),
  adminUsername: process.env.ADMIN_USERNAME || "admin",
  adminPassword: process.env.ADMIN_PASSWORD || "admin123",
  adminDisplayName: process.env.ADMIN_DISPLAY_NAME || "Super Admin",
};

let pool;

start().catch((error) => {
  console.error(error);
  process.exit(1);
});

async function start() {
  await initializeDatabase();
  const server = http.createServer(handleRequest);
  await listenWithFallback(server, config.port);
}

function listenWithFallback(server, initialPort, attempts = 10) {
  return new Promise((resolve, reject) => {
    let currentPort = initialPort;

    const handleError = (error) => {
      if (error.code === "EADDRINUSE" && currentPort < initialPort + attempts - 1) {
        currentPort += 1;
        server.listen(currentPort);
        return;
      }
      reject(error);
    };

    const handleListening = () => {
      server.off("error", handleError);
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : currentPort;
      console.log(`Baccarat Control Center running at http://localhost:${port}`);
      resolve();
    };

    server.on("error", handleError);
    server.on("listening", handleListening);
    server.listen(currentPort);
  });
}

async function initializeDatabase() {
  const bootstrap = await mysql.createConnection({
    host: config.mysqlHost,
    port: config.mysqlPort,
    user: config.mysqlUser,
    password: config.mysqlPassword,
    charset: "utf8mb4",
    multipleStatements: true,
  });

  await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${config.mysqlDatabase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await bootstrap.query(`ALTER DATABASE \`${config.mysqlDatabase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await bootstrap.end();

  pool = mysql.createPool({
    host: config.mysqlHost,
    port: config.mysqlPort,
    user: config.mysqlUser,
    password: config.mysqlPassword,
    database: config.mysqlDatabase,
    connectionLimit: 10,
    namedPlaceholders: true,
    charset: "utf8mb4",
    multipleStatements: true,
  });

  await pool.query("SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci");
  const schema = fs.readFileSync(path.join(ROOT_DIR, "schema.sql"), "utf8");
  await pool.query(schema);
  await ensureUtf8mb4Tables();
  await seedAdmin();
  await seedDefaultTables();
  await cleanupExpiredSessions();
}

async function ensureUtf8mb4Tables() {
  const [tables] = await pool.query(
    `SELECT TABLE_NAME AS tableName
       FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = ?`,
    [config.mysqlDatabase]
  );

  for (const table of tables) {
    await pool.query(
      `ALTER TABLE \`${table.tableName}\` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  }
}

async function handleRequest(req, res) {
  try {
    const requestUrl = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "OPTIONS") {
      return sendEmpty(res, 204);
    }

    if (requestUrl.pathname.startsWith("/api/")) {
      return handleApi(req, res, requestUrl);
    }

    if (requestUrl.pathname === "/" || requestUrl.pathname === "/index.html") {
      return serveFile(res, path.join(ROOT_DIR, "dashboard.html"));
    }

    return serveStaticAsset(res, requestUrl.pathname);
  } catch (error) {
    console.error(error);
    return sendJson(res, 500, { message: error.message || "Internal server error" });
  }
}

async function handleApi(req, res, requestUrl) {
  if (requestUrl.pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, database: config.mysqlDatabase });
  }

  if (requestUrl.pathname === "/api/auth/login" && req.method === "POST") {
    const body = await readJsonBody(req);
    const user = await authenticateUser(body.username, body.password);
    if (!user) {
      return sendJson(res, 401, { message: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" });
    }

    const token = await createSession(user.id);
    setSessionCookie(res, token);
    return sendJson(res, 200, { authenticated: true, user: serializeUser(user) });
  }

  if (requestUrl.pathname === "/api/auth/logout" && req.method === "POST") {
    const token = getSessionToken(req);
    if (token) {
      await deleteSession(token);
    }
    clearSessionCookie(res);
    return sendJson(res, 200, { ok: true });
  }

  if (requestUrl.pathname === "/api/auth/me" && req.method === "GET") {
    const session = await requireAuth(req, res, false);
    if (!session) {
      return sendJson(res, 200, { authenticated: false });
    }
    return sendJson(res, 200, { authenticated: true, user: serializeUser(session.user) });
  }

  const session = await requireAuth(req, res, true);
  if (!session) {
    return;
  }

  if (requestUrl.pathname === "/api/users" && req.method === "GET") {
    requireRole(session.user, ["admin"]);
    const [rows] = await pool.query("SELECT id, username, display_name AS displayName, role, active, created_at AS createdAt FROM users ORDER BY id DESC");
    return sendJson(res, 200, rows);
  }

  if (requestUrl.pathname === "/api/users" && req.method === "POST") {
    requireRole(session.user, ["admin"]);
    const body = await readJsonBody(req);
    validateRequired(body, ["username", "password", "displayName", "role"]);
    const passwordHash = hashPassword(body.password);
    await pool.query(
      "INSERT INTO users (username, password_hash, display_name, role) VALUES (?, ?, ?, ?)",
      [String(body.username).trim(), passwordHash, String(body.displayName).trim(), String(body.role).trim()]
    );
    return sendJson(res, 201, { ok: true });
  }

  if (requestUrl.pathname === "/api/tables" && req.method === "GET") {
    const [tables] = await pool.query(
      `SELECT id, name, code, status, assigned_operator_id AS assignedOperatorId, 
              dealer_name AS dealerName, dealer_id AS dealerId,
              bet_min_player AS betMinPlayer, bet_max_player AS betMaxPlayer,
              bet_min_banker AS betMinBanker, bet_max_banker AS betMaxBanker,
              bet_min_tie AS betMinTie, bet_max_tie AS betMaxTie,
              bet_min_pair AS betMinPair, bet_max_pair AS betMaxPair,
              created_at AS createdAt, updated_at AS updatedAt
       FROM baccarat_tables
       ORDER BY id ASC`
    );

    const tablesWithRecommendations = await Promise.all(
      tables.map(async (table) => {
        const recommendation = await getTableRecommendation(table.id);
        return { ...table, recommendation };
      })
    );

    return res.json({ tables: tablesWithRecommendations });
  }

  if (requestUrl.pathname === "/api/tables" && req.method === "POST") {
    requireRole(session.user, ["admin"]);
    const body = await readJsonBody(req);
    validateRequired(body, ["name", "code", "status"]);
    await pool.query(
      "INSERT INTO baccarat_tables (name, code, status, assigned_operator_id) VALUES (?, ?, ?, ?)",
      [String(body.name).trim(), String(body.code).trim(), String(body.status).trim(), nullableNumber(body.assignedOperatorId)]
    );
    return sendJson(res, 201, { ok: true });
  }

  if (requestUrl.pathname === "/api/rounds" && req.method === "GET") {
    const filters = extractRoundFilters(requestUrl);
    filters.recentMinutes = 15;
    const { sql, params } = buildRoundsQuery(filters);
    const [rows] = await pool.query(sql, params);
    return sendJson(res, 200, rows);
  }

  if (requestUrl.pathname === "/api/rounds" && req.method === "POST") {
    const body = await readJsonBody(req);
    validateRequired(body, ["tableId", "winner", "roundAt"]);
    await pool.query(
      `INSERT INTO baccarat_rounds
       (table_id, created_by, round_number, round_at, winner, player_score, banker_score, player_pair, banker_pair, natural_flag, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(body.tableId),
        session.user.id,
        nullableNumber(body.roundNumber),
        toMysqlDateTime(body.roundAt),
        String(body.winner).trim(),
        nullableNumber(body.playerScore),
        nullableNumber(body.bankerScore),
        body.playerPair ? 1 : 0,
        body.bankerPair ? 1 : 0,
        body.natural ? 1 : 0,
        String(body.note || "").trim() || null,
      ]
    );
    return sendJson(res, 201, { ok: true });
  }

  if (requestUrl.pathname === "/api/rounds" && req.method === "DELETE") {
    const all = requestUrl.searchParams.get("all") === "1";
    const tableId = requestUrl.searchParams.get("tableId");
    requireRole(session.user, ["admin", "operator"]);
    if (all) {
      await pool.query("DELETE FROM baccarat_rounds");
      return sendJson(res, 200, { ok: true });
    }
    if (tableId) {
      await pool.query("DELETE FROM baccarat_rounds WHERE table_id = ?", [Number(tableId)]);
      return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 400, { message: "ต้องระบุ all=1 หรือ tableId" });
  }

  if (/^\/api\/rounds\/\d+$/.test(requestUrl.pathname) && req.method === "DELETE") {
    const id = Number(requestUrl.pathname.split("/").pop());
    await pool.query("DELETE FROM baccarat_rounds WHERE id = ?", [id]);
    return sendJson(res, 200, { ok: true });
  }

  if (requestUrl.pathname === "/api/reports/overview" && req.method === "GET") {
    const report = await buildOverviewReport(extractRoundFilters(requestUrl));
    return sendJson(res, 200, report);
  }

  if (requestUrl.pathname === "/api/seed/demo" && req.method === "POST") {
    await seedDemoRounds(session.user.id);
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { message: "Not found" });
}

async function requireAuth(req, res, rejectOnMissing) {
  const token = getSessionToken(req);
  if (!token) {
    if (rejectOnMissing) {
      sendJson(res, 401, { message: "กรุณาเข้าสู่ระบบ" });
    }
    return null;
  }

  const [rows] = await pool.query(
    `SELECT s.id, s.expires_at AS expiresAt, u.id AS userId, u.username, u.display_name AS displayName, u.role, u.active
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > NOW()`,
    [hashToken(token)]
  );

  if (!rows.length || !rows[0].active) {
    if (rejectOnMissing) {
      sendJson(res, 401, { message: "session หมดอายุ กรุณาเข้าสู่ระบบใหม่" });
    }
    return null;
  }

  return {
    id: rows[0].id,
    user: {
      id: rows[0].userId,
      username: rows[0].username,
      displayName: rows[0].displayName,
      role: rows[0].role,
      active: Boolean(rows[0].active),
    },
  };
}

async function authenticateUser(username, password) {
  const [rows] = await pool.query(
    "SELECT id, username, password_hash AS passwordHash, display_name AS displayName, role, active FROM users WHERE username = ? LIMIT 1",
    [String(username || "").trim()]
  );
  const user = rows[0];
  if (!user || !user.active) {
    return null;
  }
  return verifyPassword(password, user.passwordHash) ? user : null;
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + config.sessionTtlHours * 60 * 60 * 1000);
  await pool.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", [hashToken(token), userId, toMysqlDateTime(expiresAt)]);
  return token;
}

async function deleteSession(token) {
  await pool.query("DELETE FROM sessions WHERE token_hash = ?", [hashToken(token)]);
}

async function cleanupExpiredSessions() {
  await pool.query("DELETE FROM sessions WHERE expires_at <= NOW()");
}

async function seedAdmin() {
  const [rows] = await pool.query("SELECT id FROM users WHERE username = ? LIMIT 1", [config.adminUsername]);
  if (rows.length) {
    return;
  }
  await pool.query(
    "INSERT INTO users (username, password_hash, display_name, role) VALUES (?, ?, ?, 'admin')",
    [config.adminUsername, hashPassword(config.adminPassword), config.adminDisplayName]
  );
}

async function seedDefaultTables() {
  const [rows] = await pool.query("SELECT COUNT(*) AS total FROM baccarat_tables");
  if (rows[0].total > 0) {
    return;
  }
  await pool.query(
    `INSERT INTO baccarat_tables (name, code, status) VALUES
      ('บาคาร่า A01', 'A01', 'ACTIVE'),
      ('บาคาร่า VIP02', 'VIP02', 'ACTIVE'),
      ('บาคาร่า C03', 'C03', 'PAUSED')`
  );
}

async function seedDemoRounds(userId) {
  const [tables] = await pool.query("SELECT id FROM baccarat_tables ORDER BY id ASC LIMIT 3");
  if (!tables.length) {
    return;
  }

  const winners = ["PLAYER", "BANKER", "PLAYER", "PLAYER", "BANKER", "TIE", "BANKER", "PLAYER", "BANKER", "BANKER", "PLAYER", "TIE"];
  for (let index = 0; index < winners.length; index += 1) {
    const winner = winners[index];
    const table = tables[index % tables.length];
    const date = new Date(Date.now() - (winners.length - index) * 15 * 60 * 1000);
    await pool.query(
      `INSERT INTO baccarat_rounds
       (table_id, created_by, round_number, round_at, winner, player_score, banker_score, player_pair, banker_pair, natural_flag, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        table.id,
        userId,
        500 + index,
        toMysqlDateTime(date),
        winner,
        Math.floor(Math.random() * 10),
        Math.floor(Math.random() * 10),
        Math.random() > 0.75 ? 1 : 0,
        Math.random() > 0.78 ? 1 : 0,
        Math.random() > 0.72 ? 1 : 0,
        index % 4 === 0 ? "seed demo" : null,
      ]
    );
  }
}

async function buildOverviewReport(filters) {
  const where = [];
  const params = [];
  if (filters.tableId) {
    where.push("r.table_id = ?");
    params.push(filters.tableId);
  }
  if (filters.winner) {
    where.push("r.winner = ?");
    params.push(filters.winner);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [summaryRows] = await pool.query(
    `SELECT COUNT(*) AS totalRounds,
            SUM(CASE WHEN r.winner = 'PLAYER' THEN 1 ELSE 0 END) AS playerWins,
            SUM(CASE WHEN r.winner = 'BANKER' THEN 1 ELSE 0 END) AS bankerWins,
            SUM(CASE WHEN r.winner = 'TIE' THEN 1 ELSE 0 END) AS tieWins,
            ROUND(AVG(CASE WHEN r.player_pair = 1 OR r.banker_pair = 1 THEN 100 ELSE 0 END), 1) AS pairRate,
            ROUND(AVG(CASE WHEN r.natural_flag = 1 THEN 100 ELSE 0 END), 1) AS naturalRate,
            ROUND(COUNT(*) / GREATEST(COUNT(DISTINCT DATE_FORMAT(r.round_at, '%Y-%m-%d %H')), 1), 1) AS avgPerHour
       FROM baccarat_rounds r
       ${whereSql}`,
    params
  );

  const [tableSummary] = await pool.query(
    `SELECT t.id AS tableId, t.name AS tableName,
            t.dealer_name AS dealerName,
            t.dealer_id AS dealerId,
            t.bet_min_player AS betMinPlayer,
            t.bet_max_player AS betMaxPlayer,
            t.bet_min_banker AS betMinBanker,
            t.bet_max_banker AS betMaxBanker,
            t.bet_min_tie AS betMinTie,
            t.bet_max_tie AS betMaxTie,
            t.bet_min_pair AS betMinPair,
            t.bet_max_pair AS betMaxPair,
            COUNT(r.id) AS totalRounds,
            SUM(CASE WHEN r.winner = 'PLAYER' THEN 1 ELSE 0 END) AS playerWins,
            SUM(CASE WHEN r.winner = 'BANKER' THEN 1 ELSE 0 END) AS bankerWins,
            SUM(CASE WHEN r.winner = 'TIE' THEN 1 ELSE 0 END) AS tieWins,
            ROUND(AVG(CASE WHEN r.player_pair = 1 OR r.banker_pair = 1 THEN 100 ELSE 0 END), 1) AS pairRate,
            ROUND(AVG(CASE WHEN r.natural_flag = 1 THEN 100 ELSE 0 END), 1) AS naturalRate,
            SUBSTRING_INDEX(GROUP_CONCAT(r.winner ORDER BY r.round_at DESC), ',', 1) AS lastWinner
       FROM baccarat_tables t
       LEFT JOIN baccarat_rounds r ON r.table_id = t.id ${where.length ? `AND ${where.join(" AND ")}` : ""}
      GROUP BY t.id, t.name, t.dealer_name, t.dealer_id, t.bet_min_player, t.bet_max_player, t.bet_min_banker, t.bet_max_banker, t.bet_min_tie, t.bet_max_tie, t.bet_min_pair, t.bet_max_pair
      ORDER BY totalRounds DESC, t.id ASC`,
    params
  );

  const [hourlyBreakdown] = await pool.query(
    `SELECT LPAD(HOUR(r.round_at), 2, '0') AS hour, COUNT(*) AS total
       FROM baccarat_rounds r
       ${whereSql}
      GROUP BY hour
      ORDER BY hour`,
    params
  );

  const [latestByTable] = await pool.query(
    `SELECT t.id AS tableId, t.name AS tableName,
            SUM(CASE WHEN r.winner = 'PLAYER' THEN 1 ELSE 0 END) AS playerWins,
            SUM(CASE WHEN r.winner = 'BANKER' THEN 1 ELSE 0 END) AS bankerWins
       FROM baccarat_tables t
       LEFT JOIN baccarat_rounds r ON r.table_id = t.id
      GROUP BY t.id, t.name
      ORDER BY t.id ASC`
  );

  const [metaRows] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM baccarat_tables WHERE status = 'ACTIVE') AS activeTables,
       (SELECT COUNT(*) FROM users) AS totalUsers,
       (SELECT COUNT(*) FROM users WHERE role = 'operator') AS operatorCount,
       (SELECT t.name
          FROM baccarat_tables t
          LEFT JOIN baccarat_rounds r ON r.table_id = t.id
         GROUP BY t.id, t.name
         ORDER BY COUNT(r.id) DESC, t.id ASC
         LIMIT 1) AS bestTableName`
  );

  const streak = calculateLongestStreak(await fetchRoundWinners(filters));
  const focusTableName = filters.tableId ? await getTableName(filters.tableId) : "ทุกโต๊ะ";

  return {
    summary: {
      ...normalizeSummary(summaryRows[0]),
      longestStreak: streak.count,
      longestStreakWinner: streak.winner,
    },
    tableSummary,
    hourlyBreakdown,
    latestByTable,
    activeTables: metaRows[0].activeTables,
    totalUsers: metaRows[0].totalUsers,
    operatorCount: metaRows[0].operatorCount,
    bestTableName: metaRows[0].bestTableName,
    focusTableName,
  };
}

async function fetchRoundWinners(filters) {
  const where = [];
  const params = [];
  if (filters.tableId) {
    where.push("r.table_id = ?");
    params.push(filters.tableId);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows] = await pool.query(`SELECT r.winner FROM baccarat_rounds r ${whereSql} ORDER BY r.round_at ASC`, params);
  return rows.map((row) => row.winner);
}

function calculateLongestStreak(winners) {
  let longestWinner = null;
  let longestCount = 0;
  let currentWinner = null;
  let currentCount = 0;

  winners.filter((winner) => winner !== "TIE").forEach((winner) => {
    if (winner === currentWinner) {
      currentCount += 1;
    } else {
      currentWinner = winner;
      currentCount = 1;
    }
    if (currentCount > longestCount) {
      longestCount = currentCount;
      longestWinner = currentWinner;
    }
  });

  return { winner: longestWinner || "-", count: longestCount };
}

async function getTableName(tableId) {
  const [rows] = await pool.query("SELECT name FROM baccarat_tables WHERE id = ? LIMIT 1", [tableId]);
  return rows[0]?.name || "ทุกโต๊ะ";
}

function buildRoundsQuery(filters, baseSelect) {
  const where = [];
  const params = [];
  if (filters.tableId) {
    where.push("r.table_id = ?");
    params.push(filters.tableId);
  }
  if (filters.winner) {
    where.push("r.winner = ?");
    params.push(filters.winner);
  }
  if (filters.recentMinutes) {
    where.push("r.round_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)");
    params.push(filters.recentMinutes);
  }
  const select = baseSelect || `SELECT r.id, r.table_id AS tableId, t.name AS tableName, r.round_number AS roundNumber,
      r.round_at AS roundAt, r.winner, r.player_score AS playerScore, r.banker_score AS bankerScore,
      r.player_pair AS playerPair, r.banker_pair AS bankerPair, r.natural_flag AS naturalFlag,
      r.note, u.display_name AS createdByName
      FROM baccarat_rounds r
      JOIN baccarat_tables t ON t.id = r.table_id
      JOIN users u ON u.id = r.created_by`;
  const sql = `${select} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY r.round_at DESC LIMIT 100`;
  return { sql, params };
}

function extractRoundFilters(requestUrl) {
  return {
    tableId: requestUrl.searchParams.get("tableId") ? Number(requestUrl.searchParams.get("tableId")) : null,
    winner: requestUrl.searchParams.get("winner") && requestUrl.searchParams.get("winner") !== "ALL" ? requestUrl.searchParams.get("winner") : null,
  };
}

function normalizeSummary(summary) {
  return {
    totalRounds: Number(summary?.totalRounds || 0),
    playerWins: Number(summary?.playerWins || 0),
    bankerWins: Number(summary?.bankerWins || 0),
    tieWins: Number(summary?.tieWins || 0),
    pairRate: Number(summary?.pairRate || 0),
    naturalRate: Number(summary?.naturalRate || 0),
    avgPerHour: Number(summary?.avgPerHour || 0),
  };
}

function serializeUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    active: Boolean(user.active),
  };
}

function requireRole(user, roles) {
  if (!roles.includes(user.role)) {
    throw new Error("คุณไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้");
  }
}

function validateRequired(body, fields) {
  fields.forEach((field) => {
    if (body[field] === undefined || body[field] === null || body[field] === "") {
      throw new Error(`Missing field: ${field}`);
    }
  });
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedValue) {
  const [salt, hash] = String(storedValue || "").split(":");
  if (!salt || !hash) {
    return false;
  }
  const attempted = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(attempted, "hex"));
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function getSessionToken(req) {
  const cookies = parseCookies(req.headers.cookie || "");
  return cookies[SESSION_COOKIE] || null;
}

function parseCookies(cookieHeader) {
  return cookieHeader.split(";").map((part) => part.trim()).filter(Boolean).reduce((acc, item) => {
    const [key, ...rest] = item.split("=");
    acc[key] = decodeURIComponent(rest.join("="));
    return acc;
  }, {});
}

function setSessionCookie(res, token) {
  const cookie = `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${config.sessionTtlHours * 3600}; SameSite=Lax`;
  appendSetCookie(res, cookie);
}

function clearSessionCookie(res) {
  appendSetCookie(res, `${SESSION_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`);
}

function appendSetCookie(res, cookie) {
  const existing = res.getHeader ? res.getHeader("Set-Cookie") : null;
  if (!existing) {
    res.setHeader("Set-Cookie", cookie);
    return;
  }
  const next = Array.isArray(existing) ? [...existing, cookie] : [existing, cookie];
  res.setHeader("Set-Cookie", next);
}

function nullableNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function getTableRecommendation(tableId) {
  const [recent] = await pool.query(
    `SELECT winner, player_pair, banker_pair
     FROM baccarat_rounds
     WHERE table_id = ?
     ORDER BY round_at DESC
     LIMIT 10`,
    [tableId]
  );

  if (recent.length < 3) {
    return {
      suggestion: "TIE",
      confidence: "low",
      reason: "ข้อมูลไม่เพียงพอ",
      color: "green",
      streak: 0,
      lastWinner: null,
    };
  }

  let bankerCount = 0;
  let playerCount = 0;
  let tieCount = 0;
  let streak = 1;
  const lastWinner = recent[0].winner;

  for (let i = 0; i < recent.length; i++) {
    if (recent[i].winner === "BANKER") bankerCount++;
    else if (recent[i].winner === "PLAYER") playerCount++;
    else if (recent[i].winner === "TIE") tieCount++;

    if (i > 0 && recent[i].winner === lastWinner && recent[i].winner !== "TIE") {
      streak++;
    } else if (i > 0) {
      break;
    }
  }

  let suggestion = "BANKER";
  let confidence = "medium";
  let reason = "";
  let color = "red";

  if (streak >= 3) {
    suggestion = lastWinner;
    confidence = "high";
    reason = `${lastWinner} ชนะติดต่อกัน ${streak} ครั้ง - แนะนำตาม`;
    color = lastWinner === "BANKER" ? "red" : "blue";
  } else if (bankerCount > playerCount + 2) {
    suggestion = "PLAYER";
    confidence = "medium";
    reason = `BANKER ชนะมาก (${bankerCount}/${recent.length}) - แนะนำเปลี่ยนฝั่ง`;
    color = "blue";
  } else if (playerCount > bankerCount + 2) {
    suggestion = "BANKER";
    confidence = "medium";
    reason = `PLAYER ชนะมาก (${playerCount}/${recent.length}) - แนะนำเปลี่ยนฝั่ง`;
    color = "red";
  } else if (Math.abs(bankerCount - playerCount) <= 1) {
    suggestion = "BANKER";
    confidence = "low";
    reason = `สมดุล B:${bankerCount} P:${playerCount} - แนะนำ BANKER (ได้เปรียบเล็กน้อย)`;
    color = "red";
  } else {
    const dominant = bankerCount > playerCount ? "BANKER" : "PLAYER";
    suggestion = dominant;
    confidence = "medium";
    reason = `${dominant} นำเล็กน้อย - แนะนำตาม`;
    color = dominant === "BANKER" ? "red" : "blue";
  }

  return {
    suggestion,
    confidence,
    reason,
    color,
    streak,
    lastWinner,
    stats: {
      banker: bankerCount,
      player: playerCount,
      tie: tieCount,
      total: recent.length,
    },
  };
}

function toMysqlDateTime(value) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  const second = String(date.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function serveStaticAsset(res, pathname) {
  const safePath = pathname.replace(/^\/+/, "");
  const filePath = path.join(ROOT_DIR, safePath);
  if (!filePath.startsWith(ROOT_DIR)) {
    return sendJson(res, 403, { message: "Forbidden" });
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return sendJson(res, 404, { message: "Not found" });
  }
  return serveFile(res, filePath);
}

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const stream = fs.createReadStream(filePath);
  res.writeHead(200, { "Content-Type": getContentType(ext) });
  stream.pipe(res);
}

function getContentType(ext) {
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".js") return "application/javascript; charset=utf-8";
  if (ext === ".json") return "application/json; charset=utf-8";
  return "text/plain; charset=utf-8";
}

function sendEmpty(res, statusCode) {
  res.writeHead(statusCode, corsHeaders());
  res.end();
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { ...corsHeaders(), "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function loadEnvFile() {
  const envPath = path.join(ROOT_DIR, ".env");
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

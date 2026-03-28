const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const DATA_FILE = path.join(DATA_DIR, "records.json");

ensureDataFile();

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url, `http://${req.headers.host}`);

    if (requestUrl.pathname === "/api/health") {
      return sendJson(res, 200, { ok: true });
    }

    if (requestUrl.pathname === "/api/records") {
      if (req.method === "GET") {
        return sendJson(res, 200, readRecords());
      }

      if (req.method === "PUT") {
        const body = await readJsonBody(req);
        if (!Array.isArray(body)) {
          return sendJson(res, 400, { message: "Payload must be an array" });
        }

        const normalized = body.filter(isValidRecord);
        writeRecords(normalized);
        return sendJson(res, 200, normalized);
      }

      return sendJson(res, 405, { message: "Method not allowed" });
    }

    if (requestUrl.pathname === "/") {
      return serveFile(res, path.join(ROOT_DIR, "index.html"));
    }

    return serveStaticAsset(res, requestUrl.pathname);
  } catch (error) {
    return sendJson(res, 500, { message: error.message || "Internal server error" });
  }
});

server.listen(PORT, () => {
  console.log(`Baccarat Data Vault server running at http://localhost:${PORT}`);
});

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, "[]", "utf8");
  }
}

function readRecords() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  const parsed = JSON.parse(raw || "[]");
  return Array.isArray(parsed) ? parsed : [];
}

function writeRecords(records) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(records, null, 2), "utf8");
}

function isValidRecord(item) {
  return item && typeof item === "object" && typeof item.tableName === "string" && typeof item.winner === "string";
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : null);
      } catch (error) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function serveStaticAsset(res, pathname) {
  const safePath = pathname === "/favicon.ico" ? pathname : pathname.replace(/^\/+/, "");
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
  const contentType = getContentType(ext);
  const stream = fs.createReadStream(filePath);
  res.writeHead(200, { "Content-Type": contentType });
  stream.pipe(res);
  stream.on("error", () => {
    if (!res.headersSent) {
      sendJson(res, 500, { message: "Failed to read file" });
    }
  });
}

function getContentType(ext) {
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".js") return "application/javascript; charset=utf-8";
  if (ext === ".json") return "application/json; charset=utf-8";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  return "text/plain; charset=utf-8";
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
}

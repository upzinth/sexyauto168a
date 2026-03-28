const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

loadEnvFile();

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) {
    console.error(".env file not found");
    process.exit(1);
  }
  const envContent = fs.readFileSync(envPath, "utf8");
  envContent.split("\n").forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const [key, ...valueParts] = trimmed.split("=");
    if (key && valueParts.length) {
      process.env[key.trim()] = valueParts.join("=").trim();
    }
  });
}

async function addDetailedFields() {
  console.log("🚀 Adding detailed data fields to database...\n");

  const pool = await mysql.createPool({
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "sexyauto168_baccarat",
    password: process.env.MYSQL_PASSWORD || "GTqp6H76gKeGMsarghu9",
    database: process.env.MYSQL_DATABASE || "sexyauto168_baccarat",
  });

  try {
    const sql = fs.readFileSync("./add-detailed-fields-clean.sql", "utf8");
    const statements = sql
      .split(";")
      .map(s => s.trim())
      .filter(s => s && !s.startsWith("--") && s.length > 0);

    console.log(`📝 Executing ${statements.length} SQL statements...\n`);

    for (const statement of statements) {
      if (!statement || statement.startsWith("--")) continue;

      try {
        const statementType = statement.split(/\s+/)[0].toUpperCase();

        if (statementType === "ALTER") {
          const tableMatch = statement.match(/ALTER\s+TABLE\s+(\w+)/i);
          const tableName = tableMatch ? tableMatch[1] : "unknown";
          console.log(`⚙️  Altering table: ${tableName}`);
          await pool.query(statement);
          console.log(`   ✅ Success`);
        } else if (statementType === "CREATE") {
          const indexMatch = statement.match(/INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)/i);
          const indexName = indexMatch ? indexMatch[1] : "unknown";
          console.log(`📊 Creating index: ${indexName}`);
          await pool.query(statement);
          console.log(`   ✅ Success`);
        } else if (statementType === "DESCRIBE") {
          const tableMatch = statement.match(/DESCRIBE\s+(\w+)/i);
          const tableName = tableMatch ? tableMatch[1] : "unknown";
          console.log(`\n📋 Schema for ${tableName}:`);
          const [rows] = await pool.query(statement);
          console.table(rows);
        } else {
          await pool.query(statement);
        }
      } catch (error) {
        if (error.code === "ER_DUP_FIELDNAME") {
          console.log(`   ⏭️  Column already exists, skipping...`);
        } else if (error.code === "ER_DUP_KEYNAME") {
          console.log(`   ⏭️  Index already exists, skipping...`);
        } else {
          console.error(`   ❌ Error:`, error.message);
        }
      }
    }

    console.log("\n✅ Database schema updated successfully!");

  } catch (error) {
    console.error("❌ Fatal error:", error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }

  console.log("\n🎉 All detailed fields added!");
}

addDetailedFields().catch(console.error);

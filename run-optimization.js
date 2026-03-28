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

async function runOptimization() {
  console.log("🚀 Starting database optimization...\n");

  const pool = await mysql.createPool({
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "sexyauto168_baccarat",
    password: process.env.MYSQL_PASSWORD || "GTqp6H76gKeGMsarghu9",
    database: process.env.MYSQL_DATABASE || "sexyauto168_baccarat",
    multipleStatements: true,
  });

  try {
    // Read SQL file
    const sql = fs.readFileSync("./optimize-database.sql", "utf8");

    // Split by semicolon and filter empty statements
    const statements = sql
      .split(";")
      .map(s => s.trim())
      .filter(s => s && !s.startsWith("--") && s.length > 0);

    console.log(`📝 Found ${statements.length} SQL statements to execute\n`);

    let successCount = 0;
    let skipCount = 0;

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];

      // Skip comments and empty lines
      if (!statement || statement.startsWith("--")) {
        continue;
      }

      try {
        // Extract statement type for logging
        const statementType = statement.split(/\s+/)[0].toUpperCase();
        const isSelect = statementType === "SELECT";

        if (isSelect) {
          console.log(`\n📊 Executing query ${i + 1}/${statements.length}...`);
          const [rows] = await pool.query(statement);

          if (rows.length > 0) {
            console.table(rows);
          } else {
            console.log("   No results");
          }
        } else {
          const indexMatch = statement.match(/INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)/i);
          const indexName = indexMatch ? indexMatch[1] : null;

          if (indexName) {
            console.log(`✅ Creating index: ${indexName}`);
          } else {
            console.log(`⚙️  Executing: ${statementType}`);
          }

          await pool.query(statement);
          successCount++;
        }
      } catch (error) {
        if (error.code === "ER_DUP_KEYNAME") {
          console.log(`⏭️  Index already exists, skipping...`);
          skipCount++;
        } else {
          console.error(`❌ Error executing statement ${i + 1}:`, error.message);
          console.error(`   Statement: ${statement.substring(0, 100)}...`);
        }
      }
    }

    console.log(`\n✅ Optimization completed!`);
    console.log(`   - ${successCount} statements executed successfully`);
    console.log(`   - ${skipCount} statements skipped (already exists)`);

    // Show final index summary
    console.log("\n📊 Final Index Summary:\n");
    const [indexes] = await pool.query(`
      SELECT 
        TABLE_NAME,
        INDEX_NAME,
        GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS COLUMNS,
        INDEX_TYPE,
        NON_UNIQUE
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME IN ('baccarat_rounds', 'baccarat_tables', 'users', 'sessions')
      GROUP BY TABLE_NAME, INDEX_NAME, INDEX_TYPE, NON_UNIQUE
      ORDER BY TABLE_NAME, INDEX_NAME
    `);

    console.table(indexes);

  } catch (error) {
    console.error("❌ Fatal error:", error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }

  console.log("\n🎉 Database optimization complete!");
}

runOptimization().catch(console.error);

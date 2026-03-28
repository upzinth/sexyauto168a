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

async function testPerformance() {
  console.log("🧪 Testing Query Performance with Indexes\n");

  const pool = await mysql.createPool({
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "sexyauto168_baccarat",
    password: process.env.MYSQL_PASSWORD || "GTqp6H76gKeGMsarghu9",
    database: process.env.MYSQL_DATABASE || "sexyauto168_baccarat",
  });

  try {
    // Test 1: Get recent rounds by table (most common query)
    console.log("📊 Test 1: Get recent rounds by table_id");
    console.log("=".repeat(60));

    const [explain1] = await pool.query(`
      EXPLAIN SELECT * FROM baccarat_rounds 
      WHERE table_id = 1 
      ORDER BY round_at DESC 
      LIMIT 100
    `);
    console.table(explain1);

    const start1 = Date.now();
    const [rows1] = await pool.query(`
      SELECT * FROM baccarat_rounds 
      WHERE table_id = 1 
      ORDER BY round_at DESC 
      LIMIT 100
    `);
    const time1 = Date.now() - start1;
    console.log(`✅ Query returned ${rows1.length} rows in ${time1}ms\n`);

    // Test 2: Filter by winner
    console.log("📊 Test 2: Filter by winner");
    console.log("=".repeat(60));

    const [explain2] = await pool.query(`
      EXPLAIN SELECT * FROM baccarat_rounds 
      WHERE winner = 'BANKER' 
      ORDER BY round_at DESC 
      LIMIT 100
    `);
    console.table(explain2);

    const start2 = Date.now();
    const [rows2] = await pool.query(`
      SELECT * FROM baccarat_rounds 
      WHERE winner = 'BANKER' 
      ORDER BY round_at DESC 
      LIMIT 100
    `);
    const time2 = Date.now() - start2;
    console.log(`✅ Query returned ${rows2.length} rows in ${time2}ms\n`);

    // Test 3: Get recent rounds (last 15 minutes)
    console.log("📊 Test 3: Get rounds from last 15 minutes");
    console.log("=".repeat(60));

    const [explain3] = await pool.query(`
      EXPLAIN SELECT r.*, t.name as table_name
      FROM baccarat_rounds r
      JOIN baccarat_tables t ON r.table_id = t.id
      WHERE r.round_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
      ORDER BY r.round_at DESC
      LIMIT 100
    `);
    console.table(explain3);

    const start3 = Date.now();
    const [rows3] = await pool.query(`
      SELECT r.*, t.name as table_name
      FROM baccarat_rounds r
      JOIN baccarat_tables t ON r.table_id = t.id
      WHERE r.round_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
      ORDER BY r.round_at DESC
      LIMIT 100
    `);
    const time3 = Date.now() - start3;
    console.log(`✅ Query returned ${rows3.length} rows in ${time3}ms\n`);

    // Test 4: Table lookup by code
    console.log("📊 Test 4: Table lookup by code");
    console.log("=".repeat(60));

    const [explain4] = await pool.query(`
      EXPLAIN SELECT * FROM baccarat_tables 
      WHERE code = 'SFCDF-1'
    `);
    console.table(explain4);

    const start4 = Date.now();
    const [rows4] = await pool.query(`
      SELECT * FROM baccarat_tables 
      WHERE code = 'SFCDF-1'
    `);
    const time4 = Date.now() - start4;
    console.log(`✅ Query returned ${rows4.length} rows in ${time4}ms\n`);

    // Summary
    console.log("=".repeat(60));
    console.log("📈 Performance Summary:");
    console.log("=".repeat(60));
    console.log(`Test 1 (Recent rounds by table): ${time1}ms`);
    console.log(`Test 2 (Filter by winner):        ${time2}ms`);
    console.log(`Test 3 (Last 15 minutes):          ${time3}ms`);
    console.log(`Test 4 (Table lookup):             ${time4}ms`);
    console.log(`Average query time:                ${Math.round((time1 + time2 + time3 + time4) / 4)}ms`);

    console.log("\n✅ All queries should use indexes (check 'key' column in EXPLAIN)");
    console.log("   - If 'key' shows index name → ✅ Using index");
    console.log("   - If 'key' is NULL → ❌ Full table scan (slow!)");

  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    await pool.end();
  }

  console.log("\n🎉 Performance test complete!");
}

testPerformance().catch(console.error);

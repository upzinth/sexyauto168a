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

async function checkDealerData() {
  console.log("🔍 Checking dealer info in database...\n");

  const pool = await mysql.createPool({
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "sexyauto168_baccarat",
    password: process.env.MYSQL_PASSWORD || "GTqp6H76gKeGMsarghu9",
    database: process.env.MYSQL_DATABASE || "sexyauto168_baccarat",
  });

  try {
    // Check dealer info
    const [tables] = await pool.query(`
      SELECT 
        id,
        name,
        code,
        dealer_id,
        dealer_name,
        bet_min_player,
        bet_max_player,
        status,
        updated_at
      FROM baccarat_tables
      ORDER BY updated_at DESC
      LIMIT 10
    `);

    console.log("📊 Recent Tables with Dealer Info:");
    console.table(tables);

    // Count tables with dealer info
    const [stats] = await pool.query(`
      SELECT 
        COUNT(*) as total_tables,
        SUM(CASE WHEN dealer_id IS NOT NULL THEN 1 ELSE 0 END) as tables_with_dealer,
        SUM(CASE WHEN bet_min_player IS NOT NULL THEN 1 ELSE 0 END) as tables_with_bet_limits
      FROM baccarat_tables
    `);

    console.log("\n📈 Statistics:");
    console.table(stats);

    // Check if dealer_id has data
    const hasDealer = stats[0].tables_with_dealer > 0;
    const hasBetLimits = stats[0].tables_with_bet_limits > 0;

    console.log("\n✅ Results:");
    console.log(`   Dealer Info: ${hasDealer ? '✅ WORKING' : '❌ NOT WORKING'}`);
    console.log(`   Bet Limits: ${hasBetLimits ? '✅ WORKING' : '❌ NOT WORKING'}`);

    if (!hasDealer) {
      console.log("\n⚠️  Dealer info not being collected. Need to check collector code.");
    }

  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    await pool.end();
  }
}

checkDealerData().catch(console.error);

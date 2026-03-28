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

async function testDataIntegrity() {
  console.log("🔍 Testing Data Integrity...\n");
  console.log("=".repeat(70));

  const pool = await mysql.createPool({
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "sexyauto168_baccarat",
    password: process.env.MYSQL_PASSWORD || "GTqp6H76gKeGMsarghu9",
    database: process.env.MYSQL_DATABASE || "sexyauto168_baccarat",
  });

  const results = {
    passed: 0,
    failed: 0,
    tests: []
  };

  try {
    // Test 1: Check table structure
    console.log("\n✓ Test 1: Database Schema");
    const [tablesCols] = await pool.query("DESCRIBE baccarat_tables");
    const [roundsCols] = await pool.query("DESCRIBE baccarat_rounds");
    
    const requiredTableCols = ['dealer_name', 'dealer_id', 'bet_min_player', 'bet_max_player'];
    const requiredRoundCols = ['player_card1_rank', 'banker_card1_rank', 'player_card_count'];
    
    const tableColNames = tablesCols.map(c => c.Field);
    const roundColNames = roundsCols.map(c => c.Field);
    
    const tableMissing = requiredTableCols.filter(c => !tableColNames.includes(c));
    const roundMissing = requiredRoundCols.filter(c => !roundColNames.includes(c));
    
    if (tableMissing.length === 0 && roundMissing.length === 0) {
      console.log("   ✅ All required columns present");
      results.passed++;
      results.tests.push({name: "Schema Check", status: "PASS"});
    } else {
      console.log("   ❌ Missing columns:", [...tableMissing, ...roundMissing]);
      results.failed++;
      results.tests.push({name: "Schema Check", status: "FAIL", error: "Missing columns"});
    }

    // Test 2: Check dealer data quality
    console.log("\n✓ Test 2: Dealer Data Quality");
    const [dealerStats] = await pool.query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN dealer_id IS NOT NULL AND dealer_id != '' THEN 1 ELSE 0 END) as with_dealer,
        SUM(CASE WHEN dealer_name IS NOT NULL AND dealer_name != '' THEN 1 ELSE 0 END) as with_name
      FROM baccarat_tables
      WHERE status = 'ACTIVE'
    `);
    
    const dealerCoverage = (dealerStats[0].with_dealer / dealerStats[0].total) * 100;
    console.log(`   Active tables: ${dealerStats[0].total}`);
    console.log(`   With dealer info: ${dealerStats[0].with_dealer} (${dealerCoverage.toFixed(1)}%)`);
    
    if (dealerCoverage >= 50) {
      console.log("   ✅ Good dealer coverage");
      results.passed++;
      results.tests.push({name: "Dealer Coverage", status: "PASS", coverage: dealerCoverage});
    } else {
      console.log("   ❌ Low dealer coverage");
      results.failed++;
      results.tests.push({name: "Dealer Coverage", status: "FAIL", coverage: dealerCoverage});
    }

    // Test 3: Check bet limits
    console.log("\n✓ Test 3: Bet Limits Data");
    const [betStats] = await pool.query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN bet_min_player IS NOT NULL THEN 1 ELSE 0 END) as with_limits
      FROM baccarat_tables
    `);
    
    const limitCoverage = (betStats[0].with_limits / betStats[0].total) * 100;
    console.log(`   Total tables: ${betStats[0].total}`);
    console.log(`   With bet limits: ${betStats[0].with_limits} (${limitCoverage.toFixed(1)}%)`);
    
    if (limitCoverage >= 90) {
      console.log("   ✅ Excellent bet limits coverage");
      results.passed++;
      results.tests.push({name: "Bet Limits Coverage", status: "PASS", coverage: limitCoverage});
    } else {
      console.log("   ⚠️  Partial bet limits coverage");
      results.failed++;
      results.tests.push({name: "Bet Limits Coverage", status: "WARN", coverage: limitCoverage});
    }

    // Test 4: Check rounds data
    console.log("\n✓ Test 4: Rounds Data Integrity");
    const [roundStats] = await pool.query(`
      SELECT 
        COUNT(*) as total_rounds,
        COUNT(DISTINCT table_id) as unique_tables,
        MIN(round_at) as oldest_round,
        MAX(round_at) as newest_round
      FROM baccarat_rounds
    `);
    
    console.log(`   Total rounds: ${roundStats[0].total_rounds}`);
    console.log(`   Unique tables: ${roundStats[0].unique_tables}`);
    console.log(`   Date range: ${roundStats[0].oldest_round} to ${roundStats[0].newest_round}`);
    
    if (roundStats[0].total_rounds > 0) {
      console.log("   ✅ Rounds data present");
      results.passed++;
      results.tests.push({name: "Rounds Data", status: "PASS", count: roundStats[0].total_rounds});
    } else {
      console.log("   ❌ No rounds data");
      results.failed++;
      results.tests.push({name: "Rounds Data", status: "FAIL", count: 0});
    }

    // Test 5: Check foreign key integrity
    console.log("\n✓ Test 5: Foreign Key Integrity");
    const [orphanRounds] = await pool.query(`
      SELECT COUNT(*) as orphans
      FROM baccarat_rounds r
      LEFT JOIN baccarat_tables t ON r.table_id = t.id
      WHERE t.id IS NULL
    `);
    
    console.log(`   Orphan rounds: ${orphanRounds[0].orphans}`);
    
    if (orphanRounds[0].orphans === 0) {
      console.log("   ✅ No orphan records");
      results.passed++;
      results.tests.push({name: "Foreign Key Integrity", status: "PASS"});
    } else {
      console.log("   ❌ Found orphan records");
      results.failed++;
      results.tests.push({name: "Foreign Key Integrity", status: "FAIL", orphans: orphanRounds[0].orphans});
    }

    // Test 6: Check recent data freshness
    console.log("\n✓ Test 6: Data Freshness");
    const [freshness] = await pool.query(`
      SELECT 
        MAX(updated_at) as last_update,
        TIMESTAMPDIFF(MINUTE, MAX(updated_at), NOW()) as minutes_ago
      FROM baccarat_tables
    `);
    
    const minutesAgo = freshness[0].minutes_ago;
    console.log(`   Last update: ${freshness[0].last_update}`);
    console.log(`   Minutes ago: ${minutesAgo}`);
    
    if (minutesAgo <= 5) {
      console.log("   ✅ Data is fresh (updated within 5 minutes)");
      results.passed++;
      results.tests.push({name: "Data Freshness", status: "PASS", minutesAgo});
    } else {
      console.log("   ⚠️  Data might be stale");
      results.failed++;
      results.tests.push({name: "Data Freshness", status: "WARN", minutesAgo});
    }

    // Test 7: Check indexes
    console.log("\n✓ Test 7: Database Indexes");
    const [indexes] = await pool.query(`
      SELECT DISTINCT INDEX_NAME
      FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('baccarat_tables', 'baccarat_rounds')
      AND INDEX_NAME != 'PRIMARY'
    `, [process.env.MYSQL_DATABASE]);
    
    const indexNames = indexes.map(i => i.INDEX_NAME);
    console.log(`   Found indexes: ${indexNames.join(', ')}`);
    
    const requiredIndexes = ['idx_tables_dealer', 'idx_rounds_cards'];
    const hasAllIndexes = requiredIndexes.every(idx => indexNames.includes(idx));
    
    if (hasAllIndexes) {
      console.log("   ✅ All required indexes present");
      results.passed++;
      results.tests.push({name: "Database Indexes", status: "PASS"});
    } else {
      console.log("   ⚠️  Some indexes missing");
      results.failed++;
      results.tests.push({name: "Database Indexes", status: "WARN"});
    }

  } catch (error) {
    console.error("\n❌ Error during testing:", error.message);
    results.failed++;
    results.tests.push({name: "General", status: "ERROR", error: error.message});
  } finally {
    await pool.end();
  }

  // Summary
  console.log("\n" + "=".repeat(70));
  console.log("📊 Data Integrity Test Summary");
  console.log("=".repeat(70));
  console.log(`Total tests: ${results.passed + results.failed}`);
  console.log(`Passed: ${results.passed} ✅`);
  console.log(`Failed/Warnings: ${results.failed} ⚠️`);
  console.log(`Success rate: ${Math.round((results.passed / (results.passed + results.failed)) * 100)}%`);
  
  console.log("\n📋 Detailed Results:");
  results.tests.forEach((test, i) => {
    const icon = test.status === 'PASS' ? '✅' : test.status === 'WARN' ? '⚠️' : '❌';
    console.log(`${i + 1}. ${icon} ${test.name}: ${test.status}`);
  });

  return results;
}

testDataIntegrity().catch(console.error);

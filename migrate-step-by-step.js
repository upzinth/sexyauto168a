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

async function migrateStepByStep() {
  console.log("🚀 Adding detailed data fields step by step...\n");

  const pool = await mysql.createPool({
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "sexyauto168_baccarat",
    password: process.env.MYSQL_PASSWORD || "GTqp6H76gKeGMsarghu9",
    database: process.env.MYSQL_DATABASE || "sexyauto168_baccarat",
  });

  const tableCols = [
    { table: 'baccarat_tables', column: 'bet_min_player', type: 'INT DEFAULT 10' },
    { table: 'baccarat_tables', column: 'bet_max_player', type: 'INT DEFAULT 2000' },
    { table: 'baccarat_tables', column: 'bet_min_banker', type: 'INT DEFAULT 10' },
    { table: 'baccarat_tables', column: 'bet_max_banker', type: 'INT DEFAULT 2000' },
    { table: 'baccarat_tables', column: 'bet_min_tie', type: 'INT DEFAULT 10' },
    { table: 'baccarat_tables', column: 'bet_max_tie', type: 'INT DEFAULT 500' },
    { table: 'baccarat_tables', column: 'bet_min_pair', type: 'INT DEFAULT 10' },
    { table: 'baccarat_tables', column: 'bet_max_pair', type: 'INT DEFAULT 500' },
    { table: 'baccarat_tables', column: 'dealer_name', type: 'VARCHAR(100)' },
    { table: 'baccarat_tables', column: 'dealer_id', type: 'VARCHAR(50)' },
    { table: 'baccarat_tables', column: 'dealer_image_url', type: 'VARCHAR(500)' },
    { table: 'baccarat_rounds', column: 'player_card1_rank', type: 'VARCHAR(2)' },
    { table: 'baccarat_rounds', column: 'player_card1_suit', type: 'VARCHAR(10)' },
    { table: 'baccarat_rounds', column: 'player_card2_rank', type: 'VARCHAR(2)' },
    { table: 'baccarat_rounds', column: 'player_card2_suit', type: 'VARCHAR(10)' },
    { table: 'baccarat_rounds', column: 'player_card3_rank', type: 'VARCHAR(2)' },
    { table: 'baccarat_rounds', column: 'player_card3_suit', type: 'VARCHAR(10)' },
    { table: 'baccarat_rounds', column: 'banker_card1_rank', type: 'VARCHAR(2)' },
    { table: 'baccarat_rounds', column: 'banker_card1_suit', type: 'VARCHAR(10)' },
    { table: 'baccarat_rounds', column: 'banker_card2_rank', type: 'VARCHAR(2)' },
    { table: 'baccarat_rounds', column: 'banker_card2_suit', type: 'VARCHAR(10)' },
    { table: 'baccarat_rounds', column: 'banker_card3_rank', type: 'VARCHAR(2)' },
    { table: 'baccarat_rounds', column: 'banker_card3_suit', type: 'VARCHAR(10)' },
    { table: 'baccarat_rounds', column: 'player_card_count', type: 'TINYINT DEFAULT 2' },
    { table: 'baccarat_rounds', column: 'banker_card_count', type: 'TINYINT DEFAULT 2' },
  ];

  let added = 0;
  let skipped = 0;

  try {
    for (const col of tableCols) {
      try {
        const sql = `ALTER TABLE ${col.table} ADD COLUMN ${col.column} ${col.type}`;
        await pool.query(sql);
        console.log(`✅ Added ${col.table}.${col.column}`);
        added++;
      } catch (error) {
        if (error.code === 'ER_DUP_FIELDNAME') {
          console.log(`⏭️  ${col.table}.${col.column} already exists`);
          skipped++;
        } else {
          console.error(`❌ Error adding ${col.table}.${col.column}:`, error.message);
        }
      }
    }

    // Add indexes
    console.log("\n📊 Adding indexes...");

    try {
      await pool.query('ALTER TABLE baccarat_tables ADD INDEX idx_tables_dealer (dealer_id)');
      console.log("✅ Added idx_tables_dealer");
    } catch (error) {
      if (error.code === 'ER_DUP_KEYNAME') {
        console.log("⏭️  idx_tables_dealer already exists");
      } else {
        console.error("❌ Error:", error.message);
      }
    }

    try {
      await pool.query('ALTER TABLE baccarat_rounds ADD INDEX idx_rounds_cards (player_card_count, banker_card_count)');
      console.log("✅ Added idx_rounds_cards");
    } catch (error) {
      if (error.code === 'ER_DUP_KEYNAME') {
        console.log("⏭️  idx_rounds_cards already exists");
      } else {
        console.error("❌ Error:", error.message);
      }
    }

    console.log(`\n✅ Migration complete! Added: ${added}, Skipped: ${skipped}`);

    // Show final schema
    console.log("\n📋 Final Schema:");
    const [tableSchema] = await pool.query('DESCRIBE baccarat_tables');
    console.log("\nbaccarat_tables:");
    console.table(tableSchema.slice(-11)); // Show last 11 columns (new ones)

    const [roundSchema] = await pool.query('DESCRIBE baccarat_rounds');
    console.log("\nbaccarat_rounds:");
    console.table(roundSchema.slice(-14)); // Show last 14 columns (new ones)

  } catch (error) {
    console.error("❌ Fatal error:", error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }

  console.log("\n🎉 All detailed fields added successfully!");
}

migrateStepByStep().catch(console.error);

-- Migration: Add detailed fields for bet limits, cards, and dealer info
-- Run this to add new columns to existing tables

-- ============================================
-- 1. Add bet limit fields to baccarat_tables
-- ============================================

ALTER TABLE baccarat_tables
ADD COLUMN bet_min_player INT DEFAULT 10,
ADD COLUMN bet_max_player INT DEFAULT 2000,
ADD COLUMN bet_min_banker INT DEFAULT 10,
ADD COLUMN bet_max_banker INT DEFAULT 2000,
ADD COLUMN bet_min_tie INT DEFAULT 10,
ADD COLUMN bet_max_tie INT DEFAULT 500,
ADD COLUMN bet_min_pair INT DEFAULT 10,
ADD COLUMN bet_max_pair INT DEFAULT 500,
ADD COLUMN dealer_name VARCHAR(100),
ADD COLUMN dealer_id VARCHAR(50),
ADD COLUMN dealer_image_url VARCHAR(500);

-- ============================================
-- 3. Add card details to baccarat_rounds
-- ============================================

-- Player cards (up to 3 cards)
ALTER TABLE baccarat_rounds
ADD COLUMN
IF NOT EXISTS player_card1_rank VARCHAR
(2),
ADD COLUMN
IF NOT EXISTS player_card1_suit VARCHAR
(10),
ADD COLUMN
IF NOT EXISTS player_card2_rank VARCHAR
(2),
ADD COLUMN
IF NOT EXISTS player_card2_suit VARCHAR
(10),
ADD COLUMN
IF NOT EXISTS player_card3_rank VARCHAR
(2),
ADD COLUMN
IF NOT EXISTS player_card3_suit VARCHAR
(10);

-- Banker cards (up to 3 cards)
ALTER TABLE baccarat_rounds
ADD COLUMN
IF NOT EXISTS banker_card1_rank VARCHAR
(2),
ADD COLUMN
IF NOT EXISTS banker_card1_suit VARCHAR
(10),
ADD COLUMN
IF NOT EXISTS banker_card2_rank VARCHAR
(2),
ADD COLUMN
IF NOT EXISTS banker_card2_suit VARCHAR
(10),
ADD COLUMN
IF NOT EXISTS banker_card3_rank VARCHAR
(2),
ADD COLUMN
IF NOT EXISTS banker_card3_suit VARCHAR
(10);

-- Card count for each side
ALTER TABLE baccarat_rounds
ADD COLUMN
IF NOT EXISTS player_card_count TINYINT DEFAULT 2,
ADD COLUMN
IF NOT EXISTS banker_card_count TINYINT DEFAULT 2;

-- ============================================
-- 4. Create indexes for new fields
-- ============================================

ALTER TABLE baccarat_tables
ADD INDEX idx_tables_dealer (dealer_id);

ALTER TABLE baccarat_rounds
ADD INDEX idx_rounds_cards (player_card_count, banker_card_count);

-- ============================================
-- 5. Show updated schema
-- ============================================

DESCRIBE baccarat_tables;
DESCRIBE baccarat_rounds;
ALTER TABLE baccarat_tables
ADD INDEX idx_tables_dealer (dealer_id);

ALTER TABLE baccarat_rounds
ADD INDEX idx_rounds_cards (player_card_count, banker_card_count);

-- ============================================
-- 5. Show updated schema
-- ============================================

DESCRIBE baccarat_tables;
DESCRIBE baccarat_rounds;

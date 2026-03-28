-- MySQL Optimization Script for Baccarat Control Center
-- Run this to add performance indexes

-- ============================================
-- 1. Indexes for baccarat_rounds table
-- ============================================

-- Most common query: Get recent rounds by table
CREATE INDEX IF NOT EXISTS idx_rounds_table_time 
ON baccarat_rounds(table_id, round_at DESC);

-- Filter by winner
CREATE INDEX IF NOT EXISTS idx_rounds_winner_time 
ON baccarat_rounds(winner, round_at DESC);

-- Get rounds by table and winner (for statistics)
CREATE INDEX IF NOT EXISTS idx_rounds_table_winner 
ON baccarat_rounds(table_id, winner, round_at DESC);

-- Unique constraint for preventing duplicates
CREATE UNIQUE INDEX IF NOT EXISTS idx_rounds_unique 
ON baccarat_rounds(table_id, round_number, round_at);

-- ============================================
-- 2. Indexes for baccarat_tables table
-- ============================================

-- Filter active tables
CREATE INDEX IF NOT EXISTS idx_tables_status 
ON baccarat_tables(status, code);

-- Lookup by code (used in collector)
CREATE INDEX IF NOT EXISTS idx_tables_code 
ON baccarat_tables(code);

-- ============================================
-- 3. Indexes for users table
-- ============================================

-- Login lookup
CREATE INDEX IF NOT EXISTS idx_users_username 
ON users(username);

-- Role-based queries
CREATE INDEX IF NOT EXISTS idx_users_role 
ON users(role);

-- ============================================
-- 4. Indexes for sessions table
-- ============================================

-- Session lookup
CREATE INDEX IF NOT EXISTS idx_sessions_token 
ON sessions(session_token);

-- Cleanup expired sessions
CREATE INDEX IF NOT EXISTS idx_sessions_expires 
ON sessions(expires_at);

-- ============================================
-- 5. Analyze tables for query optimization
-- ============================================

ANALYZE TABLE baccarat_rounds;
ANALYZE TABLE baccarat_tables;
ANALYZE TABLE users;
ANALYZE TABLE sessions;

-- ============================================
-- 6. Show index usage
-- ============================================

SELECT 
    TABLE_NAME,
    INDEX_NAME,
    COLUMN_NAME,
    SEQ_IN_INDEX,
    CARDINALITY
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('baccarat_rounds', 'baccarat_tables', 'users', 'sessions')
ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX;

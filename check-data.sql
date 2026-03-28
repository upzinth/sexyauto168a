-- ตรวจสอบโต๊ะที่ดึงมาจาก SFCDF
SELECT id, name, code, status, created_at 
FROM baccarat_tables 
WHERE code LIKE 'SFCDF-%' 
ORDER BY id 
LIMIT 10;

-- ตรวจสอบจำนวนรอบทั้งหมดที่เก็บได้
SELECT 
    t.name AS table_name,
    COUNT(r.id) AS total_rounds,
    SUM(CASE WHEN r.winner = 'BANKER' THEN 1 ELSE 0 END) AS banker_wins,
    SUM(CASE WHEN r.winner = 'PLAYER' THEN 1 ELSE 0 END) AS player_wins,
    SUM(CASE WHEN r.winner = 'TIE' THEN 1 ELSE 0 END) AS tie_wins,
    SUM(r.player_pair) AS player_pairs,
    SUM(r.banker_pair) AS banker_pairs
FROM baccarat_tables t
LEFT JOIN baccarat_rounds r ON r.table_id = t.id
WHERE t.code LIKE 'SFCDF-%'
GROUP BY t.id, t.name
ORDER BY total_rounds DESC
LIMIT 10;

-- ตรวจสอบรอบล่าสุด 20 รอบ
SELECT 
    t.name AS table_name,
    r.round_number,
    r.round_at,
    r.winner,
    r.player_pair,
    r.banker_pair,
    r.note
FROM baccarat_rounds r
JOIN baccarat_tables t ON t.id = r.table_id
WHERE t.code LIKE 'SFCDF-%'
ORDER BY r.round_at DESC
LIMIT 20;

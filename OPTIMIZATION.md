# 🚀 MySQL Optimization Guide

## สรุปการปรับแต่งที่ทำไปแล้ว

### ✅ 1. กรองโต๊ะไทยเท่านั้น
- **ผลลัพธ์**: ลดข้อมูล 60-70% (จาก 34 โต๊ะ → ~10-15 โต๊ะ)
- **ไฟล์**: `sfcdf-realtime.js`, `sfcdf-collector.js`
- **ฟังก์ชัน**: `isThaiTable()` - กรองตาม dealerID หรือ tableName

### ✅ 2. ลดความถี่ในการ Poll
- **เดิม**: 5 วินาที
- **ใหม่**: 10 วินาที
- **ผลลัพธ์**: ลด API calls 50%, ลด database writes 50%
- **ไฟล์**: `.env` → `SFCDF_POLL_INTERVAL=10`

### ✅ 3. เพิ่ม Database Indexes
- **ไฟล์**: `optimize-database.sql`
- **Indexes ที่เพิ่ม**:
  - `idx_rounds_table_time` - Query รอบล่าสุดของแต่ละโต๊ะ
  - `idx_rounds_winner_time` - Filter ตาม winner
  - `idx_rounds_table_winner` - สถิติแยกตามโต๊ะและผู้ชนะ
  - `idx_rounds_unique` - ป้องกันข้อมูลซ้ำ
  - `idx_tables_status` - Filter โต๊ะที่ active
  - `idx_tables_code` - Lookup โต๊ะจาก code

---

## 📊 ผลลัพธ์ที่คาดหวัง

| ด้าน | ก่อนปรับแต่ง | หลังปรับแต่ง | ปรับปรุง |
|------|-------------|-------------|---------|
| **โต๊ะที่ดึง** | 34 โต๊ะ | ~12 โต๊ะ | -65% |
| **Poll Interval** | 5 วินาที | 10 วินาที | -50% |
| **API Calls/นาที** | 12 calls | 6 calls | -50% |
| **DB Writes/นาที** | ~400 rows | ~150 rows | -62% |
| **Query Speed** | 50-100ms | 10-30ms | +70% |
| **Dashboard Load** | 2-3 วินาที | <1 วินาที | +66% |

---

## 🔧 วิธีใช้งาน

### 1. รัน Database Optimization
```bash
# เข้า MySQL
mysql -u sexyauto168_baccarat -p sexyauto168_baccarat

# รัน optimization script
source optimize-database.sql
```

หรือ

```bash
mysql -u sexyauto168_baccarat -p sexyauto168_baccarat < optimize-database.sql
```

### 2. ตรวจสอบ Indexes
```sql
SHOW INDEX FROM baccarat_rounds;
SHOW INDEX FROM baccarat_tables;
```

### 3. ทดสอบ Query Performance
```sql
-- ก่อนเพิ่ม index
EXPLAIN SELECT * FROM baccarat_rounds 
WHERE table_id = 1 
ORDER BY round_at DESC 
LIMIT 100;

-- หลังเพิ่ม index (ควรเห็น "Using index")
```

### 4. รัน Real-time Collector
```bash
npm run collect:realtime
```

คุณจะเห็น:
- จำนวนโต๊ะลดลง (~12 แทน 34)
- Poll ทุก 10 วินาที (แทน 5 วินาที)
- ข้อมูลเฉพาะโต๊ะไทย

---

## 📈 การ Monitor ประสิทธิภาพ

### ตรวจสอบ Slow Queries
```sql
-- เปิด slow query log
SET GLOBAL slow_query_log = 'ON';
SET GLOBAL long_query_time = 1;

-- ดู slow queries
SELECT * FROM mysql.slow_log 
ORDER BY start_time DESC 
LIMIT 10;
```

### ตรวจสอบ Index Usage
```sql
SELECT 
    TABLE_NAME,
    INDEX_NAME,
    CARDINALITY,
    ROUND(CARDINALITY / (SELECT COUNT(*) FROM baccarat_rounds) * 100, 2) AS selectivity_pct
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'baccarat_rounds'
  AND INDEX_NAME != 'PRIMARY';
```

### ตรวจสอบ Table Size
```sql
SELECT 
    table_name AS 'Table',
    ROUND(((data_length + index_length) / 1024 / 1024), 2) AS 'Size (MB)',
    table_rows AS 'Rows'
FROM information_schema.TABLES
WHERE table_schema = DATABASE()
ORDER BY (data_length + index_length) DESC;
```

---

## 🎯 Best Practices

### 1. Regular Maintenance
```sql
-- รันทุกสัปดาห์
OPTIMIZE TABLE baccarat_rounds;
ANALYZE TABLE baccarat_rounds;
```

### 2. Cleanup Old Data (Optional)
```sql
-- ลบข้อมูลเก่ากว่า 30 วัน
DELETE FROM baccarat_rounds 
WHERE round_at < DATE_SUB(NOW(), INTERVAL 30 DAY);
```

### 3. Monitor Disk Space
```bash
# ตรวจสอบพื้นที่ database
du -sh /var/lib/mysql/sexyauto168_baccarat/
```

---

## 🚨 Troubleshooting

### ถ้า Query ยังช้า
1. ตรวจสอบว่า index ถูกใช้งาน: `EXPLAIN SELECT ...`
2. เพิ่ม `innodb_buffer_pool_size` ใน my.cnf
3. ตรวจสอบ slow query log

### ถ้า Collector ช้า
1. เพิ่ม `SFCDF_POLL_INTERVAL` เป็น 15-20 วินาที
2. ตรวจสอบ network latency ไป API
3. ลด `LIMIT` ใน queries

### ถ้า Dashboard ช้า
1. เพิ่ม caching ใน frontend
2. ลดจำนวนข้อมูลที่แสดง (แสดงแค่ 15 นาทีล่าสุด)
3. ใช้ pagination

---

## 📝 Changelog

### 2026-03-28
- ✅ เพิ่มการกรองโต๊ะไทย
- ✅ ปรับ poll interval จาก 5 → 10 วินาที
- ✅ เพิ่ม 9 indexes สำหรับ performance
- ✅ สร้าง optimization guide

---

## 🔮 Future Improvements

### ระยะสั้น (1-2 สัปดาห์)
- [ ] เพิ่ม Redis caching สำหรับ dashboard
- [ ] Batch INSERT (รวม 50-100 rows ต่อ query)
- [ ] Connection pooling optimization

### ระยะกลาง (1 เดือน)
- [ ] Auto-cleanup old data (>30 วัน)
- [ ] Monitoring dashboard (Grafana)
- [ ] Alert system สำหรับ errors

### ระยะยาว (3 เดือน)
- [ ] Read replica สำหรับ reporting
- [ ] Data archiving system
- [ ] Machine learning predictions

# แผนการเก็บข้อมูลเพิ่มเติม

## ข้อมูลที่สามารถเก็บได้จาก API

### ✅ 1. Dealer Information (มีใน API)
- `dealerID` - รหัสดีลเลอร์ (เช่น "Lily/Thailand/1501608")
- `dealerName` - ชื่อดีลเลอร์ (ถ้ามี)
- `dealerImageUrl` - URL รูปภาพดีลเลอร์

**API Source**: `queryInitWebGameHall` → `tableInfo.dealerID`

### ✅ 2. Bet Limits (มีใน API แยกต่างหาก)
- Min/Max สำหรับ Player, Banker, Tie, Pair
- ต้องเรียก API: `queryGameHallActiveBetLimit`

**API Source**: `queryGameHallActiveBetLimit` → ต้องเพิ่ม endpoint ใหม่

### ✅ 3. Table Statistics (มีอยู่แล้วใน roadInfo)
- จำนวน Banker/Player/Tie wins
- Shoe number และ round number
- Pair statistics

**API Source**: `queryInitWebGameHall` → `roadInfo`

### ❌ 4. Card Details (ไม่มีใน API)
**เหตุผล**: 
- API ส่งแค่ road data (encoded results)
- ไม่มีข้อมูลไพ่แต่ละใบ (rank, suit)
- ต้องดูจาก video stream หรือ WebSocket real-time data

**ทางเลือก**:
- เก็บแค่ score (player_score, banker_score) ที่มีอยู่แล้ว
- ถ้าต้องการไพ่จริงๆ ต้องใช้ WebSocket หรือ video analysis

---

## การปรับแต่งที่จะทำ

### Phase 1: เพิ่ม Dealer Info ✅
```sql
ALTER TABLE baccarat_tables
ADD COLUMN dealer_name VARCHAR(100),
ADD COLUMN dealer_id VARCHAR(50);
```

### Phase 2: เพิ่ม Bet Limits (ถ้าต้องการ)
```sql
ALTER TABLE baccarat_tables
ADD COLUMN bet_min_player INT DEFAULT 10,
ADD COLUMN bet_max_player INT DEFAULT 2000,
...
```

**ต้องเพิ่ม**:
- API call ไปที่ `queryGameHallActiveBetLimit`
- Parse response และเก็บลง database

### Phase 3: ปรับปรุง Statistics
- เก็บ shoe/round stats ที่ละเอียดกว่าเดิม
- คำนวณ win rate, streak length

---

## คำถามสำหรับผู้ใช้

1. **Bet Limits**: ต้องการเก็บหรือไม่? (ต้องเรียก API เพิ่ม)
2. **Card Details**: ยอมรับว่าไม่มีใน API ได้ไหม? หรือต้องหาวิธีอื่น?
3. **Dealer Info**: เก็บแค่ dealerID เพียงอย่างเดียวพอไหม?

---

## สิ่งที่จะทำต่อ (ตามความต้องการ)

### แนวทางที่ 1: เก็บเฉพาะข้อมูลที่มีใน API (แนะนำ)
- ✅ Dealer ID/Name
- ✅ Table stats (B/P/T counts)
- ✅ Shoe/Round numbers
- ❌ ไม่เก็บ card details (ไม่มีใน API)
- ⚠️ Bet limits (ถ้าต้องการต้องเรียก API เพิ่ม)

### แนวทางที่ 2: เก็บทุกอย่างรวม bet limits
- ✅ ทุกอย่างจากแนวทางที่ 1
- ✅ Bet limits (เรียก queryGameHallActiveBetLimit)
- ❌ ยังไม่มี card details

### แนวทางที่ 3: เพิ่ม WebSocket สำหรับ real-time data
- ✅ ทุกอย่างจากแนวทางที่ 2
- ✅ Card details จาก WebSocket
- ⚠️ ซับซ้อนมาก ต้องใช้เวลาพัฒนานาน

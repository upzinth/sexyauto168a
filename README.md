# Baccarat Data Vault

ระบบจัดการบาคาร่าแบบหลายโต๊ะ หลายผู้ใช้ พร้อม MySQL, login, dashboard และรายงานขั้นสูง

## ความสามารถ

- ล็อกอินด้วย session
- รองรับหลายผู้ใช้ `admin` และ `operator`
- รองรับหลายโต๊ะบาคาร่า
- บันทึกผลแต่ละรอบลง MySQL
- รายงานภาพรวม PLAYER / BANKER / TIE / Pair / Natural
- รายงานรายโต๊ะและรายชั่วโมง
- แสดง Bead Plate และ Big Road
- จัดการผู้ใช้และโต๊ะจาก dashboard

## วิธีใช้งาน

1. ติดตั้ง dependencies:
```bash
npm install
```

2. ตั้งค่า environment variables ใน `.env`:
```env
cp .env.example .env
# แก้ไขค่าต่าง ๆ ตามต้องการ
```

3. สร้างฐานข้อมูล MySQL และรัน schema:
```bash
mysql -u root -p < schema.sql
```

4. **[แนะนำ]** รัน database optimization:
```bash
mysql -u sexyauto168_baccarat -p sexyauto168_baccarat < optimize-database.sql
```

5. รัน server:
```bash
npm start
```

6. เปิดเบราว์เซอร์ที่ `http://localhost:3033`

## 🚀 Performance Optimization

ระบบได้รับการปรับแต่งประสิทธิภาพแล้ว:
- ✅ **กรองโต๊ะไทยเท่านั้น** - ลดข้อมูล 65%
- ✅ **Database Indexes** - Query เร็วขึ้น 70%
- ✅ **Poll Interval 10 วินาที** - ลด API calls 50%
- ✅ **แสดงข้อมูล 15 นาทีล่าสุด** - Dashboard โหลดเร็วขึ้น

ดูรายละเอียดใน `OPTIMIZATION.md`

## ดึงข้อมูลจาก SFCDF

### แบบครั้งเดียว (One-time)

1. ใส่ค่า `SFCDF_JSESSIONID` ที่ยัง active ลงใน `.env`
2. ตรวจสอบค่า `SFCDF_BASE_URL` และ `SFCDF_HALL_TYPE`
3. รันคำสั่ง `npm run collect:sfcdf`

### แบบเรียลไทม์ (Real-time)

1. ใส่ค่า `SFCDF_JSESSIONID` ที่ยัง active ลงใน `.env`
2. ตั้งค่า `SFCDF_POLL_INTERVAL` (วินาที, default = 10)
3. รันคำสั่ง `npm run collect:realtime`
4. กด `Ctrl+C` เพื่อหยุด

สคริปต์ `sfcdf-collector.js` จะ:
- เรียก `queryInitWebGameHall` เพื่อดึงรายการโต๊ะและ `roadInfo` (big road snapshot)
- เรียก `queryWebGameHallInformation` เพื่อดึงสถานะโต๊ะ live
- เรียก `queryWebGameHallRoad` เพื่อดึง incremental update
- Decode `bigRoads` จาก road code (0-14) เป็นผล BANKER/PLAYER/TIE พร้อม pair
- บันทึกโต๊ะเข้า `baccarat_tables` และผลรายตาเข้า `baccarat_rounds`

### Road Code Mapping

- **0** = BANKER (no pair)
- **1** = BANKER + Player Pair
- **2** = TIE (no pair)
- **4** = BANKER + Banker Pair
- **8** = PLAYER (no pair)
- **9** = PLAYER + Player Pair
- **12** = PLAYER + Banker Pair
- และอื่น ๆ ตามตาราง decode ใน `sfcdf-collector.js`

หมายเหตุ: ข้อมูลที่ได้จาก `bigRoads` เป็น snapshot ของรอบที่แสดงบน big road ดังนั้นจำนวนรอบอาจไม่ครบ 100% ทุกตา (เช่น ตา TIE บางตาอาจไม่แสดงใน big road) แต่เพียงพอสำหรับการวิเคราะห์แนวโน้มและสถิติหลัก

## ไฟล์สำคัญ

- `server-mysql.js` - backend หลัก
- `schema.sql` - schema MySQL
- `dashboard.html` - หน้า dashboard
- `dashboard.js` - frontend logic
- `dashboard.css` - UI dashboard
- `.env.example` - ตัวอย่าง config

## ผู้ใช้เริ่มต้น

- `username: admin`
- `password: admin123`

## หมายเหตุ

- ระบบจะสร้างฐานข้อมูลและตารางที่จำเป็นให้อัตโนมัติเมื่อเชื่อม MySQL ได้
- ระบบจะสร้างผู้ใช้ admin เริ่มต้นให้อัตโนมัติถ้ายังไม่มี
- หากต้องการ production จริง ควรเปลี่ยนรหัสผ่าน admin ทันที

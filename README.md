# Power Up! Personal Learning Portfolio (Group 13)

เว็บแอปสำหรับสร้าง Portfolio และบันทึก Portfolio Items โดย Server ตรวจสอบข้อมูลและจัดเก็บเป็น JSON บนเครื่องที่รันระบบ ข้อมูลจึงใช้ร่วมกันได้จาก Browser/เครื่องอื่นที่เปิด Public URL เดียวกัน และไม่พึ่ง `localStorage` เป็นแหล่งข้อมูลหลัก

## เริ่มใช้งานในเครื่อง

ต้องติดตั้ง Node.js รุ่นที่รองรับ `node:` modules (แนะนำ Node.js 18 ขึ้นไป) จากนั้นรัน:

```powershell
node server.js
```

เปิด `http://localhost:3000` ข้อมูลจะถูกสร้างและบันทึกไว้ที่ `data/portfolios.json` ซึ่งอยู่นอกไฟล์ที่ Web Server เปิดให้เข้าถึงโดยตรง และถูกยกเว้นจาก Git ด้วย `.gitignore` อย่าเพิ่มไฟล์ข้อมูลจริงลง Repository

## Deploy บน AWS EC2

1. สร้าง EC2 instance และติดตั้ง Node.js; ใช้ EBS volume ที่คงอยู่หลัง reboot สำหรับระบบและไฟล์ `data/portfolios.json`
2. ใน Security Group เปิด SSH (TCP 22) เฉพาะ IP ผู้ดูแล และเปิด TCP 3000 สำหรับผู้ใช้ที่จะเข้าถึงแอปเท่านั้น อย่าเปิดพอร์ตอื่นโดยไม่จำเป็น
3. Clone Repository แล้วเริ่มแอปด้วย `PORT=3000 node server.js` ให้ process manager เช่น `systemd` ดูแลการเริ่มใหม่และตั้งค่าให้เริ่มอัตโนมัติหลัง reboot
4. เข้าถึงได้ที่ `http://<EC2-Public-IP>:3000` หรือ `http://<DNS>:3000` และตรวจให้แน่ใจว่า Network ACL/Firewall อนุญาตพอร์ตดังกล่าวด้วย
5. สำรองไฟล์ `data/portfolios.json` และ EBS อย่างเหมาะสม ข้อมูลที่เก็บเป็นไฟล์จะคงอยู่เมื่อ restart script หรือ reboot instance แต่ไม่ทดแทนการสำรองข้อมูล

สำหรับการใช้งานจริงที่เปิดสู่สาธารณะ ควรเพิ่ม HTTPS ผ่าน reverse proxy และใช้ TLS; อย่าเปิดเผยรหัสผ่าน, AWS credentials, private keys หรือข้อมูลส่วนบุคคล ห้ามใช้ชื่อ/Profile เพื่ออ้างสิทธิ์ในการแก้ไขข้อมูล ระบบนี้เป็นข้อมูลทดลองที่ไม่มี Login และผู้ใช้ที่เข้าถึง URL สามารถแก้ไขข้อมูลร่วมกันได้

## การจัดการ Portfolio และแลกเปลี่ยน Item

- สร้างและเลือก Portfolio จากรายการด้านซ้าย จากนั้นเพิ่มหรือลบ Item ได้
- วาง Portfolio Item JSON ในช่องนำเข้าและกด **Import และตรวจสอบ** ระบบใช้ `JSON.parse()` และตรวจ Field/ชนิดข้อมูลก่อนเติมแบบฟอร์ม ให้ตรวจและปรับ Reflection ทั้ง 4 ช่องให้ตรงกับสิ่งที่ทำจริง แล้วเลือก Portfolio ปลายทางและกดบันทึก
- `id`, `title`, `type`, `date`, `role`, `description`, `skills`, `reflection` และ `evidence` คงชื่อและชนิดตาม Checkpoint; `evidence` ต้องมี URL `http(s)` อย่างน้อยหนึ่งรายการ Metadata ที่รองรับเพิ่มเติม ได้แก่ `challengeId`, `hostGroup`, `category` (`discover`, `mix`, `levelup`) และ `schemaVersion` (`"1.0"`)
- ระบบปฏิเสธ Item ID ที่ซ้ำ และ Server ตรวจสอบข้อมูลซ้ำก่อนบันทึก
- ปุ่ม **Export My Portfolio** ดาวน์โหลด Portfolio ที่เลือกเป็น `my-portfolio.json`

## ตัวอย่าง JSON และการตรวจสอบ

`sample-portfolio-1.json` และ `sample-portfolio-2.json` เป็นข้อมูลตัวอย่างตามโครงสร้าง Portfolio ของ Checkpoint

```powershell
node --test
```

# ย้าย URL ไปที่ GitHub Organization `ptm-warehouse` (ตัดสินใจแล้ว · v3.29)

URL ใหม่: `https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/` (ไม่มีชื่อบัญชีส่วนตัวแล้ว) — repo เดิมย้ายไปอยู่ใต้ Organization ข้อมูลผู้ใช้ / แผน / สิทธิ์อยู่ใน Supabase จึงไม่หาย; PR และประวัติโค้ดย้ายตามไปด้วย

## เช็กลิสต์ (ทำตามลำดับ)
**A. เตรียมก่อนย้าย (ปลอดภัย · URL เดิมยังใช้ได้ตลอด)**
1. Merge PR v3.29 (โค้ดใช้ได้ทั้ง 2 URL) แล้วรอให้ GitHub Pages อัปเดต
2. **Supabase → Authentication → URL Configuration → Redirect URLs** เพิ่ม `https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/` และ `https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/**` (ของเดิมเก็บไว้)
3. **Cloudflare R2 → bucket → Settings → CORS policy** ใส่ `AllowedOrigins` ทั้ง `https://ptm-warehouse.github.io` และ `https://nattapongfc11-max.github.io` (ไม่มี `/` ท้าย ไม่มี path)
4. **Edge Functions `users` และ `photos`**: deploy เวอร์ชันใหม่จาก repo (รับ origin ใหม่) — ถ้าเคยตั้ง secret `ALLOWED_ORIGINS` ไว้ ให้เพิ่ม `,https://ptm-warehouse.github.io` แทน

**B. ย้ายจริง (ทำโดยเจ้าของบัญชี GitHub)**
5. GitHub → รูปโปรไฟล์ → **Your organizations → New organization** → แผน **Free** → ชื่อ `ptm-warehouse` (ถ้าชื่อซ้ำ เลือกชื่ออื่นแล้วแจ้งผม จะปรับเอกสาร/โค้ดตาม)
6. repo → **Settings → General → Danger Zone → Transfer ownership** → เลือก `ptm-warehouse` → พิมพ์ชื่อ repo ยืนยัน
7. repo ที่ย้ายแล้ว → **Settings → Pages** ตรวจว่า Source = `main` / root → รอ 1–5 นาที → เปิด `https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/` ทดสอบ Login
8. **Supabase → URL Configuration → Site URL** = URL ใหม่

**C. หลังย้าย**
9. ผู้ใช้ทุกคนเปิด URL ใหม่ แล้ว **Login ใหม่ 1 ครั้ง** (session / โลโก้ที่อัปโหลด / ภาษาที่เลือก เก็บแยกตาม URL); ใครติดตั้งเป็นแอป (PWA) ไว้ ให้ถอนแล้วติดตั้งใหม่จาก URL ใหม่; อัปเดตบุ๊กมาร์ก
10. **URL เดิมจะเปิดไม่ได้** (GitHub ไม่ทำ redirect ให้ github.io) — ถ้าต้องการให้ลิงก์เก่าที่แจกไปแล้วพาไปที่ใหม่ ให้สร้าง repo ชื่อ `CLC-WH-Loading-Calculator` ใต้บัญชีเดิม เปิด Pages แล้วใส่ `index.html` บรรทัดเดียว: `<meta http-equiv="refresh" content="0;url=https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/">`
11. ลบ origin เก่าออกจาก R2 CORS / Redirect URLs เมื่อไม่มีใครใช้ URL เดิมแล้ว
12. **Claude / GitHub App:** ติดตั้ง GitHub App ที่ใช้กับ Claude ให้ครอบคลุม Organization `ptm-warehouse` และเพิ่ม repo ที่ย้ายแล้วอีกครั้ง มิฉะนั้นเปิด PR ต่อจากนี้ไม่ได้

---

# ทำให้ URL ของระบบ CLC เป็นทางการ

ตอนนี้ระบบเปิดที่ `https://nattapongfc11-max.github.io/CLC-WH-Loading-Calculator/` ซึ่งเป็นชื่อบัญชี GitHub ส่วนตัว
ต้องการชื่อแบบ `https://clc.<โดเมนของบริษัท>` ต้องมี **โดเมนที่บริษัทเป็นเจ้าของ** ก่อน — ตั้งชื่อจากฝั่งโค้ดอย่างเดียวไม่ได้
(ไฟล์ `CNAME` ที่ไม่มีโดเมนจริงรองรับจะทำให้เว็บล่ม จึงยังไม่ได้ใส่ไว้ใน repo)

## สิ่งที่ทำในโค้ดแล้ว (v3.1)
- ชื่อหน้า / คำอธิบาย / ไอคอนแท็บ / สีธีม ของบราวเซอร์ (ไม่มีคำว่า "v2" แล้ว)
- `noindex` — Google ไม่เอาหน้า Login ของระบบภายในไปแสดงในผลค้นหา (ลบ meta `robots` ใน `index.html` ได้ถ้าต้องการให้ค้นเจอ)

## ตัวเลือก (เรียงจากง่ายไปยาก)
| # | วิธี | ได้ URL แบบ | ต้องมี |
|---|------|-------------|--------|
| A | โดเมนบริษัท + GitHub Pages | `https://clc.pioneer-xxx.com` | IT เพิ่ม DNS `CNAME` |
| B | ย้าย repo ไปอยู่ใน GitHub Organization ของบริษัท | `https://<org>.github.io/CLC-WH-Loading-Calculator/` | สร้าง Org + Transfer repo |
| C | Cloudflare Pages / Workers (มีบัญชี Cloudflare อยู่แล้วสำหรับ R2) | `https://clc.pioneer-xxx.com` | โดเมนอยู่ใน Cloudflare DNS |

### วิธี A (แนะนำ)
1. ขอ IT เพิ่ม DNS record: ชนิด `CNAME` · ชื่อ `clc` · ค่า `nattapongfc11-max.github.io` (ถ้า repo ย้ายไป Organization ให้ใช้ `<org>.github.io`)
2. GitHub → repo → **Settings → Pages → Custom domain** ใส่ `clc.pioneer-xxx.com` → Save → รอ DNS check เป็นสีเขียว → ติ๊ก **Enforce HTTPS**
   (GitHub จะสร้างไฟล์ `CNAME` ใน repo ให้เอง)
3. ทำตาม "ต้องแก้หลังเปลี่ยน URL" ด้านล่างให้ครบ — **ถ้าข้ามข้อ 3 Login ยืนยันอีเมลและรูปถ่ายตู้จะใช้ไม่ได้**

## ต้องแก้หลังเปลี่ยน URL (origin ใหม่)
| ที่ไหน | ต้องทำ |
|--------|--------|
| Supabase → Authentication → URL Configuration | **Site URL** = URL ใหม่ · เพิ่มใน **Redirect URLs** (ลิงก์ยืนยันอีเมล / รีเซ็ตรหัสผ่านจะกลับมาที่ URL นี้) |
| Cloudflare R2 bucket → Settings → CORS policy | `AllowedOrigins` ใส่ `https://clc.pioneer-xxx.com` (เฉพาะ origin ไม่มี `/` ท้ายและไม่มี path) — ช่วงเปลี่ยนให้ใส่ทั้งของเก่าและของใหม่ |
| Supabase Edge Function `photos` | ถ้าตั้ง secret `ALLOWED_ORIGINS` ไว้ ให้เพิ่ม origin ใหม่ (คั่นด้วย `,`) |
| บุ๊กมาร์ก / README / ลิงก์ที่แจก | อัปเดตเป็น URL ใหม่ (URL เก่ายังเปิดได้จนกว่าจะปิด Pages) |

ข้อมูลของผู้ใช้ (แผน, สิทธิ์) อยู่ใน Supabase จึงไม่หายเมื่อเปลี่ยน URL แต่ **โลโก้ที่อัปโหลดและภาษาที่เลือกไว้ใน browser เดิม** เก็บแบบแยกตาม URL — ต้องตั้งใหม่ครั้งเดียวบน URL ใหม่

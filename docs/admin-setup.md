# ติดตั้งหลังบ้านและระบบ build อัตโนมัติ

คู่มือนี้สำหรับผู้ดูแลระบบ ส่วนคู่มือสำหรับพนักงานที่ใช้หลังบ้านอยู่ที่ [admin-guide.md](admin-guide.md)

```
พนักงาน → localhost:4321/admin (หลังบ้านของร้าน) → ไฟล์ใน src/content ─ ปุ่ม "เผยแพร่" ─┐
ERP (ส่งผลงานเป็นร่าง) ────────────────────────────────────────────────────────────┼─► GitHub repo ─► โฮสต์ build ─► เว็บ
ผู้ดูแลแก้โค้ด (git push) ──────────────────────────────────────────────────────────┘
```

- **หลังบ้าน:** เขียนเองอยู่ใน `src/admin/` ทำงานเฉพาะตอนรัน `npm run dev` เว็บที่ build แล้วไม่มีหน้าหลังบ้านหรือ API อยู่ในนั้น
  - `schema/collections.ts`: กำหนดว่าแก้อะไรได้บ้าง ฟอร์ม การตรวจข้อมูล และการเขียนไฟล์ใช้ไฟล์นี้ร่วมกัน
  - `server/`: API ที่ `/admin-api/` อ่านเขียนไฟล์เนื้อหา ย่อรูปเป็น WebP และรันขั้นตอนเผยแพร่
  - `ui/`: หน้าจอ
- **เนื้อหาที่แก้ได้:** อยู่ใน `src/content/` และรูปทั้งหมดอยู่ใน `src/assets/uploads/`
- **โครงสร้างข้อมูล:** ช่องใน `src/admin/schema/collections.ts` ต้องตรงกับ `src/content.config.ts` ถ้าเพิ่มช่องใหม่ต้องแก้ทั้งสองไฟล์
- **ความปลอดภัย:** ยังไม่มีระบบล็อกอิน API รับคำขอจาก `localhost` เท่านั้น และรับการแก้ไขเฉพาะจากหน้าหลังบ้านเอง อย่ารัน `astro dev --host` ในเครือข่ายที่ไม่ไว้ใจ

## 1. ใช้หลังบ้านในเครื่อง

1. `npm install` (ครั้งแรก) แล้ว `npm run dev`
2. เปิด `http://localhost:4321/admin/`
3. แก้แล้วกด **บันทึก** ระบบเขียนลงไฟล์ในเครื่องทันที ดูผลที่ `http://localhost:4321/`
4. กด **เผยแพร่** เมื่อพร้อม ระบบจะทำ 3 ขั้น:
   - รัน `npm run build` เพื่อตรวจว่าเว็บไม่มีข้อผิดพลาด
   - commit เฉพาะ `src/content` กับ `src/assets/uploads` แล้ว push ขึ้น branch ที่เปิดอยู่ (โค้ดที่แก้ค้างไว้จะไม่ถูก commit)
   - ถ้าเครื่องเชื่อม Vercel ไว้ (`.vercel/project.json`) จะ deploy ลิงก์ทดสอบด้วย

> Astro 7 รัน dev server แยกไปทำงานเบื้องหลัง ถ้า port 4321 ไม่ว่าง จะย้ายไป port ถัดไป ดู port ได้จากข้อความตอนรัน หยุดได้ด้วย `npx astro dev stop` ถ้าแก้ไฟล์ใน `src/admin/server/` ต้องหยุดแล้วรันใหม่

## 2. นำโค้ดขึ้น GitHub

repo คือ `bsmart-th/SEO-bsmart` เครื่องที่จะกดเผยแพร่ต้อง `git push` ได้ (ล็อกอิน GitHub ไว้แล้ว)

## 3. วางเว็บบน Cloudflare Pages

1. เข้า Cloudflare แล้วไปที่ Workers & Pages → Create → Pages → Connect to Git → เลือก repo
2. ตั้งค่า build:
   - Framework preset: Astro
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variable `NODE_VERSION` = `24` (Astro 7 ต้องใช้ Node 22.12 ขึ้นไป)
3. ตั้งให้ build ทดสอบไม่ถูก Google เก็บ: เพิ่ม environment variable `PUBLIC_NOINDEX` = `true` **เฉพาะ Preview** และไม่ต้องใส่ให้ Production
4. ผูกโดเมน: Custom domains → เพิ่ม `b-smartprint.com` และ `www.b-smartprint.com`
   - โดเมน root ต้องให้ Cloudflare เป็นผู้ดูแล DNS ตอนย้าย nameserver ให้ **คัดลอก DNS record เดิมไปให้ครบก่อน โดยเฉพาะ MX และ TXT ของอีเมล** ไม่อย่างนั้นอีเมลของร้านจะหยุดทำงาน
   - สำรองเว็บ WordPress เดิมไว้ก่อนย้าย
5. หน้า `*.pages.dev` ที่ Cloudflare สร้างให้ มี canonical ชี้ไป `b-smartprint.com` อยู่แล้ว จึงไม่นับเป็นเนื้อหาซ้ำ

## 4. ให้พนักงานใช้หลังบ้านผ่านเว็บ (ยังไม่ได้ทำ)

ตอนนี้หลังบ้านใช้ได้เฉพาะเครื่องที่มีโปรเจกต์ ถ้าจะให้เข้าจากเครื่องไหนก็ได้ ต้องเพิ่ม 2 อย่าง:

1. ระบบล็อกอิน
2. เปลี่ยนที่เก็บใน `src/admin/server/store.ts` และ `uploads.ts` จากไฟล์ในเครื่องเป็น GitHub API แล้วรัน API บนเซิร์ฟเวอร์หรือฟังก์ชันของโฮสต์

หน้าจอใน `src/admin/ui/` ใช้ต่อได้โดยไม่ต้องแก้

## 5. ทางเลือก: ใช้ Plesk ต่อแทน Cloudflare Pages

ถ้าไม่อยากย้าย DNS ให้ GitHub Actions build แล้วอัปไฟล์ขึ้น Plesk ทุกครั้งที่มีการแก้ ด้วยไฟล์ `.github/workflows/deploy.yml` แบบนี้ (ใส่ secrets `FTP_HOST`, `FTP_USER`, `FTP_PASSWORD` ใน repo ก่อน)

```yaml
name: Deploy to Plesk
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: npm }
      - run: npm ci && npm run build
      - run: sudo apt-get install -y lftp
      - run: lftp -u "$FTP_USER","$FTP_PASSWORD" "$FTP_HOST" -e "mirror -R --verbose dist/ httpdocs/; quit"
        env:
          FTP_HOST: ${{ secrets.FTP_HOST }}
          FTP_USER: ${{ secrets.FTP_USER }}
          FTP_PASSWORD: ${{ secrets.FTP_PASSWORD }}
```

## 6. เตรียมคลิปร้าน

> คลิปนี้เคยเป็นวิดีโอพื้นหลังของหน้าแรก ตั้งแต่ ธ.ค. 2026 ย้ายมาเล่นข้างหัวข้อของหน้าเกี่ยวกับเรา (หลังบ้าน → หน้าแรก → คลิปร้าน) วิธีตัดและย่อคลิปใช้ได้กับวิดีโอในบทความด้วย ซึ่งมีเพดาน 15 MB เท่ากัน

- **ไฟล์ที่อัปจากหลังบ้าน:** ไปอยู่ที่ `src/assets/uploads/` เหมือนรูป แล้วตอน build จะถูกคัดลอกไปเป็น `/_astro/<ชื่อ>.<hash>.mp4` ซึ่ง cache ได้นาน
- **ไฟล์เกิน 15 MB:** `src/lib/media.ts` จะทำให้ build ล้มเหลว เว็บจริงจะไม่อัปเดตจนกว่าจะเปลี่ยนเป็นไฟล์ที่เล็กลง
- **การเล่น:** คลิปเล่นวนแบบไม่มีเสียงทั้งบนคอมและมือถือ โหลดและเล่นเฉพาะตอนที่อยู่ในจอ มีปุ่มหยุด/เล่นที่มุมขวาล่าง ถ้าผู้ใช้ตั้งเครื่องให้ลดภาพเคลื่อนไหว คลิปจะไม่เล่นเองจนกว่าจะกดปุ่ม ก่อนคลิปเล่นจะเห็นภาพปก (รูปแรกของ "ภาพปกของคลิปร้าน")
- **กรอบ:** คลิป 16:9 ถูกวางในกรอบ 4:3 ขอบซ้ายขวาจึงถูกตัดออกด้านละราว 1/8

ตัดคลิปด้วย `avconvert` ที่มากับ macOS โดยไม่แปลงไฟล์ คุณภาพจะเท่าต้นฉบับ ไฟล์ปัจจุบันตัดด้วยคำสั่งนี้ (วินาทีที่ 103.5 ยาว 18 วินาที จากคลิป 1080p ที่ราว 3 Mbps ได้ 7.3 MB):

```bash
avconvert --source original.mp4 --preset PresetPassthrough --start 103.5 --duration 18 --output hero-loop.mp4
```

ถ้าเครื่องมี ffmpeg จะย่อให้เล็กลงอีกได้ (ตัดเสียง และลดเหลือ 1280 px):

```bash
ffmpeg -ss 103.5 -i original.mp4 -t 18 -an -vf "scale=1280:-2" -c:v libx264 -crf 26 -preset slow -movflags +faststart hero-loop.mp4
```

ไฟล์ต้นฉบับขนาดใหญ่เก็บไว้ที่ `media-originals/` ได้ โฟลเดอร์นี้ตั้งไว้ใน `.gitignore` จึงไม่ขึ้น repo

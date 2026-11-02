# ติดตั้งหลังบ้านและระบบ build อัตโนมัติ

คู่มือนี้สำหรับผู้ดูแลระบบ ส่วนคู่มือสำหรับพนักงานที่ใช้หลังบ้านอยู่ที่ [admin-guide.md](admin-guide.md)

```
พนักงาน → b-smartprint.com/admin (Sveltia CMS) ─┐
ERP (ส่งผลงานเป็นร่าง) ─────────────────────────┼─► GitHub repo ─► Cloudflare Pages build (~1–2 นาที) ─► b-smartprint.com
ผู้ดูแลแก้โค้ด (git push) ─────────────────────────┘
```

- **หลังบ้าน:** [Sveltia CMS](https://sveltiacms.app/en/) เวอร์ชัน 0.246.1 (กำหนดไว้ใน `public/admin/index.html`) อ่านค่าจาก `public/admin/config.yml`
- **เนื้อหาที่แก้ได้:** อยู่ใน `src/content/` และรูปทั้งหมดอยู่ใน `src/assets/uploads/`
- **โครงสร้างข้อมูล:** ช่องข้อมูลใน `config.yml` ต้องตรงกับ `src/content.config.ts` ถ้าเพิ่มช่องใหม่ต้องแก้ทั้งสองไฟล์ ถ้าข้อมูลไม่ตรงกัน build จะไม่ผ่านและเว็บจริงจะไม่เปลี่ยน (เว็บเดิมยังอยู่ ไม่พัง)

## 1. ลองหลังบ้านในเครื่องก่อน (ไม่ต้องมี GitHub)

1. `npm run dev`
2. เปิด `http://localhost:4321/admin/index.html` ด้วย Chrome หรือ Edge (Safari กับ Firefox ใช้โหมดนี้ไม่ได้)
3. กด **Work with Local Repository** แล้วเลือกโฟลเดอร์โปรเจกต์นี้
4. แก้ข้อมูลแล้วกดบันทึก ระบบจะเขียนลงไฟล์ในเครื่องทันที เปิดหน้าเว็บที่ `http://localhost:4321/` เพื่อดูผล

> Astro 7 รัน dev server แยกไปทำงานเบื้องหลัง ถ้า port 4321 ไม่ว่าง จะย้ายไป port ถัดไป ดู port ได้จากข้อความตอนรัน หยุดได้ด้วย `npx astro dev stop`

## 2. นำโค้ดขึ้น GitHub

1. สร้าง repo แบบ **private** บน GitHub
2. แก้ `repo:` ใน `public/admin/config.yml` เป็นชื่อ repo จริง เช่น `bsmart/website`
3. commit แล้ว push ขึ้น branch `main`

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

## 4. ระบบล็อกอินสำหรับพนักงาน

พนักงานล็อกอินด้วยบัญชี GitHub ของตัวเอง ผ่านตัวยืนยันตัวตน [Sveltia CMS Authenticator](https://github.com/sveltia/sveltia-cms-auth) ซึ่งรันบน Cloudflare Workers (ใช้ฟรี)

1. Deploy Authenticator ด้วยปุ่ม "Deploy to Cloudflare Workers" ใน repo ข้างบน จะได้ URL แบบ `https://sveltia-cms-auth.<SUBDOMAIN>.workers.dev`
2. สร้าง GitHub OAuth App ที่ <https://github.com/settings/applications/new>
   - Homepage URL: `https://b-smartprint.com`
   - Authorization callback URL: `<URL ของ Worker>/callback`
   - สร้าง client secret แล้วจด Client ID กับ Client Secret ไว้
3. ใส่ค่าใน Worker (Settings → Variables):
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET` (กด Encrypt ด้วย)
   - `ALLOWED_DOMAINS` = `b-smartprint.com,www.b-smartprint.com`
4. เปิดบรรทัด `base_url:` ใน `public/admin/config.yml` แล้วใส่ URL ของ Worker จากนั้น commit แล้ว push
5. เพิ่มพนักงาน: repo → Settings → Collaborators → เพิ่มบัญชี GitHub ของพนักงาน สิทธิ์ **Write** ถ้าพนักงานลาออก ให้เอาสิทธิ์ออกจากหน้าเดียวกันนี้

หน้า `/admin/` เปิดดูได้ทุกคน แต่คนที่ไม่มีสิทธิ์เขียน repo จะล็อกอินไม่ผ่าน หน้านี้ตั้ง noindex ไว้แล้ว และ robots.txt ก็กันไว้แล้ว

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

ระบบล็อกอินของหลังบ้าน (ข้อ 4) ยังต้องใช้ Cloudflare Workers เหมือนเดิม และให้ใส่ `ALLOWED_DOMAINS` เป็นโดเมนของ Plesk

## 6. เตรียมวิดีโอพื้นหลังหน้าแรก

- **ไฟล์ที่อัปจากหลังบ้าน:** ไปอยู่ที่ `src/assets/uploads/` เหมือนรูป แล้วตอน build จะถูกคัดลอกไปเป็น `/_astro/<ชื่อ>.<hash>.mp4` ซึ่ง cache ได้นาน
- **ไฟล์เกิน 15 MB:** `src/lib/media.ts` จะทำให้ build ล้มเหลว เว็บจริงจะไม่อัปเดตจนกว่าจะเปลี่ยนเป็นไฟล์ที่เล็กลง
- **การเล่น:** วิดีโอเล่นเฉพาะจอกว้างตั้งแต่ 901 px ขึ้นไป และไม่เล่นเมื่อผู้ใช้เปิดโหมดประหยัดเน็ต ส่วนมือถือแสดงรูปแรกของสไลด์แทน

ตัดคลิปด้วย `avconvert` ที่มากับ macOS โดยไม่แปลงไฟล์ คุณภาพจะเท่าต้นฉบับ ไฟล์ปัจจุบันตัดด้วยคำสั่งนี้ (วินาทีที่ 103.5 ยาว 18 วินาที จากคลิป 1080p ที่ราว 3 Mbps ได้ 7.3 MB):

```bash
avconvert --source original.mp4 --preset PresetPassthrough --start 103.5 --duration 18 --output hero-loop.mp4
```

ถ้าเครื่องมี ffmpeg จะย่อให้เล็กลงอีกได้ (ตัดเสียง และลดเหลือ 1280 px):

```bash
ffmpeg -ss 103.5 -i original.mp4 -t 18 -an -vf "scale=1280:-2" -c:v libx264 -crf 26 -preset slow -movflags +faststart hero-loop.mp4
```

ไฟล์ต้นฉบับขนาดใหญ่เก็บไว้ที่ `media-originals/` ได้ โฟลเดอร์นี้ตั้งไว้ใน `.gitignore` จึงไม่ขึ้น repo

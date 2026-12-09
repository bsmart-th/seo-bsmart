# เว็บไซต์ B-Smart Print (b-smartprint.com)

เว็บไซต์ของบี-สมาร์ท ทำด้วย [Astro](https://astro.build) ตอน build จะได้ไฟล์ HTML ล้วน และมีหลังบ้านของร้านเอง (`src/admin/`) ไว้ให้พนักงานจัดการผลงาน เครื่องจักร วิดีโอ และข้อมูลร้านเอง

- คู่มือพนักงาน: [docs/admin-guide.md](docs/admin-guide.md)
- ติดตั้งหลังบ้านและ build อัตโนมัติ: [docs/admin-setup.md](docs/admin-setup.md)
- เชื่อม ERP: [docs/erp-integration.md](docs/erp-integration.md)
- รายการที่ต้องให้ร้านยืนยันก่อนขึ้นเว็บจริง: [docs/content-review.md](docs/content-review.md)

## เริ่มใช้งาน

ต้องมี Node.js 22.12 ขึ้นไป

```bash
npm install        # ติดตั้งครั้งแรก
npm run dev        # เว็บทดสอบ http://localhost:4321 และหลังบ้าน http://localhost:4321/admin/
npm run check      # ตรวจ type และข้อมูล
npm run build      # สร้างไฟล์เว็บจริงลงโฟลเดอร์ dist/
npm run preview    # เปิดดูไฟล์ใน dist/
```

Astro 7 รัน dev server แยกไปทำงานเบื้องหลัง หยุดได้ด้วย `npx astro dev stop`

## โครงสร้างโปรเจกต์

```
src/
├─ admin/                   หลังบ้านของร้าน ใช้ได้ตอนรัน npm run dev (schema, server, ui)
├─ content/                 เนื้อหาทั้งหมด หลังบ้านแก้ไฟล์ในโฟลเดอร์นี้
│  ├─ services/             หน้าบริการ 1 ไฟล์ต่อ 1 บริการ (Markdown) ชื่อไฟล์ = URL
│  ├─ categories/           หมวดบริการ 4 หมวด
│  ├─ work/                 ผลงาน 1 ไฟล์ต่อ 1 งาน (งานที่ draft: true จะยังไม่แสดง)
│  ├─ machines/             เครื่องจักร
│  └─ settings/             site.yml (ข้อมูลร้าน, ขั้นตอนสั่งงาน), home.yml (หน้าแรก)
├─ content.config.ts        schema ของเนื้อหา ต้องตรงกับ src/admin/schema/collections.ts
├─ assets/
│  ├─ uploads/              รูปและวิดีโอทั้งหมดที่เนื้อหาใช้ อ้างถึงด้วย "@assets/uploads/<ไฟล์>"
│  └─ brand/                โลโก้
├─ lib/                     ฟังก์ชันดึงข้อมูล แยกไฟล์ตามเรื่อง
│  ├─ settings.ts           ข้อมูลร้านและหน้าแรก, ช่วยแปลงเบอร์โทร
│  ├─ services.ts           บริการและหมวด
│  ├─ work.ts               ผลงานและรูป (กรองร่างออก)
│  ├─ machines.ts           เครื่องจักร
│  ├─ media.ts              URL ของวิดีโอ และกันไฟล์วิดีโอที่ใหญ่เกิน 15 MB
│  ├─ navigation.ts         เมนูหัวเว็บและท้ายเว็บ
│  ├─ schema.ts             JSON-LD สำหรับ Google
│  └─ constants.ts          ค่าทางเทคนิค (GTM, โดเมนจริง, รายการไอคอน)
├─ components/
│  ├─ layout/               Header, Footer, Ribbon (แถบ "ใหม่" ใต้เมนูหน้าแรก), CallBar (แถบโทร/LINE บนมือถือ), SeoHead
│  ├─ home/                 ส่วนต่างๆ ของหน้าแรก (หัวข้อ, ช่องสั่งฉลาก, ช่องรูปหมวดบริการ, ตัวเลข, โลโก้ลูกค้า)
│  ├─ labels/               สั่งฉลากออนไลน์: ตัวเช็กราคาในหน้าแรก และฟอร์มของหน้า /order/labels/ (ตัวอย่าง ยังไม่ส่งคำสั่งจริง)
│  ├─ about/                ส่วนของหน้าเกี่ยวกับเรา (ประวัติย่อ, เครื่องจักร, วิดีโอ YouTube, การ์ด "ทำไมต้องบี-สมาร์ท")
│  ├─ service/              แกลเลอรี, FAQ, กล่องขอใบเสนอราคา, บริการที่เกี่ยวข้อง
│  ├─ shared/               ส่วนที่ใช้หลายหน้า (การ์ดบริการ, แผงติดต่อปิดท้ายทุกหน้า)
│  ├─ views/                แม่แบบหน้าหมวดบริการและหน้าบริการ
│  └─ ui/                   ชิ้นเล็กที่ใช้ซ้ำ (ปุ่ม ไอคอน breadcrumb หัวข้อ lightbox)
├─ layouts/BaseLayout.astro โครงหน้า: <head>, Header, Footer
├─ pages/                   หน้าเว็บ 1 ไฟล์ = 1 URL
└─ styles/                  fonts.css, tokens.css (สี ขนาด ความโค้งมุม), base.css (ปุ่ม ตัวอักษร การ์ด)
public/
├─ fonts/                   ฟอนต์ที่เก็บไว้บนเว็บเอง (Noto Sans Thai)
└─ favicon, รูปแชร์, .htaccess
docs/                       คู่มือและสเปก
media-originals/            ไฟล์ต้นฉบับขนาดใหญ่ เช่น วิดีโอเต็ม เก็บไว้ในเครื่อง ไม่ขึ้น git
mockup/                     หน้าตัวอย่างดีไซน์ (ไม่ได้ใช้ในเว็บจริง) apple-style/ คือแบบที่เว็บปัจจุบันทำตาม
```

style ของแต่ละ component เขียนอยู่ในไฟล์ `.astro` ของมันเอง และใช้ได้เฉพาะใน component นั้น

## งานของผู้ดูแลเว็บ

### เพิ่มช่องข้อมูลใหม่ในหลังบ้าน
แก้ 2 ที่ให้ตรงกัน คือ schema ใน `src/content.config.ts` และช่องใน `src/admin/schema/collections.ts` จากนั้นรัน `npm run check` กับ `npm run build`

### เพิ่มบริการใหม่
หลังบ้านปิดการเพิ่มและลบบริการไว้ เพราะต้องตั้ง URL ให้ถูก
1. คัดลอกไฟล์ใน `src/content/services/` ตั้งชื่อใหม่เป็นภาษาอังกฤษตัวเล็ก คั่นด้วย `-` ชื่อไฟล์จะเป็น URL `/services/<ชื่อไฟล์>/`
2. แก้ข้อมูลในไฟล์ ช่อง `category` ใช้ชื่อไฟล์ใน `src/content/categories/`
3. เพิ่มผลงานของบริการนั้นจากหลังบ้าน และอัปเดตตารางรหัสบริการใน `docs/erp-integration.md`

### ข้อควรระวังเรื่องเนื้อหา
ห้ามใส่ข้อมูลที่ร้านยังไม่ได้ยืนยัน เช่น ราคา ระยะเวลาผลิต การรับประกัน หรือชื่อลูกค้า

## อัปขึ้นโฮสต์

แนะนำ Cloudflare Pages ซึ่ง build ให้อัตโนมัติทุกครั้งที่มีการแก้ ถ้าจะใช้ Plesk ต่อก็ทำได้ ขั้นตอนทั้งสองแบบอยู่ใน [docs/admin-setup.md](docs/admin-setup.md)

ถ้าจะอัปเองด้วยมือ: สำรอง WordPress เดิมก่อน แล้วรัน `npm run build` จากนั้นอัป **ทุกไฟล์ข้างใน** `dist/` รวมไฟล์ `.htaccess` ไปที่ `httpdocs/`

### build เว็บทดสอบ (staging)

```bash
PUBLIC_NOINDEX=true npm run build
```

ทุกหน้าจะมี noindex, robots.txt จะห้ามบอตทั้งหมด และจะไม่โหลด Google Tag Manager (GTM โหลดเฉพาะบน b-smartprint.com อยู่แล้ว)

## หลังขึ้นเว็บจริง
- ยืนยันเว็บใน Google Search Console แล้วส่ง `https://b-smartprint.com/sitemap-index.xml`
- เช็กใน Search Console ว่ามีหน้า 404 แปลกๆ หรือไม่
- ใส่ลิงก์เว็บใน Google Business Profile ของร้าน
- เช็กว่า tag ใน Google Tag Manager (`GTM-5CZW8GHK`) ยังทำงานกับหน้าใหม่

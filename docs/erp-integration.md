# สเปกการเชื่อม ERP กับเว็บไซต์

เว็บกับ ERP แยกระบบกันขาด เชื่อมกันผ่าน 3 ช่องทาง:

1. **ERP → เว็บ: ลงผลงาน** — ERP ส่งไฟล์ผลงานเข้า GitHub repo ของเว็บโดยตรง ด้วยรูปแบบเดียวกับที่หลังบ้านใช้ (ทำได้แล้วตามสเปกด้านล่าง)
2. **เว็บ → ERP: ฟอร์มขอใบเสนอราคา** — ยังไม่ได้ทำ (ดูหัวข้อ 2)
3. **เว็บ → ERP: สั่งฉลากออนไลน์** — ลูกค้าเข้าสู่ระบบด้วย LINE แล้วคำสั่งเข้า ERP เป็น "คำขอจาก LINE" (โค้ดฝั่งเว็บเสร็จแล้ว ยังไม่เปิดใช้ ดูหัวข้อ 3)

กติกา:
- เว็บไม่เรียก ERP ตอนมีคนเปิดหน้าเว็บ และไม่ใช้ฐานข้อมูลร่วมกัน ถ้า ERP ล่มหรือช้า เว็บต้องไม่กระทบ (หน้าสั่งฉลากเรียก ERP เฉพาะตอนลูกค้ากดยืนยัน ถ้า ERP ล่ม หน้ายังเปิดและคำนวณได้ และบอกลูกค้าให้สั่งทาง LINE แทน)
- ERP ถือ token ที่เขียนได้เฉพาะ repo เว็บเท่านั้น และ token นี้ต้องอยู่ฝั่ง server เสมอ

## 1. ERP → เว็บ: ลงผลงาน

### ขั้นตอน

1. งานใน ERP เสร็จ พนักงานกด "ลงเว็บ" เลือกรูป และยืนยันว่า **ลูกค้าอนุญาตให้ลงผลงาน**
2. ERP ย่อรูป แล้ว commit เข้า repo ใน **commit เดียว** ประกอบด้วย:
   - รูป → `src/assets/uploads/erp-<jobId>-<n>.webp`
   - ไฟล์ผลงาน → `src/content/work/erp-<jobId>.yml` ที่ตั้ง `draft: true` เสมอ
3. Cloudflare Pages build ใหม่อัตโนมัติ ตอนนี้ผลงานยังเป็นร่าง จึงยังไม่แสดงบนเว็บ
4. พนักงานเปิดหลังบ้าน → ผลงาน ตรวจแล้วเอาติ๊ก "ร่าง" ออก ผลงานจึงขึ้นเว็บ

### รูปแบบไฟล์ผลงาน

```yaml
title: "ป้ายกล่องไฟหน้าร้านกาแฟ"      # ห้ามมีชื่อลูกค้า ราคา หรือที่อยู่ไซต์งาน
service: "lightbox-signs"              # รหัสบริการจากตารางด้านล่าง (ไม่ใส่ก็ได้ จะไปอยู่หมวด "งานอื่นๆ")
date: 2026-11-05                       # วันที่งานเสร็จ (YYYY-MM-DD)
draft: true                            # ERP ต้องส่งเป็นร่างเสมอ
images:
  - image: "@assets/uploads/erp-JOB123-1.webp"
    alt: "ป้ายกล่องไฟทรงกลมติดผนังหน้าร้าน"   # ไม่ใส่ก็ได้
  - image: "@assets/uploads/erp-JOB123-2.webp"
```

ข้อมูลต้องผ่าน schema ใน `src/content.config.ts` (คอลเลกชัน `work`) ถ้าไม่ผ่าน build จะล้มเหลว และเว็บจริงจะคงเป็นเวอร์ชันเดิม

### รูป

- ERP ดึงรูปที่พนักงานเลือกจาก bucket ของ ERP **ฝั่ง server** แล้วส่งเป็น `Buffer` เข้า `publishJobAsDraft` ไม่ต้องเปิด bucket เป็น public และไม่ต้องส่งลิงก์ bucket ให้เว็บ เพราะเว็บเก็บสำเนารูปที่ย่อแล้วไว้เอง
- ด้านยาวไม่เกิน 1,600 px, WebP quality ประมาณ 80 และหมุนรูปตาม EXIF ก่อน
- เลือกงานละ 3–6 รูปที่ดีที่สุดพอ รูปที่ย่อแล้วรูปละประมาณ 150–300 KB repo จะโตช้าและ build เร็ว
- ลบ EXIF/GPS ออก (sharp ลบให้อยู่แล้วเมื่อไม่ได้เรียก `.withMetadata()`)
- ตั้งชื่อไฟล์ `erp-<jobId>-<ลำดับ>.webp` ห้ามใช้ชื่อลูกค้าเป็นชื่อไฟล์

### สิทธิ์ GitHub

ใช้ **fine-grained personal access token** หรือ **GitHub App** ตั้งค่า:
- Repository access: เฉพาะ repo เว็บ
- Permissions: **Contents: Read and write** (Metadata: read จะได้มาเองอัตโนมัติ)

เก็บ token ไว้ใน environment variable ของ ERP ฝั่ง server เท่านั้น เช่น `WEBSITE_REPO_TOKEN` และตั้งวันหมดอายุไว้ด้วย

### ตัวอย่างโค้ด (Next.js / Node)

```ts
// npm i @octokit/rest sharp
import { Octokit } from '@octokit/rest';
import sharp from 'sharp';

const octokit = new Octokit({ auth: process.env.WEBSITE_REPO_TOKEN });
const owner = 'bsmart-th';
const repo = 'SEO-bsmart';
const branch = 'main';

interface JobForWebsite {
  jobId: string;              // ใช้ได้เฉพาะ A-Z a-z 0-9 _ -
  service?: string;           // รหัสบริการจากตารางด้านล่าง
  title?: string;             // ไม่มีชื่อลูกค้า
  finishedAt: Date;
  photos: { data: Buffer; alt?: string }[];
}

const q = (s: string) => JSON.stringify(s); // ใส่เครื่องหมายคำพูดให้ค่าใน YAML อย่างปลอดภัย

export async function publishJobAsDraft(job: JobForWebsite) {
  if (!/^[\w-]+$/.test(job.jobId)) throw new Error('invalid jobId');
  const { data: ref } = await octokit.git.getRef({ owner, repo, ref: `heads/${branch}` });
  const { data: head } = await octokit.git.getCommit({ owner, repo, commit_sha: ref.object.sha });

  const tree: { path: string; mode: '100644'; type: 'blob'; sha: string }[] = [];
  const images: string[] = [];

  for (const [i, photo] of job.photos.entries()) {
    const webp = await sharp(photo.data)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    const name = `erp-${job.jobId}-${i + 1}.webp`;
    const { data: blob } = await octokit.git.createBlob({ owner, repo, content: webp.toString('base64'), encoding: 'base64' });
    tree.push({ path: `src/assets/uploads/${name}`, mode: '100644', type: 'blob', sha: blob.sha });
    images.push(`  - image: ${q(`@assets/uploads/${name}`)}` + (photo.alt ? `\n    alt: ${q(photo.alt)}` : ''));
  }

  const yaml = [
    ...(job.title ? [`title: ${q(job.title)}`] : []),
    ...(job.service ? [`service: ${q(job.service)}`] : []),
    `date: ${job.finishedAt.toISOString().slice(0, 10)}`,
    'draft: true',
    'images:',
    ...images,
  ].join('\n') + '\n';
  const { data: entry } = await octokit.git.createBlob({ owner, repo, content: yaml, encoding: 'utf-8' });
  tree.push({ path: `src/content/work/erp-${job.jobId}.yml`, mode: '100644', type: 'blob', sha: entry.sha });

  const { data: newTree } = await octokit.git.createTree({ owner, repo, base_tree: head.tree.sha, tree });
  const { data: commit } = await octokit.git.createCommit({
    owner, repo,
    message: `ผลงานจาก ERP งาน ${job.jobId} (ร่าง)`,
    tree: newTree.sha,
    parents: [ref.object.sha],
  });
  // ถ้าระหว่างนี้มีคน commit ก่อน คำสั่งนี้จะ error (ไม่ใช่ fast-forward) ให้ลองใหม่ทั้งฟังก์ชัน
  await octokit.git.updateRef({ owner, repo, ref: `heads/${branch}`, sha: commit.sha });
}
```

### รหัสบริการ (`service`)

ใช้จับคู่ประเภทงานใน ERP กับหน้าบริการบนเว็บ ถ้าเพิ่มบริการใหม่บนเว็บ ตารางนี้ต้องอัปเดตตาม (ชื่อไฟล์ใน `src/content/services/`)

| รหัส | บริการ | หมวด |
|---|---|---|
| `rubber-stamps` | ตรายาง ตรายางหมึกในตัว | สื่อสิ่งพิมพ์ |
| `business-cards` | นามบัตร | สื่อสิ่งพิมพ์ |
| `id-cards` | บัตรสมาชิก บัตรพนักงาน | สื่อสิ่งพิมพ์ |
| `posters-flyers` | โปสเตอร์ ใบปลิว แผ่นพับ | สื่อสิ่งพิมพ์ |
| `labels-stickers` | ฉลากสินค้า สติกเกอร์ | สื่อสิ่งพิมพ์ |
| `bills-coupons` | บิล คูปอง | สื่อสิ่งพิมพ์ |
| `pin-badges` | เข็มกลัด | สื่อสิ่งพิมพ์ |
| `books-magazines` | หนังสือ วารสาร | สื่อสิ่งพิมพ์ |
| `billboards` | ป้ายบิลบอร์ด | ป้ายโฆษณา |
| `cutout-signs` | ป้ายคัทเอาท์ | ป้ายโฆษณา |
| `guerrilla-signs` | ป้ายกองโจร | ป้ายโฆษณา |
| `vehicle-stickers` | สติกเกอร์ติดรถ | ป้ายโฆษณา |
| `window-stickers` | สติกเกอร์ติดกระจก | ป้ายโฆษณา |
| `standees` | ป้ายสแตนดี้ | ป้ายโฆษณา |
| `roll-up-banners` | ป้าย Roll Up และ X-Stand | ป้ายโฆษณา |
| `exhibition-booths` | ชุดนิทรรศการ | ป้ายโฆษณา |
| `neon-signs` | ป้ายไฟนีออน ไฟปิงปอง | ป้ายไฟและป้ายหน้าร้าน |
| `lightbox-signs` | ป้ายกล่องไฟ ตู้ไฟ | ป้ายไฟและป้ายหน้าร้าน |
| `building-signs` | ป้ายหน้าอาคาร | ป้ายไฟและป้ายหน้าร้าน |
| `letter-signs` | ป้ายตัวอักษร | ป้ายไฟและป้ายหน้าร้าน |
| `laser-cut-signs` | ป้ายฉลุ | ป้ายไฟและป้ายหน้าร้าน |
| `etched-signs` | ป้ายกัดกรด | ป้ายไฟและป้ายหน้าร้าน |
| `company-signs` | ป้ายชื่อบริษัท ป้ายสำนักงาน | ป้ายไฟและป้ายหน้าร้าน |
| `shop-nameplates` | ป้ายร้านค้า ป้ายเนมเพลท | ป้ายไฟและป้ายหน้าร้าน |
| `house-number-signs` | ป้ายบ้านเลขที่ ป้ายมงคล | ป้ายไฟและป้ายหน้าร้าน |
| `installation` | บริการติดตั้งป้าย | บริการติดตั้งและอื่นๆ |
| `design` | บริการออกแบบ | บริการติดตั้งและอื่นๆ |
| `shop-decoration` | ตกแต่งร้าน | บริการติดตั้งและอื่นๆ |
| `billboard-rental` | ป้ายเช่า | บริการติดตั้งและอื่นๆ |
| `advertising-trucks` | รถแห่ประชาสัมพันธ์ | บริการติดตั้งและอื่นๆ |

## 2. เว็บ → ERP: ฟอร์มขอใบเสนอราคา (ยังไม่ได้ทำ)

แนวทางที่วางไว้:

1. ERP เปิด endpoint สำหรับรับข้อมูลเข้าอย่างเดียว เช่น `POST /api/public/quote-requests` ตรวจ secret key ใน header และจำกัดจำนวนครั้งที่ส่งได้ แล้วสร้าง lead ที่มี `source = website`
2. บนเว็บเพิ่มฟอร์ม (ชื่อ, เบอร์, บริการ, รายละเอียด) ป้องกันสแปมด้วย Cloudflare Turnstile
3. ฟอร์มส่งไปที่ Cloudflare Pages Function (`functions/api/quote.ts`) ซึ่งตรวจ Turnstile แล้วส่งต่อไปที่ ERP พร้อม secret key ทำให้ key ไม่อยู่ในหน้าเว็บ
4. ไฟล์แนบให้ส่งทาง LINE เหมือนเดิมไปก่อน

ก่อนทำส่วนนี้ ต้องรู้รูปแบบ API ของ ERP และต้องเลือกที่วางเว็บให้เรียบร้อย

## 3. เว็บ → ERP: สั่งฉลากออนไลน์ (เข้าสู่ระบบด้วย LINE)

หน้า `/order/labels/` ส่งคำสั่งเข้า ERP เป็น "คำขอจาก LINE" (เลข `LR-…`) ทางเดียวกับหน้า `/line/order` ของ ERP เอง ลูกค้ากรอกบนเว็บได้เลย ระบบขอให้เข้าสู่ระบบ LINE เฉพาะตอนกด "ยืนยันสั่งทำฉลาก"

ถ้ายังไม่ตั้งค่า 2 ตัวในข้อ "เปิดใช้" หน้านี้เป็นหน้าทดลอง ไม่ส่งอะไรออกไปเลย (สถานะตอนนี้) หน้าทดลองตรวจฟอร์มด้วยกติกาเดียวกับตอนส่งจริง

### กติกาก่อนส่ง

กดยืนยันได้ก็ต่อเมื่อครบทุกข้อ ถ้าขาดข้อไหน หน้าเว็บจะพาไปที่ช่องนั้นและบอกไว้ข้างช่อง:

- **ข้อ 2–3:** ขนาดและจำนวนครบ และคิดราคาได้
- **ข้อ 5:** ต้องแนบไฟล์งานอย่างน้อย 1 ไฟล์ หรือติ๊ก "ยังไม่มีแบบ อยากให้ทีมงานช่วยออกแบบ"
  - ถ้าติ๊ก ต้องพิมพ์บอกว่าอยากได้ฉลากแบบไหน (ไม่เกิน 700 ตัวอักษร) ช่องแนบไฟล์ช่องเดิมจะเปลี่ยนเป็นช่องแนบรูปตัวอย่าง (ไม่บังคับ)
  - ไฟล์ที่แนบกับรูปจากข้อ 2 นับรวมกันไม่เกิน 5 ไฟล์ ไฟล์ละ 10 MB รวม 25 MB (ขีดจำกัดของ ERP)
- **ข้อ 6:** ชื่อผู้ติดต่อ เบอร์โทร 9–10 หลัก ที่อยู่จัดส่ง และติ๊กยินยอม

### ลำดับตอนกดยืนยัน

1. ตรวจฟอร์มในเบราว์เซอร์ก่อนตาม "กติกาก่อนส่ง" ด้านบน ยังไม่ครบจะไม่พาไป LINE
2. ถาม ERP ว่าเปิดรับคำสั่งอยู่ไหม (`GET config`)
3. ยังไม่ได้เข้าสู่ระบบ LINE: เก็บฟอร์มกับไฟล์ไว้ในเบราว์เซอร์ของลูกค้า พาไปหน้าเข้าสู่ระบบของ LINE พอกลับมา ฟอร์มกลับมาครบและส่งต่อเอง
4. บันทึกชื่อและเบอร์ของบัญชี LINE นั้น (`PUT me`) ERP คัดลอกข้อมูลนี้ลงคำขอ
5. หาวัสดุใน ERP จาก**ชื่อ** (`GET label-options`) แล้วส่งคำขอพร้อมไฟล์ (`POST requests`)
6. แสดงเลขคำขอให้ลูกค้า

ลูกค้าที่เข้าสู่ระบบ LINE ค้างอยู่ จะเห็นบรรทัด "เข้าสู่ระบบ LINE แล้ว ในชื่อ …" เหนือปุ่มยืนยัน พร้อมลิงก์ออกจากระบบ และข้อความหลังส่งจะบอกชื่อบัญชี LINE ที่ใช้ส่ง ชื่อจะแสดงได้เมื่อ LIFF app เปิด scope `profile` ถ้าไม่เปิดจะขึ้นแค่ว่าเข้าสู่ระบบแล้ว เบราว์เซอร์ที่ไม่เคยเข้าสู่ระบบจะยังไม่โหลดสคริปต์ของ LINE จนกว่าจะกดยืนยัน

ERP คิดการวางบนแผ่นใหม่เองทุกครั้ง และไม่รับราคาจากเว็บ สิ่งที่คำขอของ ERP ไม่มีช่องให้ใส่ เว็บเขียนไว้ในช่องรายละเอียดของคำขอ: การตัด, สั่งเป็นดวงหรือเป็นแผ่น, ราคาที่หน้าเว็บแสดง, คำขอให้ช่วยออกแบบพร้อมข้อความที่ลูกค้าพิมพ์ และที่อยู่จัดส่ง

ไฟล์ของลูกค้าที่ขอให้ออกแบบ ส่งไปเป็นไฟล์แนบของคำขอตามปกติ และรายละเอียดของคำขอจะบอกว่าไฟล์ที่แนบเป็นรูปตัวอย่างหรือข้อมูลประกอบ ไม่ใช่ไฟล์งานพร้อมพิมพ์

### เปิดใช้

ทำครบทุกข้อ เว็บจึงรับคำสั่งจริง:

1. **ERP**: ฟีเจอร์คำขอจาก LINE (`line-request`) ต้องขึ้น production ก่อน และตั้ง `LINE_LOGIN_CHANNEL_ID` กับ `LINE_LIFF_ID` ที่ backend
2. **ERP**: ให้ frontend ของ ERP ยอมรับการเรียกจากเว็บ ตั้ง `LINE_PORTAL_ALLOWED_ORIGINS=https://b-smartprint.com` (ต้องมีโค้ดส่วนนี้ก่อน ตอนเขียนเอกสารนี้ยังเป็นงานที่ยังไม่ได้ merge บน branch `feat/line-portal-website-origin` ของ ERP)
3. **LINE Developers Console**: ใน LINE Login channel **ตัวเดียวกับที่ ERP ใช้** เพิ่ม LIFF app อีก 1 ตัว ตั้ง Endpoint URL เป็น `https://b-smartprint.com/order/labels/` และเปิด scope `openid` กับ `profile` ต้องเป็น channel เดียวกัน ไม่อย่างนั้น ERP จะไม่ยอมรับการเข้าสู่ระบบ
4. **เว็บ**: ตั้ง environment variable ตอน build 2 ตัว (ดู `.env.example`)
   - `PUBLIC_LINE_LIFF_ID` = LIFF ID ของ LIFF app ในข้อ 3
   - `PUBLIC_LINE_ORDER_API` = `https://<ที่อยู่ ERP>/api/line`
5. **วัสดุ**: ชื่อวัสดุใน `src/lib/labels/catalog.ts` ต้องสะกดตรงกับชื่อตัวเลือกของสินค้าฉลากใน ERP วัสดุที่ชื่อไม่ตรง ลูกค้าจะได้ข้อความว่ายังสั่งทางหน้าเว็บไม่ได้

ค่าทั้งสองตัวในข้อ 4 ไม่ใช่ความลับ (อยู่ในหน้าเว็บ) ERP ตรวจการเข้าสู่ระบบกับ LINE เองทุกครั้ง

### ที่ยังต้องตัดสินใจ

- ราคาและขนาดแผ่นในหน้านี้ยังเป็นตัวเลขตัวอย่างที่คัดลอกจาก ERP ในเครื่อง ตอนเปิดใช้ หน้าจะบอกลูกค้าว่าเป็น "ราคาโดยประมาณ" ร้านต้องยืนยันตัวเลข หรือเลือกไม่แสดงราคา
- หน้านี้ยังตั้ง noindex ไว้ เอาออกเมื่อร้านยืนยันราคาแล้ว

### โค้ดอยู่ที่ไหน

- `src/lib/labels/order/`: `config.ts` (ค่าตั้ง), `line.ts` (LINE), `erp.ts` (เรียก ERP), `draft.ts` (เก็บฟอร์มช่วงไปหน้า LINE), `account.ts` (บรรทัดบอกว่าเข้าสู่ระบบ LINE อยู่), `check.ts` (กติกาก่อนส่ง), `point.ts` (บอกลูกค้าว่าขาดช่องไหน), `payload.ts` (แปลงคำสั่ง), `send.ts` (ลำดับทั้งหมด), `trial.ts` (ปุ่มยืนยันของหน้าทดลอง)
- `src/components/labels/LabelFiles.astro` กับ `src/lib/labels/files.ts`: ข้อ 5 ไฟล์งาน หรือคำขอให้ออกแบบพร้อมรูปตัวอย่าง
- `src/components/labels/LabelSend.astro`: ปุ่มยืนยันและข้อความหลังกด

// Everything the admin can edit. Fields here must match src/content.config.ts.
import { MATERIALS, SHAPES } from '../../lib/labels/catalog';
import type { CollectionDef, Data, Field, SingletonDef, TextField } from './types';

const SLUG_PATTERN: [string, string] = ['^[a-z0-9]+(-[a-z0-9]+)*$', 'ใช้ได้เฉพาะ a-z ตัวเล็ก 0-9 และขีด (-) เช่น choose-storefront-sign'];
export const SLUG_RE = new RegExp(SLUG_PATTERN[0]);
export const SLUG_MESSAGE = SLUG_PATTERN[1];

const NO_PROMISES = 'ห้ามใส่ราคา ระยะเวลาผลิต หรือการรับประกัน ถ้าร้านยังไม่ได้ยืนยัน';

const seoTitle = (hint = 'ไม่เกินประมาณ 60 ตัวอักษร'): TextField => ({
  type: 'string', name: 'title', label: 'Title (ชื่อที่แสดงในผลค้นหา Google)', hint, maxLength: 70,
});
const seoDescription = (label = 'Description (คำอธิบายใต้ชื่อในผลค้นหา)'): TextField => ({
  type: 'text', name: 'description', label, hint: 'ประมาณ 90–160 ตัวอักษร (ขั้นต่ำ 60 ไม่เกิน 180)', minLength: 60, maxLength: 180,
});
const faq: Field = {
  type: 'list', name: 'faq', label: 'คำถามที่พบบ่อย', optional: true,
  fields: [
    { type: 'string', name: 'q', label: 'คำถาม' },
    { type: 'text', name: 'a', label: 'คำตอบ' },
  ],
};
const focusPoint = (name: string, label: string): TextField => ({
  type: 'string', name, label, optional: true, default: '50% 50%',
  hint: 'รูปถูกตัดให้พอดีกรอบ ถ้าส่วนสำคัญหลุด ให้แก้ค่า แนวนอน แนวตั้ง เช่น 50% 20% เห็นด้านบนมากขึ้น 50% 80% เห็นด้านล่างมากขึ้น',
});

const byDateDesc = (a: Data, b: Data) => String(b.date ?? '').localeCompare(String(a.date ?? ''));
const byOrder = (a: Data, b: Data) => (a.order ?? 0) - (b.order ?? 0);
const thaiDate = (value: unknown) => {
  const date = new Date(String(value ?? ''));
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
};

const work: CollectionDef = {
  name: 'work', label: 'ผลงาน', singular: 'ผลงาน', dir: 'src/content/work', format: 'yaml',
  description: 'รูปผลงานแต่ละงาน แสดงในหน้าผลงานและหน้าบริการที่เลือก งานที่ติ๊ก "ร่าง" จะยังไม่แสดงบนเว็บ',
  create: 'timestamp', canDelete: true,
  preview: () => '/work/',
  title: (d, lookup) => d.title || (d.service ? lookup('services', d.service) : 'ผลงาน'),
  sub: (d, lookup) => [thaiDate(d.date), d.service ? lookup('services', d.service) : 'ไม่ได้เลือกบริการ', `${d.images?.length ?? 0} รูป`].join(' · '),
  thumb: (d) => d.images?.[0]?.image,
  badges: (d) => (d.draft ? ['ร่าง'] : []),
  sort: byDateDesc,
  fields: [
    { type: 'string', name: 'title', label: 'ชื่องาน', optional: true, hint: 'บอกว่าเป็นงานอะไร เช่น ป้ายกล่องไฟหน้าร้านกาแฟ ไม่ต้องใส่ชื่อลูกค้า' },
    { type: 'relation', name: 'service', label: 'บริการ', collection: 'services', optional: true, hint: 'รูปจะไปแสดงในหน้าบริการนี้และในหน้าผลงาน' },
    { type: 'date', name: 'date', label: 'วันที่ทำงานเสร็จ', default: 'today', hint: 'งานใหม่จะขึ้นก่อน' },
    { type: 'boolean', name: 'draft', label: 'ร่าง (ยังไม่แสดงบนเว็บ)', default: false },
    {
      type: 'list', name: 'images', label: 'รูป', min: 1, bulkImage: 'image',
      fields: [
        { type: 'image', name: 'image', label: 'รูป' },
        { type: 'string', name: 'alt', label: 'คำอธิบายรูป', optional: true, hint: 'บอกว่าในรูปคืออะไร ช่วยเรื่อง SEO' },
      ],
    },
  ],
};

const blog: CollectionDef = {
  name: 'blog', label: 'บทความ', singular: 'บทความ', dir: 'src/content/blog', format: 'markdown',
  description: 'บทความผลงานลูกค้าและบทความความรู้ ติ๊ก "ร่าง" ไว้ถ้ายังไม่พร้อมแสดงบนเว็บ',
  create: 'typed', canDelete: true,
  slugHint: 'ส่วนท้ายของลิงก์ /blog/... พิมพ์เป็นภาษาอังกฤษ ตั้งแล้วเปลี่ยนไม่ได้ เพราะลิงก์ที่แชร์ไปแล้วจะเสีย',
  preview: (id) => `/blog/${id}/`,
  title: (d) => d.title,
  sub: (d) => thaiDate(d.date),
  thumb: (d) => d.cover,
  badges: (d) => [
    d.type === 'case' ? 'ผลงานลูกค้า' : 'ความรู้',
    ...(d.draft ? ['ร่าง'] : []),
    ...(d.type === 'case' && !d.clientConsent ? ['รอลูกค้าอนุญาต'] : []),
  ],
  sort: byDateDesc,
  fields: [
    {
      type: 'select', name: 'type', label: 'ประเภท', default: 'guide',
      hint: 'ผลงานลูกค้า = เล่างานที่ทำให้ลูกค้า (ใส่ชื่อร้านได้เมื่อลูกค้าอนุญาต) · ความรู้ = แนะนำการเลือกป้าย วัสดุ การเตรียมไฟล์ ฯลฯ',
      options: [{ label: 'ความรู้', value: 'guide' }, { label: 'ผลงานลูกค้า', value: 'case' }],
    },
    { type: 'boolean', name: 'clientConsent', label: 'ลูกค้าอนุญาตให้ลงชื่อร้าน รูป และวิดีโอแล้ว', default: false, hint: 'บทความประเภทผลงานลูกค้าจะขึ้นเว็บเมื่อติ๊กช่องนี้เท่านั้น' },
    { type: 'string', name: 'title', label: 'หัวข้อ', maxLength: 70, hint: 'ไม่เกินประมาณ 55 ตัวอักษร ใส่คำที่ลูกค้าค้นหา เช่น "ป้ายหน้าร้าน" และ "พิษณุโลก" ถ้าเข้ากับเรื่อง' },
    seoDescription('คำอธิบายสั้น (ใต้หัวข้อ บนการ์ด และในผลค้นหา Google)'),
    { type: 'date', name: 'date', label: 'วันที่เผยแพร่', default: 'today', hint: 'บทความใหม่จะขึ้นก่อน' },
    { type: 'date', name: 'updated', label: 'วันที่แก้ไขล่าสุด', optional: true, hint: 'ใส่เมื่อแก้เนื้อหาสำคัญของบทความเก่า' },
    { type: 'image', name: 'cover', label: 'รูปปก', hint: 'รูปแนวนอนจะสวยที่สุด ใช้บนการ์ด หัวบทความ และตอนแชร์ลง Facebook / LINE' },
    { type: 'string', name: 'coverAlt', label: 'คำอธิบายรูปปก', optional: true, hint: 'บอกว่าในรูปคืออะไร ช่วยเรื่อง SEO' },
    focusPoint('coverPosition', 'จุดโฟกัสรูปปก'),
    { type: 'relation', name: 'services', label: 'บริการที่เกี่ยวข้อง', collection: 'services', multiple: true, max: 3, optional: true, hint: 'ไม่เกิน 3 บริการ บทความจะไปแสดงในหน้าบริการนั้น' },
    { type: 'boolean', name: 'draft', label: 'ร่าง (ยังไม่แสดงบนเว็บ)', default: false },
    { type: 'markdown', name: 'body', label: 'เนื้อหา', hint: `ใช้หัวข้อย่อยแบ่งเนื้อหา ใส่รูปและวิดีโอได้จากแถบเครื่องมือ · ${NO_PROMISES}` },
  ],
};

const services: CollectionDef = {
  name: 'services', label: 'บริการ', singular: 'บริการ', dir: 'src/content/services', format: 'markdown',
  description: 'แก้เนื้อหาหน้าบริการ การเพิ่มหรือลบบริการให้ผู้ดูแลเว็บทำ เพราะต้องตั้งลิงก์ใหม่',
  create: false, canDelete: false,
  preview: (id) => `/services/${id}/`,
  title: (d) => d.name,
  sub: (d, lookup) => lookup('categories', d.category),
  sort: (a, b) => String(a.category).localeCompare(String(b.category)) || byOrder(a, b),
  fields: [
    { type: 'string', name: 'name', label: 'ชื่อบริการ' },
    { type: 'relation', name: 'category', label: 'หมวด', collection: 'categories' },
    { type: 'number', name: 'order', label: 'ลำดับในหมวด' },
    { type: 'string', name: 'h1', label: 'หัวข้อหลักของหน้า (H1)' },
    seoTitle(),
    seoDescription(),
    { type: 'text', name: 'summary', label: 'สรุปสั้น (ใต้หัวข้อและบนการ์ดบริการ)' },
    { type: 'list', name: 'highlights', label: 'เหมาะกับงานแบบไหน', min: 3, max: 6, item: { type: 'string', name: 'item', label: 'ข้อ' } },
    faq,
    { type: 'markdown', name: 'body', label: 'เนื้อหา', hint: NO_PROMISES },
  ],
};

const categories: CollectionDef = {
  name: 'categories', label: 'หมวดบริการ', singular: 'หมวดบริการ', dir: 'src/content/categories', format: 'yaml',
  create: false, canDelete: false, orderField: 'order',
  preview: (id) => `/services/${id}/`,
  title: (d) => d.name,
  sub: (d) => d.tagline,
  thumb: (d) => d.cover,
  sort: byOrder,
  fields: [
    { type: 'string', name: 'name', label: 'ชื่อหมวด' },
    { type: 'number', name: 'order', label: 'ลำดับ' },
    { type: 'string', name: 'h1', label: 'หัวข้อหลักของหน้า (H1)' },
    seoTitle(),
    { type: 'string', name: 'tagline', label: 'คำโปรย' },
    { type: 'text', name: 'description', label: 'Description (คำอธิบายใต้ชื่อในผลค้นหา)', minLength: 60 },
    { type: 'image', name: 'cover', label: 'รูปปก' },
  ],
};

const machines: CollectionDef = {
  name: 'machines', label: 'เครื่องจักร', singular: 'เครื่องจักร', dir: 'src/content/machines', format: 'yaml',
  description: 'เครื่องจักรที่แสดงในหน้าเกี่ยวกับเรา ลากรูปเพื่อจัดลำดับ',
  create: 'typed', canDelete: true, orderField: 'order',
  slugHint: 'ชื่อไฟล์ของเครื่องนี้ พิมพ์เป็นภาษาอังกฤษ เช่น uv-printer',
  preview: () => '/about/#machines',
  title: (d) => [d.name, d.model].filter(Boolean).join(' · '),
  sub: (d) => d.detail,
  thumb: (d) => d.image,
  sort: byOrder,
  fields: [
    { type: 'string', name: 'name', label: 'ชื่อเครื่อง (ภาษาอังกฤษ)', hint: 'เช่น UV Printing' },
    { type: 'string', name: 'model', label: 'ยี่ห้อหรือรุ่น', optional: true },
    { type: 'string', name: 'detail', label: 'ใช้ทำอะไร' },
    { type: 'image', name: 'image', label: 'รูป' },
    { type: 'number', name: 'order', label: 'ลำดับ' },
  ],
};

const home: SingletonDef = {
  name: 'home', label: 'หน้าแรก', file: 'src/content/settings/home.yml', format: 'yaml', preview: '/',
  description: 'รูปและข้อมูลของหน้าแรก เรียงตามลำดับบนหน้า ตามด้วยรูปร้าน และส่วนของหน้าเกี่ยวกับเรา (คลิปร้าน การ์ด "ทำไมต้องบี-สมาร์ท" ลิงก์ YouTube)',
  fields: [
    // The home page, in the order of the page
    {
      type: 'list', name: 'labelShots', label: 'รูปในช่องสั่งฉลาก (เลื่อนดูได้)', optional: true, bulkImage: 'image',
      hint: 'ใช้รูปสินค้าที่ตัดพื้นหลังออกแล้ว (ไฟล์ PNG หรือ WebP พื้นใส) รูปจะวางบนพื้นสีส้มอ่อนของช่อง รูปแรกคือรูปที่ลูกค้าเห็นตอนเปิดหน้า (ตอนนี้เป็นรูปรวมฉลากทุกแบบ) ถ้าไม่ใส่รูป ช่องนี้จะแสดงแต่ข้อความกับตัวเช็กราคา',
      fields: [
        { type: 'image', name: 'image', label: 'รูป' },
        { type: 'string', name: 'alt', label: 'คำอธิบายรูป', optional: true, hint: 'ไม่แสดงบนหน้าเว็บ ใช้บอก Google และโปรแกรมอ่านหน้าจอว่ารูปคืออะไร' },
        { type: 'string', name: 'name', label: 'ชื่อในแถวรูปแบบฉลาก', optional: true, hint: 'เช่น วงกลม ใส คราฟท์ ถ้าเว้นว่าง รูปนี้จะไม่ขึ้นในแถวรูปแบบฉลากใต้ช่องสั่งฉลาก' },
        {
          type: 'select', name: 'material', label: 'รูปนี้เป็นวัสดุ', optional: true, default: '',
          hint: 'เมื่อลูกค้าเลือกวัสดุนี้ในตัวเช็กราคา รูปนี้จะเลื่อนขึ้นมาให้ดู พร้อมชื่อวัสดุและคำอธิบายสั้นๆ ใต้รูป ตอนยังไม่ได้เลือกวัสดุ หรือวัสดุที่ยังไม่มีรูป จะแสดงรูปแรกที่ไม่ได้ระบุวัสดุ (รูปรวม)',
          options: [{ label: '— ไม่ระบุ —', value: '' }, ...MATERIALS.map((m) => ({ label: m.name, value: m.id }))],
        },
        {
          type: 'select', name: 'shape', label: 'รูปนี้เป็นรูปทรง', optional: true, default: '',
          hint: 'ใช้เมื่อวัสดุเดียวกันมีหลายรูป: ลูกค้าเลือกรูปทรงไหน รูปของรูปทรงนั้นจะขึ้นมา และใช้เลือกรูปทรงไว้ให้เมื่อกดจากแถวรูปแบบฉลาก',
          options: [{ label: '— ไม่ระบุ —', value: '' }, ...SHAPES.map((s) => ({ label: s.name, value: s.id }))],
        },
      ],
    },
    {
      type: 'list', name: 'featuredWork', label: 'ผลงานเด่น (รูปบนการ์ดบริการในหน้าแรก และรูปชุดแรกของหน้าผลงาน)',
      hint: 'ในหน้าแรก การ์ดของแต่ละบริการใช้รูปแรกที่เลือกไว้ที่นี่ บริการที่ไม่ได้เลือกไว้จะใช้รูปผลงานล่าสุดของบริการนั้น รูปในรายการนี้ยังขึ้นเป็นชุดแรกในหน้าผลงานด้วย เลือกรูปที่ไม่มีตัวหนังสือหรือโลโก้ฝังอยู่ในรูป และไม่มีขอบขาว',
      fields: [
        { type: 'relation', name: 'service', label: 'บริการ', collection: 'services' },
        { type: 'image', name: 'image', label: 'รูป' },
      ],
    },
    {
      type: 'list', name: 'stats', label: 'ตัวเลขเด่น (หน้าแรก และหน้าเกี่ยวกับเรา)',
      fields: [
        { type: 'string', name: 'value', label: 'ตัวเลข' },
        { type: 'string', name: 'suffix', label: 'ต่อท้าย เช่น +', optional: true },
        { type: 'string', name: 'label', label: 'คำอธิบาย' },
      ],
    },
    {
      type: 'list', name: 'clients', label: 'โลโก้ลูกค้า (หน้าแรก)', optional: true, bulkImage: 'logo',
      hint: 'ใส่เฉพาะลูกค้าที่อนุญาตให้แสดงโลโก้แล้ว ไฟล์ PNG พื้นใสดีที่สุด โลโก้จะแสดงเป็นสีเทา ถ้ายังไม่มีโลโก้ ส่วนนี้จะไม่แสดง',
      fields: [
        { type: 'string', name: 'name', label: 'ชื่อลูกค้า', hint: 'ไม่แสดงบนหน้าเว็บ ใช้เป็นคำอธิบายรูปให้ Google และโปรแกรมอ่านหน้าจอ' },
        { type: 'image', name: 'logo', label: 'โลโก้' },
      ],
    },
    // On every page
    { type: 'image', name: 'aboutImage', label: 'รูปร้าน', hint: 'แสดงในส่วนติดต่อท้ายทุกหน้า ในหน้าติดต่อเรา และในหน้าเกี่ยวกับเราเมื่อไม่มีคลิปร้าน' },
    // The about page
    { type: 'video', name: 'heroVideo', label: 'คลิปร้าน (เล่นข้างหัวข้อในหน้าเกี่ยวกับเรา)', optional: true, hint: 'ไฟล์ MP4 ตัดให้เหลือ 10–20 วินาที ไม่เกิน 15 MB (แนะนำไม่เกิน 8 MB) เล่นวนแบบไม่มีเสียง ขอบซ้ายขวาของคลิปจะถูกตัดออกเล็กน้อย ถ้าไม่ใส่คลิป หน้านั้นจะแสดงรูปร้านแทน' },
    {
      type: 'list', name: 'heroSlides', label: 'ภาพปกของคลิปร้าน', min: 1, bulkImage: 'image',
      hint: 'ใช้เฉพาะรูปแรก แสดงตอนคลิปกำลังโหลด ควรเป็นภาพแรกของคลิป',
      fields: [{ type: 'image', name: 'image', label: 'รูป' }, focusPoint('position', 'จุดโฟกัสของรูป')],
    },
    {
      type: 'list', name: 'whyTiles', label: 'ทำไมต้องบี-สมาร์ท (การ์ด 6 ช่อง ในหน้าเกี่ยวกับเรา)',
      fields: [
        {
          type: 'select', name: 'icon', label: 'ไอคอน',
          options: [
            { label: 'ชั้นซ้อน (ครบวงจร)', value: 'layers' }, { label: 'เครื่องพิมพ์', value: 'printer' },
            { label: 'เหรียญรางวัล', value: 'award' }, { label: 'ประแจ (ติดตั้ง)', value: 'wrench' },
            { label: 'แชต (ปรึกษา)', value: 'chat' }, { label: 'ตรารับรอง (คุณภาพ)', value: 'badge' },
            { label: 'เครื่องหมายถูก', value: 'check' }, { label: 'โทรศัพท์', value: 'phone' }, { label: 'หมุดแผนที่', value: 'pin' },
          ],
        },
        { type: 'string', name: 'line1', label: 'ข้อความบรรทัดแรก' },
        { type: 'string', name: 'line2', label: 'ข้อความบรรทัดสอง', optional: true },
        { type: 'image', name: 'image', label: 'รูปพื้นหลัง' },
      ],
    },
    { type: 'string', name: 'aboutVideo', label: 'ลิงก์ YouTube (แสดงในหน้าเกี่ยวกับเรา)', optional: true, hint: 'ถ้าไม่ใส่ ส่วนวิดีโอจะไม่แสดง' },
    // No longer shown anywhere
    { type: 'image', name: 'ctaImage', label: 'รูปพื้นหลังส่วนท้ายหน้า (ไม่ได้ใช้แล้ว)', hint: 'หน้าตาเว็บแบบใหม่ไม่ได้แสดงรูปนี้ แก้แล้วจะไม่เห็นผลบนหน้าเว็บ' },
  ],
};

const site: SingletonDef = {
  name: 'site', label: 'ข้อมูลร้าน', file: 'src/content/settings/site.yml', format: 'yaml', preview: '/contact/',
  description: 'เบอร์โทร LINE ที่อยู่ และขั้นตอนสั่งงาน แก้ที่นี่แล้วเปลี่ยนทุกหน้าของเว็บ',
  fields: [
    { type: 'string', name: 'name', label: 'ชื่อร้าน (อังกฤษ)' },
    { type: 'string', name: 'nameTh', label: 'ชื่อร้าน (ไทย)' },
    { type: 'string', name: 'tagline', label: 'สโลแกน' },
    { type: 'string', name: 'taglineEn', label: 'สโลแกนภาษาอังกฤษ' },
    { type: 'text', name: 'description', label: 'คำอธิบายร้าน' },
    { type: 'string', name: 'mobile', label: 'เบอร์มือถือ', hint: 'เช่น 080-419-4562' },
    { type: 'string', name: 'phone', label: 'เบอร์โทรศัพท์' },
    { type: 'string', name: 'line', label: 'ลิงก์ LINE OA', pattern: ['^https?://\\S+$', 'ต้องเป็นลิงก์ที่ขึ้นต้นด้วย https://'] },
    { type: 'image', name: 'lineQr', label: 'รูป QR ของ LINE', optional: true, hint: 'แสดงในการ์ด LINE ของหน้าติดต่อเรา (บนคอมและแท็บเล็ต) ใช้รูป QR จาก LINE Official Account ได้ ถ้าเปลี่ยนลิงก์ LINE ต้องเปลี่ยนรูปนี้ด้วย ถ้าไม่ใส่ จะไม่แสดง QR' },
    { type: 'string', name: 'facebook', label: 'ลิงก์ Facebook', pattern: ['^https?://\\S+$', 'ต้องเป็นลิงก์ที่ขึ้นต้นด้วย https://'] },
    { type: 'string', name: 'mapUrl', label: 'ลิงก์ Google Maps', pattern: ['^https?://\\S+$', 'ต้องเป็นลิงก์ที่ขึ้นต้นด้วย https://'] },
    {
      type: 'object', name: 'address', label: 'ที่อยู่',
      fields: [
        { type: 'string', name: 'street', label: 'เลขที่และถนน' },
        { type: 'string', name: 'subdistrict', label: 'ตำบล' },
        { type: 'string', name: 'district', label: 'อำเภอ' },
        { type: 'string', name: 'province', label: 'จังหวัด' },
        { type: 'string', name: 'postalCode', label: 'รหัสไปรษณีย์' },
      ],
    },
    { type: 'text', name: 'hours', label: 'เวลาทำการ', optional: true, hint: 'เช่น จันทร์–เสาร์ 08:30–17:30 น. แสดงในหน้าติดต่อเรา ถ้าเว้นว่างจะไม่แสดง' },
    { type: 'string', name: 'closedDays', label: 'วันหยุด', optional: true, hint: 'เช่น วันอาทิตย์และวันหยุดนักขัตฤกษ์ ถ้าเว้นว่างจะไม่แสดง' },
    { type: 'string', name: 'deliveryNote', label: 'ข้อความเรื่องจัดส่งและติดตั้ง', optional: true, hint: 'บรรทัดเล็กใต้ที่อยู่ในหน้าติดต่อเรา' },
    {
      type: 'list', name: 'process', label: 'ขั้นตอนสั่งงาน', min: 1, hint: 'แสดงท้ายทุกหน้า และในหน้าขั้นตอนสั่งงาน',
      fields: [
        { type: 'string', name: 'title', label: 'ขั้นตอน' },
        { type: 'string', name: 'text', label: 'รายละเอียดสั้น (ท้ายทุกหน้า)' },
        { type: 'text', name: 'detail', label: 'รายละเอียดเต็ม (หน้าขั้นตอนสั่งงาน)', optional: true, hint: 'ถ้าว่างจะใช้รายละเอียดสั้นแทน' },
      ],
    },
  ],
};

const orderPage: SingletonDef = {
  name: 'how-to-order', label: 'หน้าขั้นตอนสั่งงาน', file: 'src/content/settings/how-to-order.md', format: 'markdown', preview: '/how-to-order/',
  description: 'ขั้นตอน 5 ข้อแก้ได้ที่ ข้อมูลร้าน → ขั้นตอนสั่งงาน',
  fields: [
    seoTitle(),
    seoDescription(),
    { type: 'string', name: 'h1', label: 'หัวข้อใหญ่' },
    { type: 'text', name: 'summary', label: 'ข้อความใต้หัวข้อ' },
    {
      type: 'list', name: 'prepare', label: 'สิ่งที่ควรเตรียม (การ์ดแยกตามประเภทงาน)', optional: true,
      fields: [
        { type: 'string', name: 'title', label: 'ประเภทงาน' },
        { type: 'relation', name: 'category', label: 'ลิงก์ไปหมวดบริการ', collection: 'categories', optional: true },
        { type: 'list', name: 'items', label: 'สิ่งที่ควรเตรียม', min: 1, item: { type: 'string', name: 'item', label: 'ข้อ' } },
      ],
    },
    faq,
    { type: 'markdown', name: 'body', label: 'เนื้อหาเพิ่มเติม (การเตรียมไฟล์ การรับงาน ฯลฯ)', hint: 'ห้ามใส่ราคา ระยะเวลาผลิต มัดจำ หรือเงื่อนไขที่ร้านยังไม่ได้ยืนยัน' },
  ],
};

const pageText = (name: string, label: string, extra: Field[]): Field => ({
  type: 'object', name, label, fields: [seoTitle(), seoDescription(), ...extra],
});
const h1: Field = { type: 'string', name: 'h1', label: 'หัวข้อใหญ่ของหน้า' };
const eyebrow: Field = { type: 'string', name: 'eyebrow', label: 'ข้อความเล็กเหนือหัวข้อ' };
const summary: Field = { type: 'text', name: 'summary', label: 'ข้อความใต้หัวข้อ' };

const pages: SingletonDef = {
  name: 'pages', label: 'ข้อความและ SEO ของแต่ละหน้า', file: 'src/content/settings/pages.yml', format: 'yaml',
  description: 'Title และ Description คือข้อความที่ขึ้นในผลค้นหา Google ใส่ {mobile} หรือ {phone} เพื่อแทรกเบอร์โทรจากข้อมูลร้านได้',
  fields: [
    pageText('home', 'หน้าแรก', [h1, eyebrow, summary]),
    pageText('about', 'หน้าเกี่ยวกับเรา', [h1]),
    pageText('services', 'หน้ารวมบริการ', [h1, summary]),
    pageText('work', 'หน้าผลงาน', [h1, eyebrow, summary]),
    pageText('blog', 'หน้าบทความ', [h1, eyebrow, summary]),
    pageText('contact', 'หน้าติดต่อเรา', [h1, eyebrow, summary]),
  ],
};

export const COLLECTIONS: CollectionDef[] = [work, blog, services, categories, machines];
export const SINGLETONS: SingletonDef[] = [home, site, orderPage, pages];

export const getCollection = (name: string) => COLLECTIONS.find((c) => c.name === name);
export const getSingleton = (name: string) => SINGLETONS.find((s) => s.name === name);

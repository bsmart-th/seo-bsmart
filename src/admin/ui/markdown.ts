// Editor for Markdown text: a plain text box with buttons for the things editors need
// (headings, bold, links, lists, photos and videos). Videos are written the way
// src/lib/markdown/remark-video.ts expects.
import { askDialog, h, toast } from './dom';
import { chooseFiles, pickImage, upload, uploadImages } from './media';

const YOUTUBE_RE = /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\/\S+$/;
/** Brackets would end a Markdown link early */
const clean = (text: string) => text.replace(/\[/g, '(').replace(/\]/g, ')').trim();

export function markdownEditor(value: string, onChange: (value: string) => void): HTMLElement {
  const area = h('textarea', { class: 'md-area', rows: 22, spellcheck: false });
  area.value = value;
  area.addEventListener('input', () => onChange(area.value));

  const replaceSelection = (text: string, selectFrom?: number, selectTo?: number) => {
    const start = area.selectionStart;
    area.setRangeText(text, start, area.selectionEnd, 'end');
    if (selectFrom !== undefined) area.setSelectionRange(start + selectFrom, start + (selectTo ?? selectFrom));
    area.focus();
    onChange(area.value);
  };
  /** Wraps the selection, e.g. **bold** */
  const wrap = (before: string, after: string, placeholder: string) => {
    const selected = area.value.slice(area.selectionStart, area.selectionEnd) || placeholder;
    replaceSelection(before + selected + after, before.length, before.length + selected.length);
  };
  /** Puts a marker in front of every selected line, e.g. "## " or "- " */
  const prefixLines = (prefix: (index: number) => string) => {
    const start = area.value.lastIndexOf('\n', area.selectionStart - 1) + 1;
    const end = area.selectionEnd;
    const lines = area.value.slice(start, end).split('\n').map((line, i) => prefix(i) + line.replace(/^(#{1,6}|-|\d+\.)\s+/, ''));
    area.setSelectionRange(start, end);
    replaceSelection(lines.join('\n'));
  };
  /** Inserts something that must stand on a line of its own */
  const insertBlock = (text: string) => {
    const before = area.value.slice(0, area.selectionStart);
    const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    replaceSelection(`${lead}${text}\n\n`);
  };

  const addLink = async () => {
    const selected = area.value.slice(area.selectionStart, area.selectionEnd);
    const answer = await askDialog('ใส่ลิงก์', [
      { name: 'url', label: 'ลิงก์', placeholder: '/services/lightbox-signs/ หรือ https://…', required: true, hint: 'ลิงก์ไปหน้าในเว็บเราให้ขึ้นต้นด้วย / เช่น /services/neon-signs/' },
      ...(selected ? [] : [{ name: 'text', label: 'ข้อความที่แสดง', required: true }]),
    ]);
    if (answer) replaceSelection(`[${clean(selected || answer.text)}](${answer.url})`);
  };
  const addImages = async (values: string[]) => {
    for (const value of values) {
      const answer = await askDialog('คำอธิบายรูป', [{ name: 'alt', label: 'ในรูปคืออะไร', hint: 'ช่วยเรื่อง SEO และคนที่ใช้โปรแกรมอ่านหน้าจอ' }]);
      insertBlock(`![${clean(answer?.alt ?? '')}](${value})`);
    }
  };
  const addYoutube = async () => {
    const answer = await askDialog('ใส่วิดีโอ YouTube', [
      { name: 'url', label: 'ลิงก์ YouTube', placeholder: 'https://youtu.be/…', required: true, hint: 'กดปุ่ม "แชร์" ใต้วิดีโอใน YouTube แล้วคัดลอกลิงก์มาวาง' },
      { name: 'caption', label: 'คำอธิบายใต้วิดีโอ (ไม่ใส่ก็ได้)' },
    ]);
    if (!answer) return;
    if (!YOUTUBE_RE.test(answer.url)) return toast('ต้องเป็นลิงก์ YouTube ที่ขึ้นต้นด้วย https://', 'error');
    insertBlock(answer.caption ? `[${clean(answer.caption)}](${answer.url})` : answer.url);
  };
  const addVideo = async () => {
    const [file] = await chooseFiles('video/mp4,video/webm');
    if (!file) return;
    toast('กำลังอัปโหลดวิดีโอ…');
    const value = await upload(file, 'video');
    if (!value) return;
    const answer = await askDialog('คำอธิบายใต้วิดีโอ', [{ name: 'caption', label: 'คำอธิบาย (ไม่ใส่ก็ได้)' }]);
    insertBlock(`![${clean(answer?.caption ?? '')}](${value})`);
  };

  const button = (label: string, title: string, onclick: () => void) => h('button', { type: 'button', class: 'md-btn', title, onclick }, label);
  const toolbar = h('div', { class: 'md-toolbar' },
    button('หัวข้อ', 'หัวข้อย่อย (H2)', () => prefixLines(() => '## ')),
    button('หัวข้อเล็ก', 'หัวข้อย่อยระดับรอง (H3)', () => prefixLines(() => '### ')),
    button('ตัวหนา', 'ตัวหนา', () => wrap('**', '**', 'ข้อความ')),
    button('ลิงก์', 'ใส่ลิงก์', () => void addLink()),
    button('• รายการ', 'รายการแบบจุด', () => prefixLines(() => '- ')),
    button('1. รายการ', 'รายการแบบเลข', () => prefixLines((i) => `${i + 1}. `)),
    h('span', { class: 'md-gap' }),
    button('+ รูป', 'อัปโหลดรูปใส่ในเนื้อหา', () => void uploadImages(true).then(addImages)),
    button('+ รูปที่มีอยู่', 'เลือกจากรูปที่มีอยู่', () => void pickImage().then((v) => { if (v) void addImages([v]); })),
    button('+ YouTube', 'ใส่วิดีโอจาก YouTube', () => void addYoutube()),
    button('+ วิดีโอ MP4', 'อัปโหลดคลิปสั้น ไม่เกิน 15 MB', () => void addVideo()),
  );
  return h('div', { class: 'md' }, toolbar, area);
}

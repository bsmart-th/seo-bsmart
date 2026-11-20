// The "เผยแพร่" box in the sidebar: shows how much is waiting, starts a run and follows its progress.
import type { Step } from '../server/publish';
import { api, ApiError } from './api';
import { h, openDialog, toast } from './dom';

const STATUS_LABEL: Record<Step['status'], string> = { waiting: 'รอ', running: 'กำลังทำ…', done: 'เสร็จ', skipped: 'ข้าม', failed: 'ไม่สำเร็จ' };

export function publishBox(): { el: HTMLElement; refresh: () => void } {
  const summary = h('p', { class: 'publish-summary' }, 'กำลังตรวจ…');
  const button = h('button', { type: 'button', class: 'btn primary block' }, 'เผยแพร่');

  const refresh = async () => {
    try {
      const { pending, running } = await api.publishState();
      const waiting = pending.changed + pending.unpushed;
      summary.textContent = running ? 'กำลังเผยแพร่…' : waiting > 0 ? `มีการแก้ไขที่ยังไม่เผยแพร่ ${pending.changed} ไฟล์` : 'เผยแพร่ครบแล้ว';
      summary.classList.toggle('pending', waiting > 0);
    } catch {
      summary.textContent = 'ตรวจสถานะไม่ได้';
    }
  };

  const follow = () => {
    const list = h('ol', { class: 'steps' });
    const note = h('p', { class: 'muted' }, 'ใช้เวลาประมาณ 1–3 นาที ปิดหน้าต่างนี้ได้ งานจะทำต่อจนเสร็จ');
    let timer = 0;
    const draw = async () => {
      const state = await api.publishState().catch(() => null);
      if (!state) return;
      list.replaceChildren(...state.steps.map((step) => h('li', { class: step.status },
        h('b', {}, step.label), h('span', { class: 'step-status' }, STATUS_LABEL[step.status]),
        (step.status === 'failed' || step.status === 'skipped') && step.log && h('pre', {}, step.log.trim().split('\n').slice(-14).join('\n')))));
      if (!state.running) {
        window.clearInterval(timer);
        const failed = state.steps.some((s) => s.status === 'failed');
        note.textContent = failed ? 'เผยแพร่ไม่สำเร็จ ดูข้อความด้านบน แก้แล้วกดเผยแพร่ใหม่ได้' : 'เผยแพร่เรียบร้อย';
        note.className = failed ? 'notice error' : 'notice ok';
        void refresh();
      }
    };
    openDialog('เผยแพร่', h('div', {}, list, note), { onClose: () => window.clearInterval(timer) });
    timer = window.setInterval(() => void draw(), 1500);
    void draw();
  };

  button.addEventListener('click', async () => {
    try {
      const state = await api.publishState();
      if (!state.running) await api.publish();
      follow();
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'เริ่มเผยแพร่ไม่สำเร็จ', 'error');
    }
  });

  void refresh();
  return { el: h('div', { class: 'publish' }, summary, button, h('small', {}, 'ส่งการแก้ไขขึ้น GitHub และอัปเดตลิงก์ทดสอบ')), refresh: () => void refresh() };
}

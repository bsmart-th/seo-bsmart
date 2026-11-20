// The list page of a collection: search, one row per entry, and the "add" button.
import { getCollection } from '../schema/collections';
import type { Lookup } from '../schema/types';
import { api, ApiError, thumbUrl } from './api';
import { h } from './dom';
import { orderGrid } from './orderGrid';

export async function listView(name: string, lookup: Lookup, onSaved: () => void): Promise<HTMLElement> {
  const def = getCollection(name);
  if (!def) return h('p', { class: 'muted' }, 'ไม่พบหน้านี้');

  let entries;
  try {
    entries = (await api.list(name)).sort((a, b) => def.sort(a.data, b.data));
  } catch (error) {
    return h('p', { class: 'notice error' }, error instanceof ApiError ? error.message : 'โหลดข้อมูลไม่สำเร็จ');
  }

  const head = h('header', { class: 'page-head' },
    h('div', {}, h('h1', {}, def.label, h('span', { class: 'count' }, String(entries.length))), def.description && h('p', { class: 'muted' }, def.description)),
    def.create && h('a', { class: 'btn primary', href: `#/c/${name}/new` }, `+ เพิ่ม${def.singular}`));

  if (def.orderField) {
    return h('div', {}, head,
      entries.length > 1 && h('p', { class: 'order-tip' }, 'คลิกค้างที่รูปแล้วลากไปวางตำแหน่งที่ต้องการเพื่อจัดลำดับ ระบบบันทึกให้เองเมื่อปล่อย คลิกที่รูปเพื่อแก้ไข'),
      entries.length ? orderGrid(def, entries, lookup, onSaved) : h('p', { class: 'muted' }, `ยังไม่มี${def.singular}`));
  }

  const rows = entries.map((entry) => {
    const title = def.title(entry.data, lookup) || entry.id;
    const sub = def.sub?.(entry.data, lookup) ?? '';
    const thumb = def.thumb?.(entry.data);
    const el = h('a', { class: 'entry', href: `#/c/${name}/${entry.id}` },
      def.thumb && (thumb ? h('img', { src: thumbUrl(thumb), alt: '', loading: 'lazy' }) : h('span', { class: 'no-thumb' })),
      h('span', { class: 'entry-text' },
        h('b', {}, title, (def.badges?.(entry.data) ?? []).map((badge) => h('span', { class: `badge${badge === 'ร่าง' || badge.startsWith('รอ') ? ' warn' : ''}` }, badge))),
        sub && h('small', {}, sub)),
      h('span', { class: 'entry-go', 'aria-hidden': 'true' }, '›'),
    );
    return { el, text: `${title} ${sub} ${entry.id}`.toLowerCase() };
  });

  const empty = h('p', { class: 'muted', hidden: rows.length > 0 }, rows.length ? 'ไม่พบรายการที่ค้นหา' : `ยังไม่มี${def.singular}`);
  const search = h('input', { type: 'search', class: 'search', placeholder: `ค้นหา${def.label}` });
  search.addEventListener('input', () => {
    const term = search.value.trim().toLowerCase();
    let shown = 0;
    for (const row of rows) {
      row.el.hidden = !row.text.includes(term);
      if (!row.el.hidden) shown++;
    }
    empty.hidden = shown > 0;
  });

  return h('div', {},
    head,
    rows.length > 6 && search,
    h('div', { class: 'entries' }, rows.map((row) => row.el)),
    empty,
  );
}

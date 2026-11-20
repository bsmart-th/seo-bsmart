// Cards that are dragged into order (machines, service categories). Dropping a card saves the new order.
import type { CollectionDef, Entry, Lookup } from '../schema/types';
import { api, ApiError, thumbUrl } from './api';
import { h, toast } from './dom';

export function orderGrid(def: CollectionDef, entries: Entry[], lookup: Lookup, onSaved: () => void): HTMLElement {
  const grid = h('div', { class: 'order-grid' });
  let dragged: HTMLElement | null = null;
  let saved = entries.map((e) => e.id);

  const ids = () => [...grid.children].map((card) => (card as HTMLElement).dataset.id ?? '');
  const renumber = () => grid.querySelectorAll('.order-number').forEach((el, i) => { el.textContent = String(i + 1); });

  const save = async () => {
    const order = ids();
    if (order.join() === saved.join()) return;
    try {
      await api.reorder(def.name, order);
      saved = order;
      toast('บันทึกลำดับแล้ว');
      onSaved();
    } catch (error) {
      // Put the cards back the way they are stored
      for (const id of saved) grid.append(grid.querySelector(`[data-id="${id}"]`) as HTMLElement);
      renumber();
      toast(error instanceof ApiError ? error.message : 'บันทึกลำดับไม่สำเร็จ', 'error');
    }
  };

  for (const entry of entries) {
    const thumb = def.thumb?.(entry.data);
    const card = h('a', { class: 'order-card', href: `#/c/${def.name}/${entry.id}`, draggable: true, dataset: { id: entry.id }, title: 'คลิกค้างแล้วลากเพื่อจัดลำดับ · คลิกเพื่อแก้ไข' },
      h('span', { class: 'order-number' }),
      thumb ? h('img', { src: thumbUrl(thumb), alt: '', draggable: false }) : h('span', { class: 'order-noimg' }, 'ไม่มีรูป'),
      h('b', {}, def.title(entry.data, lookup) || entry.id),
      def.sub && h('small', {}, def.sub(entry.data, lookup)),
    );
    card.addEventListener('dragstart', (event) => {
      dragged = card;
      card.classList.add('dragging');
      event.dataTransfer?.setData('text/plain', entry.id);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
      dragged = null;
      renumber();
      void save();
    });
    // While dragging over another card, make room: move the dragged card to that card's place
    card.addEventListener('dragover', (event) => {
      if (!dragged || dragged === card) return;
      event.preventDefault();
      const cards = [...grid.children];
      if (cards.indexOf(dragged) < cards.indexOf(card)) card.after(dragged);
      else card.before(dragged);
      renumber();
    });
    card.addEventListener('drop', (event) => event.preventDefault());
    grid.append(card);
  }
  renumber();
  return grid;
}

// The admin shell: sidebar, routes (#/c/<collection>, #/c/<collection>/<id>, #/s/<settings file>) and shared state.
import { COLLECTIONS, getCollection, SINGLETONS } from '../schema/collections';
import { api } from './api';
import { confirmDialog, h } from './dom';
import type { Option } from './fields';
import { formView } from './form';
import { listView } from './list';
import { publishBox } from './publish';
// the shop's logo, the same file as in the site's header
import logoUrl from '../../assets/brand/logo.webp?url';

const main = h('main', { class: 'main' });
const publish = publishBox();
let dirty = false;
/** The route being shown; used to undo a navigation the editor cancels */
let current = '';

// Entries of other collections, for relation fields and for names in lists
const optionCache = new Map<string, Promise<Option[]>>();
const labels = new Map<string, Map<string, string>>();
function options(collection: string): Promise<Option[]> {
  let cached = optionCache.get(collection);
  if (!cached) {
    const def = getCollection(collection);
    cached = api.list(collection).then((entries) => {
      const list = entries
        .sort((a, b) => def?.sort(a.data, b.data) ?? 0)
        .map((e) => ({ id: e.id, label: def?.title(e.data, () => '') || e.id }));
      labels.set(collection, new Map(list.map((o) => [o.id, o.label])));
      return list;
    });
    optionCache.set(collection, cached);
  }
  return cached;
}
const lookup = (collection: string, id: string) => labels.get(collection)?.get(id) ?? id;

const nav = h('nav', { class: 'nav' },
  h('p', { class: 'nav-title' }, 'เนื้อหา'),
  COLLECTIONS.map((c) => h('a', { href: `#/c/${c.name}` }, c.label)),
  h('p', { class: 'nav-title' }, 'ตั้งค่าเว็บ'),
  SINGLETONS.map((s) => h('a', { href: `#/s/${s.name}` }, s.label)),
);

async function render(): Promise<void> {
  const hash = location.hash || '#/c/work';
  if (dirty && hash !== current) {
    if (!(await confirmDialog('ยังไม่ได้บันทึกการแก้ไข ออกจากหน้านี้เลยไหม', 'ออกโดยไม่บันทึก'))) {
      history.replaceState(null, '', current);
      return;
    }
    dirty = false;
  }
  current = hash;
  const [, kind, name, id] = hash.split('/');
  nav.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#/${kind}/${name}`));
  main.replaceChildren(h('p', { class: 'muted' }, 'กำลังโหลด…'));

  // Names of services and categories are needed by lists and relation fields
  await Promise.all([options('services'), options('categories')]);
  const host = {
    options,
    setDirty: (value: boolean) => { dirty = value; },
    saved: (collection?: string) => {
      if (collection) optionCache.delete(collection);
      publish.refresh();
    },
    go: (to: string) => { location.hash = to; },
  };
  const view = kind === 's' ? await formView('s', name, undefined, host)
    : id ? await formView('c', name, id === 'new' ? undefined : id, host)
    : await listView(name, lookup, () => host.saved(name));
  if (current !== hash) return; // the editor moved on while this was loading
  main.replaceChildren(view);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => void render());
window.addEventListener('beforeunload', (event) => {
  if (dirty) event.preventDefault();
});

document.getElementById('admin')?.replaceChildren(
  h('aside', { class: 'side' },
    h('a', { class: 'brand', href: '#/c/work' }, h('img', { src: logoUrl, alt: 'B-smart' }), h('span', {}, 'หลังบ้านเว็บไซต์')),
    nav,
    publish.el,
    h('a', { class: 'site-link', href: '/', target: '_blank', rel: 'noopener' }, 'เปิดหน้าเว็บ ↗'),
  ),
  main,
);
void render();

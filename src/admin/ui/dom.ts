// Small helpers for building the admin's pages without a UI framework.

type Child = Node | string | false | null | undefined;
type Props = Record<string, unknown>;

/** h('button', { class: 'btn', onclick: save }, 'บันทึก') */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value as EventListener);
    else if (key === 'class') el.className = String(value);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key in el && key !== 'list') (el as unknown as Props)[key] = value;
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  el.append(...children.flat().filter((c): c is Node | string => c !== false && c !== null && c !== undefined));
  return el;
}

/** Brief message at the bottom of the screen */
export function toast(message: string, kind: 'ok' | 'error' = 'ok'): void {
  const el = h('div', { class: `toast ${kind}`, role: 'status' }, message);
  document.body.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 6000 : 2600);
}

/** Opens a dialog; the returned function closes it */
export function openDialog(title: string, body: Node, options: { wide?: boolean; onClose?: () => void } = {}): () => void {
  const dialog = h('dialog', { class: options.wide ? 'dialog wide' : 'dialog' });
  const close = () => dialog.close();
  dialog.append(
    h('header', {}, h('h2', {}, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'ปิด', onclick: close }, '✕')),
    h('div', { class: 'dialog-body' }, body),
  );
  dialog.addEventListener('close', () => {
    dialog.remove();
    options.onClose?.();
  });
  document.body.append(dialog);
  dialog.showModal();
  return close;
}

export function confirmDialog(message: string, confirmLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const close = openDialog('ยืนยัน', h('div', {},
      h('p', {}, message),
      h('div', { class: 'dialog-actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'ยกเลิก'),
        h('button', { class: 'btn danger', type: 'button', onclick: () => { answer = true; close(); } }, confirmLabel),
      ),
    ), { onClose: () => resolve(answer) });
  });
}

/** Asks for a few short values, e.g. a link and its caption. Resolves to null when cancelled. */
export function askDialog(title: string, questions: { name: string; label: string; hint?: string; placeholder?: string; required?: boolean }[], submitLabel = 'ใส่'): Promise<Record<string, string> | null> {
  return new Promise((resolve) => {
    let answer: Record<string, string> | null = null;
    const form = h('form', { class: 'ask' },
      questions.map((q) => h('label', {}, q.label,
        h('input', { name: q.name, type: 'text', placeholder: q.placeholder, required: q.required }),
        q.hint && h('small', {}, q.hint))),
      h('div', { class: 'dialog-actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'ยกเลิก'),
        h('button', { class: 'btn primary', type: 'submit' }, submitLabel)),
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      answer = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));
      close();
    });
    const close = openDialog(title, form, { onClose: () => resolve(answer) });
  });
}

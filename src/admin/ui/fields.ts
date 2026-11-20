// Turns field definitions (schema/collections.ts) into form controls that edit a plain data object in place.
import type { Data, Field, ListField, RelationField, TextField } from '../schema/types';
import { fileUrl, thumbUrl } from './api';
import { h } from './dom';
import { markdownEditor } from './markdown';
import { chooseFiles, pickImage, upload, uploadImages } from './media';

export interface Option {
  id: string;
  label: string;
}
export interface FormCtx {
  /** Called whenever a value changes */
  changed: () => void;
  /** Entries of another collection, for relation fields */
  options: (collection: string) => Promise<Option[]>;
}

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** Starting values for a new entry or a new list row */
export function defaults(fields: Field[]): Data {
  const data: Data = {};
  for (const field of fields) {
    if (field.type === 'object') data[field.name] = defaults(field.fields);
    else if (field.type === 'list') data[field.name] = [];
    else if (field.type === 'date') {
      if (field.default === 'today') data[field.name] = today();
    } else if ('default' in field && field.default !== undefined) data[field.name] = field.default;
  }
  return data;
}

function textControl(field: TextField, value: string, set: (v: string) => void): HTMLElement {
  const input = field.type === 'text' ? h('textarea', { rows: 3 }) : h('input', { type: 'text' });
  input.value = value ?? '';
  if (!field.maxLength) {
    input.addEventListener('input', () => set(input.value));
    return input;
  }
  const counter = h('span', { class: 'counter' });
  const count = () => {
    const length = [...input.value].length;
    counter.textContent = `${length} / ${field.maxLength}`;
    counter.classList.toggle('over', length > (field.maxLength ?? Infinity) || length < (field.minLength ?? 0));
  };
  input.addEventListener('input', () => {
    set(input.value);
    count();
  });
  count();
  return h('div', { class: 'counted' }, input, counter);
}

function imageControl(value: string | undefined, set: (v: string | undefined) => void): HTMLElement {
  const box = h('div', { class: 'image-control' });
  const change = (next: string | undefined) => {
    value = next;
    set(next);
    draw();
  };
  const uploadOne = async (file?: File) => {
    const uploaded = file ? await upload(file, 'image') : (await uploadImages())[0];
    if (uploaded) change(uploaded);
  };
  const button = (label: string, onclick: () => void) => h('button', { type: 'button', class: 'btn small', onclick }, label);
  const draw = () => {
    box.replaceChildren(
      value ? h('img', { src: thumbUrl(value), alt: '', title: value.replace('@assets/uploads/', '') }) : h('div', { class: 'image-empty' }, 'ยังไม่มีรูป'),
      h('div', { class: 'image-actions' },
        button(value ? 'เปลี่ยนรูป' : 'อัปโหลดรูป', () => void uploadOne()),
        button('เลือกจากรูปที่มี', () => void pickImage().then((v) => v && change(v))),
        value && button('เอารูปออก', () => change(undefined)),
      ),
    );
  };
  // Photos can also be dropped onto the box
  box.addEventListener('dragover', (event) => event.preventDefault());
  box.addEventListener('drop', (event) => {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (file) void uploadOne(file);
  });
  draw();
  return box;
}

function videoControl(value: string | undefined, set: (v: string | undefined) => void): HTMLElement {
  const box = h('div', { class: 'video-control' });
  const change = (next: string | undefined) => {
    value = next;
    set(next);
    draw();
  };
  const choose = async () => {
    const [file] = await chooseFiles('video/mp4,video/webm');
    const uploaded = file && (await upload(file, 'video'));
    if (uploaded) change(uploaded);
  };
  const draw = () => {
    const local = value?.startsWith('@assets/');
    box.replaceChildren(
      value ? (local ? h('video', { src: fileUrl(value), controls: true, muted: true, preload: 'metadata' }) : h('code', {}, value)) : h('div', { class: 'image-empty' }, 'ยังไม่มีวิดีโอ'),
      h('div', { class: 'image-actions' },
        h('button', { type: 'button', class: 'btn small', onclick: () => void choose() }, value ? 'เปลี่ยนวิดีโอ' : 'อัปโหลดวิดีโอ'),
        value && h('button', { type: 'button', class: 'btn small', onclick: () => change(undefined) }, 'เอาวิดีโอออก'),
      ),
    );
  };
  draw();
  return box;
}

function relationControl(field: RelationField, value: unknown, set: (v: unknown) => void, ctx: FormCtx): HTMLElement {
  if (!field.multiple) {
    const select = h('select', {}, h('option', { value: '' }, field.optional ? '— ไม่เลือก —' : '— เลือก —'));
    select.addEventListener('change', () => set(select.value || undefined));
    void ctx.options(field.collection).then((options) => {
      select.append(...options.map((o) => h('option', { value: o.id }, o.label)));
      select.value = typeof value === 'string' ? value : '';
    });
    return select;
  }

  const chosen: string[] = Array.isArray(value) ? [...value] : [];
  const box = h('div', { class: 'chips' });
  void ctx.options(field.collection).then((options) => {
    const label = (id: string) => options.find((o) => o.id === id)?.label ?? id;
    const draw = () => {
      const full = field.max !== undefined && chosen.length >= field.max;
      const add = h('select', { disabled: full },
        h('option', { value: '' }, full ? `เลือกครบ ${field.max} รายการแล้ว` : '+ เพิ่ม…'),
        options.filter((o) => !chosen.includes(o.id)).map((o) => h('option', { value: o.id }, o.label)));
      add.addEventListener('change', () => {
        if (!add.value) return;
        chosen.push(add.value);
        set([...chosen]);
        draw();
      });
      box.replaceChildren(
        ...chosen.map((id) => h('span', { class: 'chip' }, label(id),
          h('button', { type: 'button', 'aria-label': `เอา ${label(id)} ออก`, onclick: () => { chosen.splice(chosen.indexOf(id), 1); set([...chosen]); draw(); } }, '✕'))),
        add,
      );
    };
    draw();
  });
  return box;
}

function listControl(field: ListField, rows: unknown[], ctx: FormCtx, path: string): HTMLElement {
  const box = h('div', { class: 'list' });
  const move = (from: number, to: number) => {
    rows.splice(to, 0, ...rows.splice(from, 1));
    ctx.changed();
    draw();
  };
  const rowTools = (i: number) => h('div', { class: 'row-tools' },
    h('button', { type: 'button', class: 'icon-btn', title: 'เลื่อนขึ้น', disabled: i === 0, onclick: () => move(i, i - 1) }, '↑'),
    h('button', { type: 'button', class: 'icon-btn', title: 'เลื่อนลง', disabled: i === rows.length - 1, onclick: () => move(i, i + 1) }, '↓'),
    h('button', { type: 'button', class: 'icon-btn danger', title: 'ลบรายการนี้', onclick: () => { rows.splice(i, 1); ctx.changed(); draw(); } }, '✕'),
  );
  const draw = () => {
    const full = field.max !== undefined && rows.length >= field.max;
    const item = field.item;
    box.replaceChildren(
      ...rows.map((row, i) => item
        ? h('div', { class: 'row scalar', dataset: { path: `${path}.${i}` } },
            h('span', { class: 'row-number' }, String(i + 1)),
            h('div', { class: 'row-body' }, textControl(item, row as string, (v) => { rows[i] = v; ctx.changed(); }), h('p', { class: 'error', hidden: true })),
            rowTools(i))
        : h('div', { class: 'row' },
            h('div', { class: 'row-head' }, h('span', { class: 'row-number' }, String(i + 1)), rowTools(i)),
            h('div', { class: 'row-fields' }, renderFields(field.fields ?? [], row as Data, ctx, `${path}.${i}.`)))),
      h('div', { class: 'list-actions' },
        h('button', { type: 'button', class: 'btn small', disabled: full, onclick: () => { rows.push(item ? '' : defaults(field.fields ?? [])); ctx.changed(); draw(); } }, '+ เพิ่มรายการ'),
        field.bulkImage && h('button', { type: 'button', class: 'btn small', disabled: full, onclick: async () => {
          const values = await uploadImages(true);
          for (const value of values) rows.push({ ...defaults(field.fields ?? []), [field.bulkImage as string]: value });
          if (values.length) { ctx.changed(); draw(); }
        } }, '+ อัปโหลดหลายรูป'),
        field.max !== undefined && h('span', { class: 'muted' }, `${rows.length} / ${field.max}`),
      ),
    );
  };
  draw();
  return box;
}

function control(field: Field, data: Data, ctx: FormCtx, path: string): HTMLElement {
  const set = (value: unknown) => {
    data[field.name] = value;
    ctx.changed();
  };
  const value = data[field.name];
  switch (field.type) {
    case 'string':
    case 'text':
      return textControl(field, value, set);
    case 'number': {
      const input = h('input', { type: 'number', step: 1, class: 'narrow' });
      input.value = value ?? '';
      input.addEventListener('input', () => set(input.value === '' ? undefined : Number(input.value)));
      return input;
    }
    case 'date': {
      const input = h('input', { type: 'date', class: 'narrow' });
      input.value = String(value ?? '').slice(0, 10);
      input.addEventListener('input', () => set(input.value || undefined));
      return input;
    }
    case 'select': {
      const select = h('select', { class: 'narrow' }, field.options.map((o) => h('option', { value: o.value }, o.label)));
      select.value = value ?? '';
      select.addEventListener('change', () => set(select.value));
      return select;
    }
    case 'boolean': {
      const input = h('input', { type: 'checkbox', checked: Boolean(value) });
      input.addEventListener('change', () => set(input.checked));
      return h('label', { class: 'switch' }, input, h('span', {}, field.label));
    }
    case 'image':
      return imageControl(value, set);
    case 'video':
      return videoControl(value, set);
    case 'relation':
      return relationControl(field, value, set, ctx);
    case 'object':
      data[field.name] ??= {};
      return h('div', { class: 'object' }, renderFields(field.fields, data[field.name], ctx, `${path}.`));
    case 'list':
      if (!Array.isArray(data[field.name])) data[field.name] = [];
      return listControl(field, data[field.name], ctx, path);
    case 'markdown':
      return markdownEditor(value ?? '', set);
  }
}

/** One labelled block per field. `prefix` is the path of the parent, e.g. "images.0." */
export function renderFields(fields: Field[], data: Data, ctx: FormCtx, prefix = ''): HTMLElement[] {
  return fields.map((field) => {
    const path = prefix + field.name;
    const wide = field.type === 'list' || field.type === 'object' || field.type === 'markdown' || field.type === 'text';
    return h('div', { class: `field ${field.type}${wide ? ' wide' : ''}`, dataset: { path } },
      // A checkbox carries its own label
      field.type !== 'boolean' && h('div', { class: 'label' }, field.label, !field.optional && !(field.type === 'list' && !field.min) && h('span', { class: 'required', title: 'ต้องกรอก' }, ' *')),
      control(field, data, ctx, path),
      field.hint && h('p', { class: 'hint' }, field.hint),
      h('p', { class: 'error', hidden: true }),
    );
  });
}

/** Shows messages from validate() under their fields and returns the first field that has one */
export function showErrors(form: HTMLElement, errors: Record<string, string>): HTMLElement | null {
  let first: HTMLElement | null = null;
  form.querySelectorAll<HTMLElement>('[data-path]').forEach((el) => {
    const message = errors[el.dataset.path ?? ''];
    const slot = el.querySelector<HTMLElement>(':scope > .error, :scope > .row-body > .error');
    if (slot) {
      slot.textContent = message ?? '';
      slot.hidden = !message;
    }
    el.classList.toggle('invalid', Boolean(message));
    if (message && !first) first = el;
  });
  return first;
}

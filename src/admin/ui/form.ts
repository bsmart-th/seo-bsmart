// The edit page for one entry (or one settings file): fields, save, delete and a link to the page on the site.
import { getCollection, getSingleton, SLUG_MESSAGE, SLUG_RE } from '../schema/collections';
import type { CollectionDef, Data, SingletonDef } from '../schema/types';
import { validate } from '../schema/validate';
import { api, ApiError } from './api';
import { confirmDialog, h, toast } from './dom';
import { defaults, renderFields, showErrors, type FormCtx } from './fields';

export interface FormHost {
  options: FormCtx['options'];
  /** Tells the app whether there are unsaved changes */
  setDirty: (dirty: boolean) => void;
  /** Called after a save or delete, so lists and the publish counter refresh */
  saved: (collection?: string) => void;
  go: (hash: string) => void;
}

type Target = { def: CollectionDef; id?: string } | { def: SingletonDef };
const isCollection = (target: Target): target is { def: CollectionDef; id?: string } => 'dir' in target.def;

export async function formView(kind: 'c' | 's', name: string, id: string | undefined, host: FormHost): Promise<HTMLElement> {
  const def = kind === 'c' ? getCollection(name) : getSingleton(name);
  if (!def) return h('p', { class: 'muted' }, 'ไม่พบหน้านี้');
  const target = (kind === 'c' ? { def, id } : { def }) as Target;
  const creating = isCollection(target) && !target.id;

  // The position of a drag-to-order entry is set on the list page, not typed here
  const orderField = isCollection(target) ? target.def.orderField : undefined;
  const formFields = def.fields.filter((field) => field.name !== orderField);

  let data: Data;
  try {
    data = creating
      ? defaults(formFields)
      : (isCollection(target) ? await api.read(def.name, target.id as string) : await api.readSingleton(def.name)).data;
  } catch (error) {
    return h('p', { class: 'notice error' }, error instanceof ApiError ? error.message : 'โหลดข้อมูลไม่สำเร็จ');
  }

  const ctx: FormCtx = { options: host.options, changed: () => host.setDirty(true) };
  const typedSlug = creating && isCollection(target) && target.def.create === 'typed';
  const slug = h('input', { type: 'text', placeholder: 'เช่น choose-storefront-sign', autocapitalize: 'off', spellcheck: false });
  slug.addEventListener('input', () => host.setDirty(true));

  const fields = h('div', { class: 'fields' },
    typedSlug && h('div', { class: 'field', dataset: { path: '_id' } },
      h('div', { class: 'label' }, 'ชื่อในลิงก์ (ภาษาอังกฤษ)', h('span', { class: 'required' }, ' *')),
      slug,
      h('p', { class: 'hint' }, isCollection(target) ? target.def.slugHint : ''),
      h('p', { class: 'error', hidden: true })),
    renderFields(formFields, data, ctx),
  );

  const saveButton = h('button', { type: 'submit', class: 'btn primary' }, 'บันทึก');
  const fail = (errors: Record<string, string>, message: string) => {
    const first = showErrors(fields, errors);
    first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(message, 'error');
  };

  const save = async () => {
    const errors = validate(formFields, data);
    if (typedSlug && !SLUG_RE.test(slug.value.trim())) errors._id = SLUG_MESSAGE;
    if (Object.keys(errors).length > 0) return fail(errors, `ยังมี ${Object.keys(errors).length} ช่องที่ต้องแก้`);
    showErrors(fields, {});
    saveButton.disabled = true;
    try {
      if (!isCollection(target)) await api.updateSingleton(def.name, data);
      else if (target.id) await api.update(def.name, target.id, data);
      else {
        const created = await api.create(def.name, typedSlug ? slug.value.trim() : undefined, data);
        host.setDirty(false);
        host.saved(def.name);
        toast('บันทึกแล้ว');
        return host.go(`#/c/${def.name}/${created.id}`);
      }
      host.setDirty(false);
      host.saved(isCollection(target) ? def.name : undefined);
      toast('บันทึกแล้ว');
    } catch (error) {
      if (error instanceof ApiError && error.errors) fail(error.errors, error.message);
      else toast(error instanceof ApiError ? error.message : 'บันทึกไม่สำเร็จ', 'error');
    } finally {
      saveButton.disabled = false;
    }
  };

  const remove = async () => {
    if (!isCollection(target) || !target.id) return;
    if (!(await confirmDialog(`ลบ${target.def.singular}นี้ถาวร? รูปที่อัปโหลดไว้จะยังอยู่ในคลังรูป`, 'ลบ'))) return;
    try {
      await api.remove(def.name, target.id);
      host.setDirty(false);
      host.saved(def.name);
      toast('ลบแล้ว');
      host.go(`#/c/${def.name}`);
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'ลบไม่สำเร็จ', 'error');
    }
  };

  const preview = isCollection(target) ? (target.id ? target.def.preview?.(target.id) : undefined) : target.def.preview;
  const heading = isCollection(target)
    ? creating ? `เพิ่ม${target.def.singular}` : target.def.title(data, () => '') || target.def.singular
    : def.label;

  const form = h('form', { class: 'form', novalidate: true },
    h('header', { class: 'page-head' },
      h('div', {},
        isCollection(target) && h('a', { class: 'back', href: `#/c/${def.name}` }, `← ${def.label}`),
        h('h1', {}, heading),
        def.description && !isCollection(target) && h('p', { class: 'muted' }, def.description)),
      h('div', { class: 'head-actions' },
        preview && h('a', { class: 'btn', href: preview, target: '_blank', rel: 'noopener' }, 'ดูหน้าเว็บ ↗'),
        isCollection(target) && target.id && target.def.canDelete && h('button', { type: 'button', class: 'btn danger', onclick: () => void remove() }, 'ลบ'),
        saveButton),
    ),
    fields,
    h('footer', { class: 'form-foot' }, h('button', { type: 'submit', class: 'btn primary' }, 'บันทึก'),
      h('span', { class: 'muted' }, 'บันทึกแล้วหน้าเว็บในเครื่องจะเปลี่ยนทันที กด "เผยแพร่" เมื่อพร้อมให้คนอื่นเห็น')),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void save();
  });
  return form;
}

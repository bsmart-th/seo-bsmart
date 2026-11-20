// Checks a form against its field definitions. Runs in the browser before saving and again on the server.
import type { Data, Field } from './types';

/** Errors keyed by field path, e.g. { "images.0.image": "ต้องใส่รูป" } */
export type Errors = Record<string, string>;

const isEmpty = (value: unknown) => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;

function checkField(field: Field, value: unknown, path: string, errors: Errors): void {
  if (isEmpty(value)) {
    if (field.type === 'boolean' || field.optional) return;
    // A list without a minimum may be empty
    if (field.type === 'list' && !field.min) return;
    errors[path] = field.type === 'list' ? `ต้องมีอย่างน้อย ${field.min} รายการ` : 'ต้องกรอกช่องนี้';
    return;
  }
  switch (field.type) {
    case 'string':
    case 'text': {
      const text = String(value);
      const length = [...text].length;
      if (field.minLength && length < field.minLength) errors[path] = `สั้นเกินไป ต้องมีอย่างน้อย ${field.minLength} ตัวอักษร (ตอนนี้ ${length})`;
      else if (field.maxLength && length > field.maxLength) errors[path] = `ยาวเกินไป ต้องไม่เกิน ${field.maxLength} ตัวอักษร (ตอนนี้ ${length})`;
      else if (field.pattern && !new RegExp(field.pattern[0]).test(text)) errors[path] = field.pattern[1];
      break;
    }
    case 'number':
      if (!Number.isInteger(value)) errors[path] = 'ต้องเป็นตัวเลขจำนวนเต็ม';
      break;
    case 'date':
      if (!DATE_RE.test(String(value))) errors[path] = 'วันที่ไม่ถูกต้อง';
      break;
    case 'select':
      if (!field.options.some((o) => o.value === value)) errors[path] = 'เลือกจากรายการ';
      break;
    case 'relation':
      if (field.multiple && field.max && (value as unknown[]).length > field.max) errors[path] = `เลือกได้ไม่เกิน ${field.max} รายการ`;
      break;
    case 'object':
      Object.assign(errors, validate(field.fields, value as Data, `${path}.`));
      break;
    case 'list': {
      const rows = value as unknown[];
      if (field.min && rows.length < field.min) errors[path] = `ต้องมีอย่างน้อย ${field.min} รายการ`;
      else if (field.max && rows.length > field.max) errors[path] = `มีได้ไม่เกิน ${field.max} รายการ`;
      rows.forEach((row, i) => {
        if (field.item) checkField(field.item, row, `${path}.${i}`, errors);
        else if (field.fields) Object.assign(errors, validate(field.fields, row as Data, `${path}.${i}.`));
      });
      break;
    }
  }
}

export function validate(fields: Field[], data: Data, prefix = ''): Errors {
  const errors: Errors = {};
  for (const field of fields) checkField(field, data?.[field.name], `${prefix}${field.name}`, errors);
  return errors;
}

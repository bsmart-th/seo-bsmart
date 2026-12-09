// Reads and fills the label fields of a form. The bar on the home page and the order page
// use the same field names: m (material), s (shape), w, h (cm), q (quantity) and, on the order page, u (label or sheet).
import { SHAPES } from './catalog';
import { parseNumber, type LabelRequest } from './quote';

export function readRequest(form: HTMLFormElement): LabelRequest {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? '');
  const shape = SHAPES.find((s) => s.id === text('s'))?.id ?? 'rect';
  const widthCm = parseNumber(text('w'));
  return {
    materialId: text('m'),
    shape,
    widthCm,
    heightCm: shape === 'circle' ? widthCm : parseNumber(text('h')),
    quantity: parseNumber(text('q')),
    unit: text('u') === 'sheet' ? 'sheet' : 'label',
  };
}

export function fillRequest(form: HTMLFormElement, request: LabelRequest): void {
  const set = (name: string, value: string | number) => {
    // A <select>, an <input> or a group of radio buttons: all three take .value
    const field = form.elements.namedItem(name) as HTMLInputElement | RadioNodeList | null;
    if (field) field.value = String(value);
  };
  set('m', request.materialId);
  set('s', request.shape);
  set('w', request.widthCm);
  set('h', request.heightCm);
  set('q', request.quantity);
  set('u', request.unit ?? 'label');
}

/**
 * A circle has one size (its diameter): hide the height box and rename the width box.
 * `picture` (order page only): the label follows the customer's picture, so the height comes from the picture
 * and the width box asks for the real width of the artwork.
 */
export function syncShape(form: HTMLFormElement, picture = false): void {
  const circle = new FormData(form).get('s') === 'circle';
  const oneSize = circle || picture;
  const height = form.querySelector<HTMLElement>('[data-h-field]');
  if (height) {
    height.hidden = oneSize;
    height.querySelectorAll('input').forEach((input) => (input.disabled = oneSize));
  }
  form.querySelectorAll<HTMLElement>('[data-w-label]').forEach((label) => {
    label.textContent = (circle ? label.dataset.circle : picture ? label.dataset.picture : undefined) ?? label.dataset.rect!;
  });
}

// Step 5 of the label order (LabelFiles.astro): the files that go with the order. The step has two lists, each
// with its own drop zone: the artwork files, and the example pictures of a customer who asks for a design.
// The picture chosen in step 2 for a label cut along the artwork is listed among the artwork by itself,
// so the customer never has to attach it a second time.
import { formatNumber } from './quote';

/**
 * Calls `take` with the files picked in the zone's file box or dropped onto the zone.
 * `refused` are dropped files of a kind the box does not accept (a drop ignores the box's `accept`).
 */
export function onFilesChosen(zone: HTMLElement, take: (files: File[], refused: File[]) => void): void {
  const input = zone.querySelector<HTMLInputElement>('input[type="file"]')!;
  const allowed = input.accept.split(',').map((type) => type.trim());
  const sort = (files: File[]) => take(files.filter((file) => allowed.includes(file.type)), files.filter((file) => !allowed.includes(file.type)));
  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    input.value = '';
    sort(files);
  });
  zone.addEventListener('dragover', (event) => {
    event.preventDefault();
    zone.classList.add('is-over');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('is-over'));
  zone.addEventListener('drop', (event) => {
    event.preventDefault();
    zone.classList.remove('is-over');
    sort([...(event.dataTransfer?.files ?? [])]);
  });
}

const same = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

const sizeText = (bytes: number) => (bytes >= 1_048_576 ? `${formatNumber(bytes / 1_048_576, 1)} MB` : `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} KB`);

export interface OrderFiles {
  /** The picture from step 2, or null when there is none. It heads the list and is taken out in step 2 only. */
  setPicture(file: File | null): void;
  /** Every file that goes with the order: the picture from step 2 first */
  all(): File[];
  /** The files attached by hand, without the picture from step 2 */
  added(): File[];
  /** Attaches files as if the customer had picked them */
  add(files: File[]): void;
}

/**
 * `block` holds one drop zone, its list and its "cannot attach" note.
 * `changed` is called when the customer attaches a file or takes one out.
 */
export function setUpFiles(block: HTMLElement, changed: () => void = () => {}): OrderFiles {
  const zone = block.querySelector<HTMLElement>('[data-file-drop]')!;
  const input = zone.querySelector<HTMLInputElement>('input[type="file"]')!;
  const list = block.querySelector<HTMLElement>('[data-file-list]')!;
  const refusedNote = block.querySelector<HTMLElement>('[data-file-refused]')!;
  const rows = new Map<File, HTMLLIElement>();
  let picture: File | null = null;
  let added: File[] = [];

  const row = (file: File): HTMLLIElement => {
    const item = document.createElement('li');
    const thumb = document.createElement('span');
    thumb.className = 'thumb';
    if (file.type.startsWith('image/')) {
      const image = new Image();
      image.alt = '';
      image.src = URL.createObjectURL(file);
      image.onload = () => URL.revokeObjectURL(image.src);
      thumb.append(image);
    } else {
      thumb.textContent = file.name.split('.').pop()?.toUpperCase() ?? '';
    }
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = file.name;
    const size = document.createElement('small');
    size.textContent = sizeText(file.size);
    name.append(size);
    item.append(thumb, name);
    if (file === picture) {
      const from = document.createElement('em');
      from.textContent = 'รูปจากข้อ 2';
      item.append(from);
    } else {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `เอาไฟล์ ${file.name} ออก`);
      remove.addEventListener('click', () => {
        added = added.filter((other) => other !== file);
        render();
        changed();
      });
      item.append(remove);
    }
    return item;
  };

  const render = () => {
    const all = [...(picture ? [picture] : []), ...added];
    for (const file of [...rows.keys()]) if (!all.includes(file)) rows.delete(file);
    // a row is made once, so only a file that has just arrived plays the "arrive" animation
    for (const file of all) if (!rows.has(file)) rows.set(file, row(file));
    list.replaceChildren(...all.map((file) => rows.get(file)!));
    list.hidden = all.length === 0;
    // the real file box carries every file, so sending the form later sends them all
    try {
      const transfer = new DataTransfer();
      all.forEach((file) => transfer.items.add(file));
      input.files = transfer.files;
    } catch {
      // an old browser that cannot fill a file box: the list on the page is still right
    }
  };

  const add = (files: File[]) => {
    for (const file of files) {
      if (![picture, ...added].some((other) => other && same(other, file))) added.push(file);
    }
    render();
  };

  onFilesChosen(zone, (files, refused) => {
    refusedNote.hidden = refused.length === 0;
    // the kinds this zone takes are written in the markup, beside the zone
    refusedNote.textContent = `แนบ ${refused.map((file) => file.name).join(', ')} ไม่ได้ ใช้${refusedNote.dataset.kinds}`;
    add(files);
    changed();
  });

  return {
    all: () => [...(picture ? [picture] : []), ...added],
    added: () => [...added],
    add,
    setPicture(file) {
      if (file === picture) return;
      if (picture) rows.delete(picture);
      picture = file;
      if (file) {
        // the same file attached by hand earlier becomes the picture's row
        added = added.filter((other) => !same(other, file));
        rows.delete(file);
      }
      render();
    },
  };
}

// The files a customer adds by hand in the design step of the label order (LabelDesign.astro): example pictures
// that go with a design request, or more files beside the design. The design itself is kept by design.ts.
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

export const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

export const sizeText = (bytes: number) => (bytes >= 1_048_576 ? `${formatNumber(bytes / 1_048_576, 1)} MB` : `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} KB`);

export interface AddedFiles {
  all(): File[];
  /** Attaches files as if the customer had picked them */
  add(files: File[]): void;
  /** Takes out the file that is the same as this one, if it was added */
  drop(file: File): void;
}

/**
 * `block` holds one drop zone, its list and its "cannot attach" note.
 * `changed` is called when the customer attaches a file or takes one out.
 * `taken` says that a file is on the order already (the design): it is not added a second time.
 */
export function setUpFiles(block: HTMLElement, changed: () => void = () => {}, taken: (file: File) => boolean = () => false): AddedFiles {
  const zone = block.querySelector<HTMLElement>('[data-file-drop]')!;
  const list = block.querySelector<HTMLElement>('[data-file-list]')!;
  const refusedNote = block.querySelector<HTMLElement>('[data-file-refused]')!;
  const rows = new Map<File, HTMLLIElement>();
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
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'press';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `เอาไฟล์ ${file.name} ออก`);
    remove.addEventListener('click', () => {
      added = added.filter((other) => other !== file);
      render();
      changed();
    });
    item.append(thumb, name, remove);
    return item;
  };

  const render = () => {
    for (const file of [...rows.keys()]) if (!added.includes(file)) rows.delete(file);
    // a row is made once, so only a file that has just arrived plays the "arrive" animation
    for (const file of added) if (!rows.has(file)) rows.set(file, row(file));
    list.replaceChildren(...added.map((file) => rows.get(file)!));
    list.hidden = added.length === 0;
  };

  const add = (files: File[]) => {
    for (const file of files) if (!taken(file) && !added.some((other) => sameFile(other, file))) added.push(file);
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
    all: () => [...added],
    add,
    drop(file) {
      added = added.filter((other) => !sameFile(other, file));
      render();
    },
  };
}

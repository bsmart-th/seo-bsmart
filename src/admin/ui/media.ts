// Uploading photos and videos, and picking a photo that is already in the uploads folder.
import { api, ApiError, thumbUrl } from './api';
import { h, openDialog, toast } from './dom';

/**
 * Opens the computer's file chooser. The input has to be in the page: some browsers never report the chosen
 * files of an input that is not attached (and may discard it while the chooser is open).
 */
export function chooseFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, multiple, hidden: true });
    const finish = (files: File[]) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => finish([...(input.files ?? [])]));
    input.addEventListener('cancel', () => finish([]));
    document.body.append(input);
    input.click();
  });
}

/** Uploads one file; shows the error and returns null when it is rejected */
export async function upload(file: File, kind: 'image' | 'video'): Promise<string | null> {
  try {
    return (await api.upload(file, kind)).value;
  } catch (error) {
    toast(`${file.name}: ${error instanceof ApiError ? error.message : 'อัปโหลดไม่สำเร็จ'}`, 'error');
    return null;
  }
}

export async function uploadImages(multiple = false): Promise<string[]> {
  const files = await chooseFiles('image/*', multiple);
  if (files.length === 0) return [];
  toast(files.length > 1 ? `กำลังอัปโหลด ${files.length} รูป…` : 'กำลังอัปโหลดรูป…');
  const values: string[] = [];
  for (const file of files) {
    const value = await upload(file, 'image');
    if (value) values.push(value);
  }
  return values;
}

/** Lets the editor pick a photo already on the site. Resolves to null when closed without choosing. */
export function pickImage(): Promise<string | null> {
  return new Promise((resolve) => {
    let chosen: string | null = null;
    const grid = h('div', { class: 'media-grid' }, h('p', { class: 'muted' }, 'กำลังโหลดรูป…'));
    const search = h('input', { type: 'search', placeholder: 'ค้นหาจากชื่อไฟล์ เช่น lightbox', class: 'media-search' });
    const close = openDialog('เลือกจากรูปที่มีอยู่', h('div', {}, search, grid), { wide: true, onClose: () => resolve(chosen) });

    void api.media().then((files) => {
      const draw = () => {
        const term = search.value.trim().toLowerCase();
        const shown = files.filter((f) => f.name.toLowerCase().includes(term));
        grid.replaceChildren(...(shown.length
          ? shown.map((f) => h('button', { type: 'button', class: 'media-item', title: f.name, onclick: () => { chosen = f.value; close(); } },
              h('img', { src: thumbUrl(f.value), alt: '', loading: 'lazy' }), h('span', {}, f.name)))
          : [h('p', { class: 'muted' }, 'ไม่พบรูป')]));
      };
      search.addEventListener('input', draw);
      draw();
    });
  });
}

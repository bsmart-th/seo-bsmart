// Step 2 of the label order (LabelDesign.astro): the customer's design.
// One file is the design. A picture is shown on the sheet drawing, and is read for its cut line when the label is
// cut along the artwork (picture.ts). A PDF is sent along with the order, but the browser cannot draw it.
// A customer without a design ticks "ยังไม่มีแบบ" and says what they want; example pictures can go with that.
// More files can be added beside a design. Nothing is uploaded here: files leave the page only with a real order
// (order/send.ts).
import { onFilesChosen, sameFile, setUpFiles, sizeText } from './files';
import { readPicture, type ReadPicture } from './outline/read';

export interface Design {
  /** The design file: a picture or a PDF. null = none yet. */
  file(): File | null;
  /** The design as a picture the page can draw. null = no design, or a PDF. */
  picture(): ReadPicture | null;
  /** Takes a file as the design, as if the customer had picked it */
  choose(file: File): Promise<void>;
  /** Every file that goes with the order: the design first, then the files added by hand */
  all(): File[];
  /** The files added by hand: example pictures, or more files beside the design */
  added(): File[];
  /** Attaches files as if the customer had added them by hand */
  add(files: File[]): void;
  /** Shows the parts of the step that fit what the customer has chosen. Call on every change of the form. */
  sync(): void;
}

const KINDS = 'รูป PNG JPG WEBP หรือไฟล์ PDF';

export function setUpDesign(step: HTMLElement, onChange: () => void): Design {
  const part = (name: string) => step.querySelector<HTMLElement>(`[data-design-${name}]`)!;
  const fileBox = part('drop').querySelector<HTMLInputElement>('input')!;
  const tick = step.querySelector<HTMLInputElement>('[name="design"]')!;
  const brief = step.querySelector<HTMLTextAreaElement>('[name="brief"]')!;
  let chosen: { file: File; picture: ReadPicture | null } | null = null;
  // a file that is the design already is not added beside it
  const more = setUpFiles(part('more'), onChange, (file) => chosen !== null && sameFile(file, chosen.file));
  /** The customer asked for the box that takes more files */
  let moreOpen = false;

  const forget = () => {
    if (chosen?.picture) URL.revokeObjectURL(chosen.picture.url);
    chosen = null;
  };
  const unread = (message: string) => {
    part('unread').hidden = !message;
    part('unread').textContent = message;
  };

  const take = async ([file]: File[], refused: File[] = []) => {
    unread(file || refused.length === 0 ? '' : `ใช้ ${refused[0].name} เป็นแบบไม่ได้ ใช้${KINDS}`);
    if (!file) return;
    let picture: ReadPicture | null = null;
    if (file.type !== 'application/pdf') {
      // a large photo takes a moment to open
      part('main').setAttribute('aria-busy', 'true');
      try {
        picture = await readPicture(file);
      } catch {
        return unread(`เปิดรูป ${file.name} ไม่ได้ ใช้${KINDS}`);
      } finally {
        part('main').removeAttribute('aria-busy');
      }
    }
    forget();
    chosen = { file, picture };
    more.drop(file);

    const thumb = part('thumb');
    thumb.replaceChildren();
    if (picture) {
      const image = new Image();
      image.alt = '';
      image.src = picture.url;
      thumb.append(image);
    } else {
      thumb.textContent = 'PDF';
    }
    part('name').textContent = file.name;
    part('size').textContent = sizeText(file.size);
    part('note').textContent = picture
      ? 'ใช้เป็นแบบงานแล้ว ดูการวางบนแผ่นได้ที่สรุปราคา'
      : 'ไฟล์ PDF แสดงบนภาพแผ่นไม่ได้ แต่แนบไปกับคำสั่งให้แล้ว';
    onChange();
  };
  onFilesChosen(part('drop'), take);
  part('change').addEventListener('click', () => fileBox.click());
  part('remove').addEventListener('click', () => {
    forget();
    moreOpen = false;
    onChange();
  });
  part('more-open').addEventListener('click', () => {
    moreOpen = true;
    onChange();
  });

  return {
    file: () => chosen?.file ?? null,
    picture: () => chosen?.picture ?? null,
    choose: (file) => take([file]),
    all: () => [...(chosen ? [chosen.file] : []), ...more.all()],
    added: more.all,
    add: more.add,
    sync() {
      const has = chosen !== null;
      // a tick that is not on the page takes no part in the order: a disabled box is left out of the form's data
      tick.disabled = has;
      const asks = tick.checked && !has;
      part('drop').hidden = has || asks;
      part('chosen').hidden = !has;
      part('ask').hidden = has;
      part('box').hidden = !asks;
      brief.required = asks;

      // More files: example pictures with a design request, or files beside the design once the customer asks
      // for the box. Files already added are always listed, so nothing goes with the order unseen.
      const added = more.all().length > 0;
      step.toggleAttribute('data-asks', asks);
      part('more').hidden = !(asks || (has && moreOpen) || added);
      part('more-drop').hidden = !(asks || has);
      part('more-open').hidden = !has || moreOpen || added;
    },
  };
}

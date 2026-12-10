// Points the customer at what still stops the order: the message appears right beside the field to fix,
// with the cursor in that field, and the page moves there. Any change to the form takes the message away;
// the confirm button checks again.
import type { Problem } from './check';

export interface Pointer {
  /**
   * Shows the problem beside its field. `null` takes the message away.
   * Returns false when the problem names no field: the caller then says it by the confirm button.
   */
  show(problem: Problem | null): boolean;
}

export function setUpPointer(form: HTMLFormElement): Pointer {
  // a <span>, because for a typed field it sits inside the field's <label>
  const note = document.createElement('span');
  note.className = 'warn';
  note.setAttribute('role', 'alert');
  form.addEventListener('input', () => note.remove());

  return {
    show(problem) {
      note.remove();
      const field = problem?.field ? form.elements.namedItem(problem.field) : null;
      if (!problem || !(field instanceof HTMLElement)) return false;
      note.textContent = problem.message;
      const label = field.closest('label');
      // under the box of a typed field; under the whole line of a tick box or a drop zone
      if (label?.classList.contains('text')) label.append(note);
      else (label ?? field).after(note);
      field.focus({ preventScroll: true });
      note.scrollIntoView({ block: 'center' });
      return true;
    },
  };
}

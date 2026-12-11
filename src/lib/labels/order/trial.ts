// The trial page (the site built without the settings of config.ts): the confirm button checks the form the way
// a real order is checked, then says that nothing was sent. The markup is LabelSend.astro.
import { checkOrder } from './check';
import type { OrderPage } from './send';

export function setUpTrial({ form, order, design, pointer }: OrderPage): void {
  const part = (name: string) => form.querySelector<HTMLElement>(`[data-send-${name}]`)!;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const problem = checkOrder(form, order().result, design.all(), design.file() !== null);
    // a problem without a field of its own is said here, by the button
    const here = !pointer.show(problem) && problem !== null;
    part('problem').hidden = !here;
    part('problem').textContent = here ? problem.message : '';
    part('trial').hidden = problem !== null;
  });
}

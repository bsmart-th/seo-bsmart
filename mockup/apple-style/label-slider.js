// The label photos in the label tile. The row already scrolls sideways by itself (swipe or trackpad);
// this adds the arrows, the dots and the arrow keys, and keeps the dots in step with the photo on show.
for (const slider of document.querySelectorAll('[data-slider]')) {
  const shots = slider.querySelector('.shots');
  const dots = [...slider.querySelectorAll('.dots i')];
  const count = shots.children.length;
  const current = () => Math.round(shots.scrollLeft / shots.clientWidth);
  // past the last photo comes the first again, and the other way round
  const show = (index) => shots.scrollTo({ left: ((index + count) % count) * shots.clientWidth, behavior: 'smooth' });

  slider.querySelectorAll('[data-step]').forEach((button) =>
    button.addEventListener('click', () => show(current() + Number(button.dataset.step))),
  );
  dots.forEach((dot, index) => dot.addEventListener('click', () => show(index)));
  shots.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') show(current() + 1);
    if (event.key === 'ArrowLeft') show(current() - 1);
  });
  shots.addEventListener('scroll', () => dots.forEach((dot, index) => dot.classList.toggle('on', index === current())), { passive: true });
}

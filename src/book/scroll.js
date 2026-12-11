const FULL_TURN_MS = 2200;
const WHEEL_PAUSE_MS = 180;
const REVERSE_TRAVEL_PX = 12;

export function enableBookScroll(desktop, stage, mobile, motion) {
  const scroller = document.body;
  const scrollRange = () => desktop.offsetHeight - stage.offsetHeight;
  let frame = 0;
  let target;
  let wheelDirection = 0;
  let oppositeTravel = 0;
  let lastWheel = -Infinity;

  function finish() {
    cancelAnimationFrame(frame);
    frame = 0;
    target = undefined;
    delete scroller.dataset.snapping;
  }

  function turn(next) {
    if (next === target) return;
    const range = scrollRange();
    if (range <= 0) return;
    const start = Math.min(1, Math.max(0, (scroller.scrollTop - desktop.offsetTop) / range));
    cancelAnimationFrame(frame);
    // Keep native snapping suspended across a reversal, including the layout read above.
    target = next;
    scroller.dataset.snapping = '';
    if (motion.matches || Math.abs(next - start) * range < 1) {
      scroller.scrollTo({ top: desktop.offsetTop + next * range, behavior: 'instant' });
      finish();
      return;
    }

    const duration = FULL_TURN_MS * Math.sqrt(Math.abs(next - start));
    const started = performance.now();
    function advance(time) {
      const t = Math.min(1, Math.max(0, time - started) / duration);
      // Peak speed at 40% leaves a long coast with zero acceleration at rest.
      const eased = 1 - (1 - t) ** 4 * (1 + 4 * t + 10 * t * t);
      const progress = start + (next - start) * eased;
      scroller.scrollTo({ top: desktop.offsetTop + progress * scrollRange(), behavior: 'instant' });
      if (t < 1) frame = requestAnimationFrame(advance);
      else finish();
    }
    frame = requestAnimationFrame(advance);
  }

  window.addEventListener('wheel', (event) => {
    if (desktop.inert || mobile.matches || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
        !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    const direction = Math.sign(event.deltaY);
    if (event.timeStamp - lastWheel >= WHEEL_PAUSE_MS) {
      wheelDirection = 0;
      oppositeTravel = 0;
    }
    lastWheel = event.timeStamp;
    if (direction === wheelDirection) {
      oppositeTravel = 0;
      return;
    }
    if (wheelDirection) {
      // A small opposite tick is common at the end of a trackpad flick.
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
      oppositeTravel += Math.abs(event.deltaY) * unit;
      if (oppositeTravel < REVERSE_TRAVEL_PX) return;
    }
    wheelDirection = direction;
    oppositeTravel = 0;
    turn(direction > 0 ? 1 : 0);
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    if (desktop.inert || mobile.matches || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.('input, textarea, select, button:not(.scroll-hint), [contenteditable="true"]') ||
        (event.key === ' ' && event.target.closest?.('.scroll-hint'))) return;
    const down = ['ArrowDown', 'PageDown', 'End'].includes(event.key);
    const up = ['ArrowUp', 'PageUp', 'Home'].includes(event.key);
    if (!down && !up && event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) turn(down || (event.key === ' ' && !event.shiftKey) ? 1 : 0);
  });

  mobile.addEventListener('change', () => {
    finish();
    lastWheel = -Infinity;
  });
  motion.addEventListener('change', () => {
    if (motion.matches && target !== undefined) {
      scroller.scrollTo({ top: desktop.offsetTop + target * scrollRange(), behavior: 'instant' });
      finish();
    }
  });

  return turn;
}

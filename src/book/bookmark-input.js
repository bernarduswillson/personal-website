import { Vector3 } from 'three';

export function enableBookmark(canvas, camera, bookmark, render) {
  const local = new Vector3();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let pose = 'turning';
  let pointer = null;
  let frame = 0;
  let lastTime = 0;
  let remainder = 0;

  function wake() {
    if (frame) return;
    lastTime = performance.now();
    remainder = 0;
    frame = requestAnimationFrame(tick);
  }

  function locate(event) {
    const rect = canvas.getBoundingClientRect();
    local.set((event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2, 0).unproject(camera);
    bookmark.mesh.worldToLocal(local);
    const pixel = (camera.right - camera.left) / rect.width;
    return bookmark.pick(local.x, local.y, 0.051 + 4 * pixel, pose === 'open');
  }

  function tick(time) {
    frame = 0;
    if (!canvas.clientWidth || canvas.hidden || document.hidden) {
      park();
      return;
    }
    const dt = 1 / 120;
    remainder += Math.min((time - lastTime) / 1000, 0.065);
    lastTime = time;
    let active = true;
    while (remainder >= dt) {
      active = bookmark.step(dt);
      remainder -= dt;
    }
    bookmark.draw();
    if (active) frame = requestAnimationFrame(tick);
    render();
  }

  function release() {
    const id = pointer;
    pointer = null;
    if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    bookmark.release();
    canvas.style.cursor = '';
  }

  function stop() {
    release();
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function park() {
    stop();
    bookmark.settle();
  }

  const onRibbonLayer = event => event.target === canvas || event.target.matches?.('.bookmark-surface');
  window.addEventListener('pointermove', event => {
    if (pointer === null && !onRibbonLayer(event)) return;
    if (pose === 'turning' || (pointer !== null && event.pointerId !== pointer)) return;
    const index = locate(event);
    if (pointer !== null) {
      bookmark.move(local.x, local.y);
      wake();
    } else {
      canvas.style.cursor = index < 0 ? '' : 'grab';
    }
  });
  window.addEventListener('pointerdown', event => {
    if (!onRibbonLayer(event)) return;
    if (event.button !== 0 || pointer !== null || pose === 'turning') return;
    const index = locate(event);
    if (index < 0) return;
    event.preventDefault();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    canvas.style.cursor = 'grabbing';
    bookmark.grab(index, local.x, local.y, pose === 'open', reducedMotion.matches);
    wake();
  });
  canvas.addEventListener('pointerleave', () => { if (pointer === null) canvas.style.cursor = ''; });
  function end(event) {
    if (event.pointerId !== pointer) return;
    release();
    wake();
  }
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  canvas.addEventListener('webglcontextlost', park);
  window.addEventListener('blur', () => {
    if (pointer === null) return;
    release();
    wake();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (frame || pointer !== null)) {
      park();
      render();
    }
  });

  return function setPose(next) {
    if (next === pose) return false;
    if (frame || pointer !== null) park();
    else canvas.style.cursor = '';
    pose = next;
    return true;
  };
}

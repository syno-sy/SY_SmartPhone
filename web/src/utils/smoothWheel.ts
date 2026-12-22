// FiveM's browser moves a scroll area a whole wheel notch (100-300px) in one frame, which reads
// as the page snapping. Ease every vertical scroll area towards where the wheel sends it instead.
const targets = new Map<Element, number>();

const maxTop = (el: Element) => el.scrollHeight - el.clientHeight;

/** The innermost area under the pointer that can still scroll the wheel's way. */
function scroller(from: EventTarget | null, dy: number) {
  let edge: Element | null = null;
  for (let el = from instanceof Element ? from : null; el; el = el.parentElement) {
    const overflow = getComputedStyle(el).overflowY;
    if ((overflow !== 'auto' && overflow !== 'scroll') || maxTop(el) <= 1) continue; // scaled-layout rounding
    // Keep the wheel while easing to the edge. Native scrolling would race the animation.
    if (targets.has(el)) return el;
    edge ??= el;
    const top = el.scrollTop;
    if (dy < 0 ? top > 0 : top < maxTop(el) - 1) return el;
  }
  return edge;
}

function ease(el: Element) {
  const pending = targets.get(el);
  if (pending === undefined) return;
  const target = Math.min(pending, maxTop(el));
  const diff = target - el.scrollTop;
  if (Math.abs(diff) < 1 || !el.isConnected) {
    el.scrollTop = target;
    targets.delete(el);
    return;
  }
  const before = el.scrollTop;
  el.scrollTop += Math.sign(diff) * Math.max(1, Math.abs(diff) * 0.3);
  // Stuck short of the target (its edge rounds differently): stop, or it would hold the wheel.
  if (el.scrollTop === before) return void targets.delete(el);
  requestAnimationFrame(() => ease(el));
}

document.addEventListener(
  'wheel',
  (e) => {
    if (!e.deltaY || e.defaultPrevented || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))
      return;
    // A desktop notch (100px) is an eighth of the small phone screen: move half of it.
    const dy = (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 16 : e.deltaY) * 0.5;
    const el = scroller(e.target, dy);
    if (!el) return;
    e.preventDefault();
    if (!e.defaultPrevented) {
      targets.delete(el);
      return;
    }
    const running = targets.has(el);
    if (!running && (dy < 0 ? el.scrollTop <= 0 : el.scrollTop >= maxTop(el) - 1)) return;
    targets.set(el, Math.max(0, Math.min(maxTop(el), (targets.get(el) ?? el.scrollTop) + dy)));
    if (!running) requestAnimationFrame(() => ease(el));
  },
  { passive: false }
);

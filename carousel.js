const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const wrap = (value, count) => ((value % count) + count) % count;
const damp = (from, to, rate, dt) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

// Positions are in cover widths, so a resize preserves which record is centered.
export function createCarousel({
  gallery,
  track,
  reduced,
  tileFor,
  onSelect,
  onBlank,
}) {
  let entries = [],
    nodes = [],
    position = 0,
    focus = 0,
    mouse = null,
    drag = null;
  let speed = 0,
    coast = 0,
    lastTime = 0,
    frame = 0,
    holdUntil = 0;
  let idleTimer;
  let width = 0,
    step = 0,
    active = -1,
    keyboard = false,
    paused = false;
  const dialog = document.querySelector("dialog");
  const toggle = document.querySelector("#motion");
  const pausedByUser = () => localStorage.getItem("motion") === "off";
  function updateMotion() {
    paused = pausedByUser() || reduced.matches;
    toggle.hidden = reduced.matches || entries.length < 2 || gallery.hidden;
    toggle.title = paused ? "Start auto-scroll" : "Pause auto-scroll";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.setAttribute("aria-pressed", String(!paused));
    toggle.querySelector(".pause").hidden = paused;
    toggle.querySelector(".resume").hidden = !paused;
    if (paused) speed = coast = 0;
    request();
  }
  toggle.onclick = () => {
    localStorage.setItem("motion", paused ? "on" : "off");
    keyboard = false;
    updateMotion();
  };
  reduced.addEventListener("change", updateMotion);

  function layout() {
    if (!nodes.length || gallery.hidden) return;
    const center = gallery.clientWidth / 2;
    const n = nodes.length;
    const closest = wrap(Math.round(position + focus), n);
    if (closest !== active) {
      if (active !== -1) nodes[active].classList.remove("focus");
      nodes[closest].classList.add("focus");
      active = closest;
    }
    nodes.forEach((node, i) => {
      const slots = wrap(i - position + n / 2, n) - n / 2;
      const outside = Math.abs(slots) * step > center + width;
      if (outside) {
        if (!node.hidden) node.hidden = true;
        return;
      }
      if (node.hidden) node.hidden = false;
      const distance = slots - focus;
      const ease =
        (1 - Math.cos(Math.PI * Math.min(1, Math.abs(distance)))) / 2;
      const zoom = 1 + 0.34 * (1 - ease);
      const x =
        center -
        width / 2 +
        slots * step +
        Math.sign(distance) * width * 0.17 * ease;
      node.style.transform =
        "translate3d(" +
        x.toFixed(3) +
        "px,0,0) scale(" +
        zoom.toFixed(5) +
        ")";
    });
  }

  function tick(now) {
    frame = 0;
    if (document.hidden || gallery.hidden || !entries.length || dialog.open)
      return;
    const dt = lastTime ? clamp((now - lastTime) / 1000, 0, 0.05) : 0.016;
    lastTime = now;
    const pointer =
      mouse === null ? 0 : (mouse - gallery.clientWidth / 2) / step;
    const edge = mouse === null ? 0 : (mouse / gallery.clientWidth) * 2 - 1;
    const targetFocus = drag || keyboard || now < holdUntil ? 0 : pointer;
    focus = reduced.matches ? targetFocus : damp(focus, targetFocus, 14, dt);
    if (Math.abs(focus - targetFocus) < 0.001) focus = targetFocus;
    const auto =
      !paused && !keyboard && !drag && now >= holdUntil && entries.length > 1;
    const targetSpeed = !auto
      ? 0
      : mouse === null
        ? 0.26
        : Math.sign(edge) *
          Math.pow(clamp((Math.abs(edge) - 0.52) / 0.48, 0, 1), 2) *
          1.9;
    speed = damp(speed, targetSpeed, 7, dt);
    if (Math.abs(speed - targetSpeed) < 0.001) speed = targetSpeed;
    if (!drag) {
      position = wrap(position + (speed + coast) * dt, entries.length);
      coast *= Math.exp(-4.8 * dt);
      if (Math.abs(coast) < 0.004) coast = 0;
    }
    layout();
    if (speed || coast || focus !== targetFocus || (!paused && now < holdUntil))
      request();
    else lastTime = 0;
  }
  function request() {
    if (!frame && !gallery.hidden && !document.hidden && !dialog.open)
      frame = requestAnimationFrame(tick);
  }
  function measure() {
    if (gallery.hidden || !entries.length) return;
    width = Number.parseFloat(getComputedStyle(nodes[0]).width);
    step = width * 1.09;
    // A small collection still needs enough neighbors to wrap without a gap.
    const needed =
      entries.length === 1
        ? 1
        : Math.ceil((gallery.clientWidth / step + 3) / entries.length) *
          entries.length;
    while (nodes.length < needed) {
      const item = entries[nodes.length % entries.length];
      const tile = tileFor(item);
      tile.tabIndex = -1;
      if (nodes.length >= entries.length)
        tile.setAttribute("aria-hidden", "true");
      track.append(tile);
      nodes.push(tile);
    }
    layout();
    request();
  }
  function populate(list, id) {
    clearTimeout(idleTimer);
    entries = list;
    nodes = [];
    track.replaceChildren();
    position = Math.max(
      0,
      entries.findIndex((x) => x.id === id),
    );
    focus = coast = speed = holdUntil = 0;
    mouse = drag = null;
    keyboard = false;
    active = -1;
    if (entries.length) {
      const tile = tileFor(entries[0]);
      tile.tabIndex = -1;
      nodes.push(tile);
      track.append(tile);
      measure();
    }
    updateMotion();
  }
  function jump(delta) {
    if (entries.length < 2) return;
    keyboard = true;
    speed = coast = focus = 0;
    position = wrap(Math.round(position) + delta, entries.length);
    layout();
    gallery.setAttribute(
      "aria-label",
      entries[Math.round(position)].title +
        " — use arrows to browse and Enter to open",
    );
  }
  gallery.onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      jump(e.key === "ArrowLeft" ? -1 : 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (active >= 0)
        onSelect(entries[active % entries.length], nodes[active]);
    }
  };
  gallery.onfocus = () => {
    if (gallery.matches(":focus-visible")) jump(0);
  };
  gallery.onblur = () => {
    keyboard = false;
    request();
  };
  let suppressClick = false;
  gallery.onclick = (e) => {
    if (suppressClick && e.detail) return;
    const tile = e.target.closest(".tile");
    if (tile) onSelect(entries[nodes.indexOf(tile) % entries.length], tile);
    else onBlank();
  };
  gallery.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick = keyboard = false;
    speed = coast = 0;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      start: e.clientX,
      time: e.timeStamp,
      v: 0,
    };
    holdUntil = 0;
  };
  gallery.onpointermove = (e) => {
    if (!e.isPrimary) return;
    if (!drag) {
      if (e.pointerType === "mouse") {
        mouse = e.clientX;
        keyboard = false;
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          mouse = null;
          request();
        }, 1800);
        request();
      }
      return;
    }
    if (e.pointerId !== drag.id || entries.length < 2) return;
    if (!suppressClick) {
      if (Math.abs(e.clientX - drag.start) < 5) return;
      suppressClick = true;
      gallery.setPointerCapture(e.pointerId);
      gallery.classList.add("dragging");
    }
    const change = (drag.x - e.clientX) / step;
    const dt = Math.max(8, e.timeStamp - drag.time);
    drag.v = damp(drag.v, clamp((change * 1000) / dt, -12, 12), 32, dt / 1000);
    drag.x = e.clientX;
    drag.time = e.timeStamp;
    position = wrap(position + change, entries.length);
    request();
  };
  gallery.onpointerleave = () => {
    clearTimeout(idleTimer);
    mouse = null;
    if (drag && !suppressClick) drag = null;
    request();
  };
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (suppressClick) {
      coast =
        e.type === "pointerup" && !reduced.matches
          ? drag.v * Math.exp(-Math.max(0, e.timeStamp - drag.time) / 80)
          : 0;
      holdUntil = performance.now() + 950;
    }
    drag = null;
    mouse = null;
    gallery.classList.remove("dragging");
    request();
  }
  gallery.onpointerup = gallery.onpointercancel = release;
  // Touch initially belongs to the tile. Its release bubbles during transfer.
  gallery.onlostpointercapture = (e) => {
    if (e.target === gallery) release(e);
  };
  gallery.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || entries.length < 2) return;
      e.preventDefault();
      const delta =
        (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) *
        (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? gallery.clientWidth : 1);
      const change = clamp(delta / step, -2, 2);
      keyboard = false;
      speed = 0;
      if (reduced.matches) position = wrap(position + change, entries.length);
      else coast = clamp(coast + change * 5, -11, 11);
      holdUntil = performance.now() + 800;
      request();
    },
    { passive: false },
  );
  document.addEventListener("visibilitychange", request);
  dialog.addEventListener("close", request);
  new ResizeObserver(measure).observe(gallery);
  return {
    populate,
    hold(ms) {
      holdUntil = performance.now() + ms;
      request();
    },
    updateMotion,
    centered: () => entries[wrap(Math.round(position), entries.length)],
  };
}

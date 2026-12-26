// Moving covers live above both scroll containers during the exchange.
const visible = (selector) =>
  Array.from(document.querySelectorAll(selector))
    .map((node) => ({
      node,
      rect: node.getBoundingClientRect(),
      id: node.dataset.id,
    }))
    .filter(
      ({ rect }) => rect.width && rect.right > 0 && rect.left < innerWidth,
    );

export function snapshot() {
  const covers = visible("#track .tile");
  const spines = visible("#spines .spine");
  const shelf = new Map(spines.map((item) => [item.id, item.rect]));
  return { covers, spines, shelf };
}

let current;
export function finishExchange() {
  if (!current) return;
  for (const effect of current.effects) effect.cancel();
  current.layer.remove();
  current = null;
}

export function exchange(before, after) {
  const layer = document.createElement("div");
  layer.className = "exchange";
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  document.body.append(layer);
  const effects = [];
  current = { effects, layer };
  const run = (node, frames, duration, delay = 0) => {
    const animation = node.animate(frames, {
      duration,
      delay,
      fill: "both",
      easing: "cubic-bezier(.35,.05,.21,1)",
    });
    effects.push(animation);
  };
  function copy({ node, rect }, isCover) {
    const ghost = isCover
      ? document.createElement("div")
      : node.cloneNode(true);
    if (isCover) {
      ghost.className = "moving-cover";
      ghost.append(node.firstElementChild.cloneNode(true));
    } else {
      ghost.classList.remove("active");
      ghost.removeAttribute("data-id");
    }
    Object.assign(ghost.style, {
      left: rect.left + "px",
      top: rect.top + "px",
      width: rect.width + "px",
      height: rect.height + "px",
    });
    layer.append(ghost);
    return ghost;
  }
  const stagger = (rect) => (Math.max(0, rect.left) / innerWidth) * 110;
  for (const entry of before.spines) {
    run(
      copy(entry, false),
      [{ opacity: 1 }, { opacity: 0, translate: "0 -14px" }],
      260,
      stagger(entry.rect),
    );
  }
  for (const { node, rect } of after.spines) {
    run(
      node,
      [
        { opacity: 0, translate: "0 -24px" },
        { opacity: 1, translate: "0 0" },
      ],
      365,
      210 + stagger(rect),
    );
  }
  function travel(entry, shelf, up) {
    const { node, rect, id } = entry;
    const slot = shelf.get(id);
    const dx = slot
      ? slot.left + slot.width / 2 - rect.left - rect.width / 2
      : 0;
    const dy =
      (slot ? slot.top + slot.height / 2 : innerHeight * 0.86) -
      rect.top -
      rect.height / 2;
    const frames = [
      {
        transform:
          "perspective(850px) translate3d(0,0,0) rotateY(0deg) scale(1)",
        opacity: 1,
      },
      {
        transform:
          "perspective(850px) translate3d(" +
          dx * 0.54 +
          "px," +
          dy * 0.44 +
          "px,0) rotateY(38deg) scale(.85)",
        opacity: 0.94,
      },
      {
        transform:
          "perspective(850px) translate3d(" +
          dx +
          "px," +
          dy +
          "px,0) rotateY(84deg) scale(.72)",
        opacity: 0,
      },
    ];
    const delay = stagger(rect) + (up ? 105 : 0);
    const duration = up ? 535 : 490;
    run(copy(entry, true), up ? frames.reverse() : frames, duration, delay);
    if (up) run(node, [{ opacity: 0 }, { opacity: 0 }], duration, delay);
  }
  for (const cover of before.covers) travel(cover, after.shelf, false);
  for (const cover of after.covers) travel(cover, before.shelf, true);
  Promise.allSettled(effects.map((a) => a.finished)).then(() => {
    if (current?.layer === layer) finishExchange();
  });
}
for (const event of ["pointerdown", "wheel", "keydown", "resize"])
  window.addEventListener(event, finishExchange, {
    capture: true,
    passive: true,
  });

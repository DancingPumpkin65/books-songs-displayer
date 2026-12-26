import { get, set } from "idb-keyval";
import {
  createIcons,
  CloudSun,
  Plus,
  Pencil,
  ArrowUpRight,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  X,
  Search,
} from "lucide";
import initial from "./library.json";
import { setupEditor } from "./editor.js";

const $ = (s) => document.querySelector(s);
const icons = () =>
  createIcons({
    icons: {
      CloudSun,
      Plus,
      Pencil,
      ArrowUpRight,
      SkipBack,
      SkipForward,
      Play,
      Pause,
      X,
      Search,
    },
  });
icons();
const bg = $("#background");
bg.onclick = () =>
  bg.setAttribute("aria-pressed", bg.getAttribute("aria-pressed") !== "true");
const updateClock = () => {
  const now = new Date();
  $("time").innerHTML =
    now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) +
    "<small>" +
    now.toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }) +
    "</small>";
};
updateClock();
setInterval(updateClock, 10000);
const palette =
  "b5acae a95335 73675a 78763e ccc9ce 404255 91aaba b8a252 a95d38 d8b7ad eee7e6 13121b 171525 d36ba3 813142 a45832 35578a 232230 c8bcbe 904e32 930f37 e1d5d3 34323b ab8461 774055 353843 535259 e5dfd2 767644 a21831 89a9b8 a21932 76a5a8 ae5169 244772 a5654b 2b356b a91d2c eee1e0 a25037 317659 ad1f31 73341c c12143".split(
    " ",
  );
let items =
  (await get("collection")) ??
  initial.map((item, i) => ({
    ...item,
    color: "#" + palette[i],
    image: item.image,
  }));
let index = Math.min(5, items.length - 1),
  wall = true;
const gallery = $("#gallery"),
  track = $("#track"),
  detail = $("#detail"),
  rack = $("#rack"),
  spines = $("#spines"),
  tip = $("#tip"),
  audio = $("audio");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const picture = (item) => item.custom || item.image;
const img = (item) => {
  const el = new Image();
  el.alt = item.title;
  el.draggable = false;
  el.onerror = () => {
    const placeholder = document.createElement("span");
    placeholder.className = "placeholder";
    placeholder.style.background = item.color;
    placeholder.textContent = item.title || "No cover";
    if (el.isConnected) el.replaceWith(placeholder);
    else el.alt = item.title;
    return placeholder;
  };
  if (picture(item)) el.src = picture(item);
  else return el.onerror();
  return el;
};
const button = (className, item) => {
  const node = document.createElement("button");
  node.className = className + " " + item.type;
  node.ariaLabel = item.title + " — " + item.artist;
  return node;
};
function draw() {
  track.replaceChildren();
  spines.replaceChildren();
  $("#empty").hidden = !!items.length;
  items.forEach((item, i) => {
    const tile = button("tile", item);
    tile.append(img(item));
    tile.onclick = () => select(i);
    track.append(tile);
    const spine = button("spine", item);
    const rgb = item.color
      .slice(1)
      .match(/../g)
      .map((c) => parseInt(c, 16));
    spine.style.setProperty("--color", item.color);
    spine.style.setProperty(
      "--text",
      rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 > 154
        ? "#221e27"
        : "#faf9fa",
    );
    spine.style.setProperty(
      "--h",
      [0.94, 1, 0.98, 1.01, 0.96, 1.025, 1, 0.99][i % 8],
    );
    const title = document.createElement("strong"),
      artist = document.createElement("span");
    title.textContent = item.title;
    artist.textContent = item.artist;
    spine.append(title, artist);
    spine.onpointerenter = (e) => {
      if (e.pointerType !== "mouse") return;
      tip.replaceChildren(item.title, artist.cloneNode(true));
      tip.hidden = false;
      const rect = spine.getBoundingClientRect(),
        space = tip.offsetWidth / 2 + 5;
      tip.style.left =
        Math.max(space, Math.min(innerWidth - space, rect.x + rect.width / 2)) +
        "px";
      tip.style.top = rect.top - rect.height * 0.2 - 8 + "px";
    };
    spine.onpointerleave = () => (tip.hidden = true);
    spine.onclick = () => select(i);
    spines.append(spine);
  });
}
function center() {
  if (!wall || index < 0) return;
  const tile = track.children[index];
  gallery.scrollLeft =
    tile.offsetLeft + (tile.offsetWidth - gallery.clientWidth) / 2;
  highlight();
}
function highlight() {
  if (!wall || !items.length) return;
  const middle = gallery.scrollLeft + gallery.clientWidth / 2;
  let best = Infinity;
  for (const [i, tile] of Array.from(track.children).entries()) {
    const delta = Math.abs(tile.offsetLeft + tile.offsetWidth / 2 - middle);
    if (delta < best) {
      best = delta;
      index = i;
    }
  }
  for (const tile of track.children)
    tile.classList.toggle("focus", tile === track.children[index]);
}
gallery.onscroll = highlight;
function revealSpine(i) {
  const el = spines.children[i];
  if (!el) return;
  const margin = el.offsetWidth;
  if (el.offsetLeft < rack.scrollLeft + margin)
    rack.scrollLeft = el.offsetLeft - margin;
  else if (el.offsetLeft + margin * 2 > rack.scrollLeft + rack.clientWidth)
    rack.scrollLeft = el.offsetLeft + margin * 2 - rack.clientWidth;
}
window.addEventListener("resize", () => (wall ? center() : revealSpine(index)));
for (const area of [gallery, rack]) {
  area.addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        const step =
          area === gallery
            ? track.children[0]?.offsetWidth * 1.09
            : Math.abs(e.deltaY);
        area.scrollBy({
          left: Math.sign(e.deltaY) * step,
          behavior: reduced.matches ? "instant" : "smooth",
        });
      }
    },
    { passive: false },
  );
  let drag, moved;
  area.onclick = (e) => {
    if (!moved && !e.target.closest("button")) bg.click();
  };
  area.onpointerdown = (e) => {
    moved = false;
    if (e.pointerType === "mouse" && e.button === 0)
      drag = { x: e.clientX, start: area.scrollLeft };
  };
  area.onpointermove = (e) => {
    if (!drag || !e.buttons) return;
    const delta = drag.x - e.clientX;
    if (!drag.moved && Math.abs(delta) > 5) {
      area.setPointerCapture(e.pointerId);
      area.style.scrollSnapType = "none";
      moved = drag.moved = true;
      tip.hidden = true;
    }
    if (drag.moved) area.scrollLeft = drag.start + delta;
  };
  area.onpointerup = area.onpointercancel = () => {
    drag = null;
    area.style.scrollSnapType = "";
  };
  area.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const i = Array.from(e.target.parentElement.children).indexOf(e.target);
    e.target.parentElement.children[
      i + (e.key === "ArrowRight" ? 1 : -1)
    ]?.focus();
  });
}
const animate = (el, frames, duration, delay = 0) => {
  if (!reduced.matches)
    el.animate(frames, {
      duration,
      delay,
      easing: "cubic-bezier(.21,.76,.23,1)",
      fill: "backwards",
    });
};
function mode(isWall) {
  wall = isWall;
  gallery.hidden = !wall || !items.length;
  detail.hidden = wall || !items.length;
  $("#wall").ariaPressed = String(wall);
  $("#shelf").ariaPressed = String(!wall);
  for (const el of spines.children)
    el.classList.toggle("active", !wall && el === spines.children[index]);
}
let entrance = 0;
function showWall(intro = false) {
  const run = ++entrance;
  stop();
  mode(true);
  center();
  if (!reduced.matches && items.length) {
    const end = gallery.scrollLeft;
    gallery.style.scrollSnapType = "none";
    const origin = intro ? 0 : Math.max(0, end - gallery.clientWidth * 0.45);
    gallery.scrollLeft = origin;
    const start = performance.now();
    const step = (t) => {
      const f = Math.min(1, (t - start) / 850);
      if (run !== entrance || !wall || gallery.style.scrollSnapType !== "none")
        return;
      gallery.scrollLeft = end - (end - origin) * (1 - f) ** 3;
      if (f < 1) requestAnimationFrame(step);
      else gallery.style.scrollSnapType = "";
    };
    requestAnimationFrame(step);
    if (intro)
      animate(
        track,
        [
          { translate: gallery.clientWidth * 0.45 + "px 0" },
          { translate: "0 0" },
        ],
        470,
      );
  }
}
for (const ev of ["pointerdown", "wheel", "keydown"])
  gallery.addEventListener(ev, () => (gallery.style.scrollSnapType = ""), true);
let audioURL;
function playing(active) {
  detail.classList.toggle("playing", active);
  $("#play").title = active ? "Pause" : "Play";
  $("#play").ariaLabel = items[index]?.audio
    ? $("#play").title
    : active
      ? "Pause record animation"
      : "Spin record without audio";
  $("#play").innerHTML = active
    ? '<i data-lucide="pause"></i>'
    : '<i data-lucide="play"></i>';
  icons();
}
function stop() {
  audio.pause();
  audio.removeAttribute("src");
  if (audioURL) URL.revokeObjectURL(audioURL);
  audioURL = null;
  playing(false);
  $("progress").value = 0;
}
function returnCover() {
  const last = spines.querySelector(".active");
  if (!last || reduced.matches || detail.hidden) return;
  const to = last.getBoundingClientRect();
  const from = $("#cover").getBoundingClientRect();
  if (!from.width || to.right < 0 || to.left > innerWidth) return;
  const copy = $("#cover").firstElementChild.cloneNode(true);
  copy.classList.add("returning");
  copy.setAttribute("aria-hidden", "true");
  Object.assign(copy.style, {
    left: from.left + "px",
    top: from.top + "px",
    width: from.width + "px",
    height: from.height + "px",
  });
  document.body.append(copy);
  const x = to.left + to.width / 2 - from.left - from.width / 2;
  const y = to.bottom - from.top - (from.height + to.height) / 2;
  const flight = copy.animate(
    [
      { transform: "none" },
      {
        transform:
          "translate(" +
          x +
          "px," +
          y +
          "px) perspective(900px) rotateY(81deg) scale(" +
          to.height / from.height +
          ")",
        opacity: 0.4,
      },
    ],
    { duration: 435, easing: "cubic-bezier(.52,0,.42,1)" },
  );
  flight.onfinish = () => copy.remove();
}
function select(i) {
  if (!items.length) return editor.open();
  tip.hidden = true;
  if (!wall) revealSpine(i);
  const from = wall ? track.children[i] : spines.children[i];
  const start = from.getBoundingClientRect();
  const wasWall = wall;
  if (!wasWall && index !== i) returnCover();
  index = i;
  stop();
  const item = items[i];
  mode(false);
  revealSpine(i);
  detail.classList.toggle("book", item.type === "book");
  $("#artist").textContent = item.artist;
  $("h1").textContent = item.title;
  $("h1").classList.toggle("long", item.title.length > 35);
  $("h1").title = item.title;
  $("#album").textContent = item.album || item.type;
  $("#caption").title = item.audio
    ? item.audio.name
    : item.type === "song"
      ? "Edit this song to attach an audio file"
      : "";
  $("#caption").replaceChildren();
  for (const [tag, val] of [
    ["div", item.title],
    ["small", item.artist],
  ]) {
    const node = document.createElement(tag);
    node.textContent = val;
    $("#caption").append(node);
  }
  $("#cover").replaceChildren(img(item));
  $("#edit").style.backgroundImage = picture(item)
    ? 'url("' + picture(item) + '")'
    : "none";
  $("#edit").style.backgroundColor = item.color;
  $("#disc").style.setProperty("--label", item.color);
  $("#link").hidden = !item.link;
  $("#link").href = item.link || "";
  const rect = $("#cover").getBoundingClientRect();
  const dx = start.x + start.width / 2 - rect.x - rect.width / 2,
    dy = start.y + start.height / 2 - rect.y - rect.height / 2;
  for (const el of [$("#cover"), $("#disc"), $("#info"), $("#player")])
    el.getAnimations().forEach((a) => a.cancel());
  animate(
    $("#cover"),
    [
      {
        transform:
          "translate(" +
          dx +
          "px," +
          dy +
          "px) rotateY(" +
          (wasWall ? 0 : 80) +
          "deg) scale(" +
          start.height / rect.height +
          ")",
      },
      { transform: "none" },
    ],
    560,
  );
  animate(
    $("#disc"),
    [
      { opacity: 0, translate: "-10% 0" },
      { opacity: 1, translate: "0 0", offset: 0.33 },
      { opacity: 1, translate: "54% 0" },
    ],
    660,
    275,
  );
  for (const el of [$("#info"), $("#player")])
    animate(
      el,
      [
        { opacity: 0, translate: "0 14px" },
        { opacity: 1, translate: "0 0" },
      ],
      360,
      325,
    );
}
$("#wall").onclick = () => {
  if (!wall) showWall();
};
$("#shelf").onclick = () => {
  if (wall) select(index);
};
$("#prev").onclick = () => select((index + items.length - 1) % items.length);
$("#next").onclick = () => select((index + 1) % items.length);
audio.ontimeupdate = () =>
  ($("progress").value = audio.currentTime / audio.duration || 0);
audio.onended = () => playing(false);
$("#play").onclick = async () => {
  if (detail.classList.contains("playing")) {
    audio.pause();
    playing(false);
    return;
  }
  const item = items[index];
  if (item.audio) {
    if (!audioURL)
      audio.src = audioURL = URL.createObjectURL(
        item.audio instanceof Blob
          ? item.audio
          : new Blob([item.audio.data], { type: item.audio.type }),
      );
    try {
      await audio.play();
    } catch {
      if (items[index] === item && !wall)
        editor.open(item, "This audio could not play. Choose another file.");
      return;
    }
    if (items[index] !== item || wall) return;
  } else {
    $("#caption small").textContent = "Visual only";
  }
  playing(true);
};
const editor = setupEditor({
  items,
  img,
  select,
  async save(next, id) {
    await set("collection", next);
    items.splice(0, items.length, ...next);
    draw();
    if (items.length)
      select(
        Math.max(
          0,
          items.findIndex((x) => x.id === id),
        ),
      );
    else {
      index = -1;
      showWall();
    }
  },
});
$("#add").onclick = $("#empty").onclick = () => editor.open();
$("#edit").onclick = $("#cover").onclick = () => editor.open(items[index]);
$("#library").onclick = editor.manage;
document.addEventListener("keydown", (e) => {
  if ($("dialog").open || wall) return;
  if (e.key === "Escape") showWall();
  if (e.target.closest("#rack")) return;
  if (e.key === "ArrowLeft") $("#prev").click();
  if (e.key === "ArrowRight") $("#next").click();
});
draw();
showWall(true);

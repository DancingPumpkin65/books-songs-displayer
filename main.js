import { snapshot, exchange } from "./swap.js";
import { createCarousel } from "./carousel.js";
import { loadCollection, persist, readSound } from "./storage.js";
import {
  createIcons,
  CloudSun,
  BookOpen,
  ArrowDownUp,
  Camera,
  Headphones,
  FolderOpen,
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
      BookOpen,
      ArrowDownUp,
      Camera,
      Headphones,
      FolderOpen,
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
const items = await loadCollection(
  initial.map((item, i) => ({
    ...item,
    color: item.color || "#" + palette[i],
    image: item.image,
  })),
);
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
const lastViewed = { song: "s5", book: "s28" };
let swapped = localStorage.getItem("layout") === "books";
const upper = () => (swapped ? "book" : "song");
const lower = () => (swapped ? "song" : "book");
const carousel = createCarousel({
  gallery,
  track,
  reduced,
  tileFor(item) {
    const tile = button("tile", item);
    tile.dataset.id = item.id;
    tile.append(img(item));
    return tile;
  },
  onSelect: (item, node) => select(items.indexOf(item), node),
  onBlank: () => bg.click(),
});
function draw() {
  tip.hidden = true;
  spines.replaceChildren();
  const bottom = items.filter((x) => x.type === lower());
  const top = items.filter((x) => x.type === upper());
  const emptyRack = $("#emptyRack");
  emptyRack.hidden = bottom.length > 0;
  emptyRack.textContent = "Add a " + lower();
  rack.hidden = !bottom.length;
  rack.setAttribute("aria-label", swapped ? "Song shelf" : "Bookshelf");
  gallery.setAttribute("aria-label", swapped ? "Book covers" : "Song covers");
  gallery.classList.toggle("books", swapped);
  $("#swap").ariaPressed = String(swapped);
  $("#empty").textContent = "Add a " + upper();
  $("#empty").hidden = !wall || top.length > 0;
  gallery.hidden = !wall || !top.length;
  bottom.forEach((item, i) => {
    const spine = button("spine", item);
    spine.dataset.id = item.id;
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
      item.type === "book"
        ? [0.94, 1, 0.96, 1.03, 0.91, 1.02, 1, 0.98][i % 8]
        : 0.94,
    );
    const title = document.createElement("strong"),
      artist = document.createElement("span");
    title.textContent = item.title;
    artist.textContent = item.artist;
    spine.append(title, artist);
    spine.onpointerenter = (e) => {
      if (e.pointerType !== "mouse" || e.buttons) return;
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
    spine.onclick = () => select(items.indexOf(item), spine);
    spines.append(spine);
  });
  rack.scrollLeft = 0;
  carousel.populate(top, lastViewed[upper()]);
}
function currentSpine(i) {
  return Array.from(spines.children).find(
    (el) => el.dataset.id === items[i]?.id,
  );
}
function revealSpine(i) {
  const el = currentSpine(i);
  if (!el) return;
  const margin = el.offsetWidth;
  if (el.offsetLeft < rack.scrollLeft + margin)
    rack.scrollLeft = el.offsetLeft - margin;
  else if (el.offsetLeft + margin * 2 > rack.scrollLeft + rack.clientWidth)
    rack.scrollLeft = el.offsetLeft + margin * 2 - rack.clientWidth;
}
window.addEventListener("resize", () => {
  tip.hidden = true;
  if (!wall) revealSpine(index);
});
rack.addEventListener(
  "wheel",
  (e) => {
    if (
      Math.abs(e.deltaY) > Math.abs(e.deltaX) &&
      rack.scrollWidth > rack.clientWidth
    ) {
      e.preventDefault();
      rack.scrollBy({
        left: e.deltaY,
        behavior: reduced.matches ? "instant" : "smooth",
      });
    }
  },
  { passive: false },
);
rack.onscroll = () => (tip.hidden = true);
let drag;
rack.onpointerdown = (e) => {
  if (e.pointerType === "mouse" && e.button === 0)
    drag = { x: e.clientX, start: rack.scrollLeft };
};
rack.onpointermove = (e) => {
  if (!drag || !e.buttons) return;
  const delta = drag.x - e.clientX;
  if (!drag.moved && Math.abs(delta) > 5) {
    rack.setPointerCapture(e.pointerId);
    drag.moved = true;
    tip.hidden = true;
  }
  if (drag.moved) rack.scrollLeft = drag.start + delta;
};
rack.onpointerup = rack.onpointercancel = () => {
  drag = null;
};
rack.onclick = (e) => {
  if (e.target === spines) bg.click();
};
rack.addEventListener("keydown", (e) => {
  if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  e.preventDefault();
  const next =
    e.key === "ArrowRight"
      ? e.target.nextElementSibling
      : e.target.previousElementSibling;
  next?.focus();
});
$("#swap").onclick = () => {
  const before = snapshot();
  track.getAnimations().forEach((a) => a.cancel());
  if (wall && carousel.centered()) lastViewed[upper()] = carousel.centered().id;
  if (!wall) stop();
  swapped = !swapped;
  localStorage.setItem("layout", swapped ? "books" : "songs");
  wall = true;
  draw();
  mode(true);
  if (reduced.matches) return;
  animate($("#swap svg"), [{ rotate: "0deg" }, { rotate: "180deg" }], 450);
  carousel.hold(760);
  exchange(before, snapshot());
};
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
  const hasWall = items.some((x) => x.type === upper());
  gallery.hidden = !wall || !hasWall;
  $("#empty").hidden = !wall || hasWall;
  detail.hidden = wall || !items.length;
  $("#wall").ariaPressed = String(wall);
  $("#shelf").ariaPressed = String(!wall);
  for (const el of spines.children)
    el.classList.toggle("active", !wall && el.dataset.id === items[index]?.id);
  carousel.updateMotion();
}
function showWall(intro = false) {
  stop();
  mode(true);
  if (!intro)
    carousel.populate(
      items.filter((x) => x.type === upper()),
      lastViewed[upper()],
    );
  if (!gallery.hidden)
    animate(
      track,
      [
        { translate: intro ? "44vw 0" : "7vw 0", opacity: 0 },
        { translate: "0 0", opacity: 1 },
      ],
      intro ? 850 : 425,
    );
}
let audioURL,
  readySound,
  playRequest = 0;
function prepareSound(item) {
  if (!item.audio) return;
  const token = playRequest;
  // Resolve the local file while the record is sliding out. Once ready,
  // Play can call the media element directly from the user's tap.
  readySound = readSound(item.audio)
    .then((file) => {
      if (token !== playRequest) return;
      audioURL = URL.createObjectURL(file);
      audio.src = audioURL;
    })
    .catch(() => {});
}
function playing(active) {
  detail.classList.toggle("playing", active);
  const label = active ? "Pause" : "Play";
  $("#play").title = label;
  $("#play").ariaLabel = label;
  $("#play").innerHTML = active
    ? '<i data-lucide="pause"></i>'
    : '<i data-lucide="play"></i>';
  icons();
}
function stop() {
  playRequest++;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  if (audioURL) URL.revokeObjectURL(audioURL);
  audioURL = null;
  readySound = null;
  playing(false);
  $("progress").value = 0;
}
function returnCover() {
  if (reduced.matches || detail.hidden) return;
  const last = spines.querySelector(".active");
  const from = $("#cover").getBoundingClientRect();
  if (!from.width) return;
  const to = last?.getBoundingClientRect();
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
  const target = to && to.right > 0 && to.left < innerWidth;
  const x = target
    ? to.left + to.width / 2 - from.left - from.width / 2
    : -from.width * 0.85;
  const y = target ? to.bottom - from.top - (from.height + to.height) / 2 : 0;
  const flight = copy.animate(
    [
      { transform: "none" },
      {
        transform:
          "translate(" +
          x +
          "px," +
          y +
          "px) perspective(900px) rotateY(" +
          (target ? 81 : -28) +
          "deg) scale(" +
          (target ? to.height / from.height : 0.74) +
          ")",
        opacity: 0,
      },
    ],
    { duration: 420, easing: "cubic-bezier(.52,0,.42,1)" },
  );
  flight.onfinish = () => copy.remove();
}
function setOpen(open) {
  detail.classList.toggle("opened", open);
  $("#bookplate span").textContent = $("#library span").textContent;
  $("#bookplate").inert = !open;
  $("#cover").inert = open;
  $("#bookplate").tabIndex = open ? 0 : -1;
  $("#cover").tabIndex = open ? -1 : 0;
  const button = $("#openBook");
  button.ariaPressed = String(open);
  button.title = button.ariaLabel = open ? "Close book" : "Open book";
}
function bookReveal(dx, dy, scale, side) {
  const art = $("#art");
  animate(
    art,
    [
      {
        transform:
          "translate(-50%, -50%) translate(" +
          dx +
          "px," +
          dy +
          "px) perspective(1000px) rotateY(" +
          (side ? 84 : 5) +
          "deg) scale(" +
          scale +
          ")",
      },
      {
        offset: 0.62,
        transform:
          "translate(-50%, -56%) perspective(1000px) rotateY(-19deg) rotateZ(-4deg) scale(1.04)",
      },
      { transform: "translate(-50%, -50%) perspective(1000px) rotateY(0deg)" },
    ],
    760,
  );
  animate(
    $("#jacket"),
    [
      { transform: "rotateY(0)" },
      { offset: 0.46, transform: "rotateY(-112deg)" },
      { offset: 0.65, transform: "rotateY(-99deg)" },
      { transform: "rotateY(0)" },
    ],
    1130,
    395,
  );
  for (const [i, leaf] of Array.from(
    $("#pages").querySelectorAll("b"),
  ).entries()) {
    animate(
      leaf,
      [
        { transform: "rotateY(0deg)", opacity: 1 },
        { transform: "rotateY(-93deg)", opacity: 1, offset: 0.5 },
        { transform: "rotateY(-45deg)", opacity: 1, offset: 0.8 },
        { transform: "rotateY(0)", opacity: 0 },
      ],
      715,
      490 + i * 54,
    );
  }
}
function cancelBook() {
  for (const node of document.querySelectorAll("#art,#art *,#info,#player"))
    node.getAnimations().forEach((animation) => animation.cancel());
}
$("#bookplate").onclick = $("#openBook").onclick = () => {
  cancelBook();
  setOpen(!detail.classList.contains("opened"));
};
function select(i, source) {
  const item = items[i];
  if (!item) return editor.open();
  tip.hidden = true;
  if (!wall && index !== i) returnCover();
  if (wall && carousel.centered()) lastViewed[upper()] = carousel.centered().id;
  lastViewed[item.type] = item.id;
  revealSpine(i);
  const origin = source || currentSpine(i);
  const start = origin?.getBoundingClientRect();
  const side = origin?.classList.contains("spine");
  index = i;
  stop();
  prepareSound(item);
  cancelBook();
  setOpen(false);
  mode(false);
  const book = item.type === "book";
  detail.classList.toggle("book", book);
  $("#artist").textContent = item.artist;
  $("h1").textContent = item.title;
  $("h1").classList.toggle("long", item.title.length > 35);
  $("h1").title = item.title;
  $("#album").textContent = item.album || item.type;
  $("#titlePage span").textContent = item.title;
  $("#titlePage small").textContent = item.artist;
  $("#caption").title = item.audio?.name || item.title;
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
  $("#art").style.setProperty("--label", item.color);
  $("#link").hidden = !item.link;
  $("#link").href = item.link || "";
  const rect = $("#cover").getBoundingClientRect();
  const dx = start
    ? start.x + start.width / 2 - rect.x - rect.width / 2
    : rect.width * 0.45;
  const dy = start ? start.y + start.height / 2 - rect.y - rect.height / 2 : 0;
  const scale = start ? start.height / rect.height : 0.8;
  if (book) bookReveal(dx, dy, scale, side);
  else {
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
            (side ? 80 : 0) +
            "deg) scale(" +
            scale +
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
  }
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
  if (!wall) return;
  const first = items.findIndex((x) => x.id === lastViewed[lower()]);
  const i = first >= 0 ? first : items.findIndex((x) => x.type === lower());
  if (i === -1) editor.open(undefined, "", lower());
  else select(i);
};
function skip(delta) {
  const same = items.filter((item) => item.type === items[index].type);
  const i = same.indexOf(items[index]);
  const next = same[(i + delta + same.length) % same.length];
  const resume = !audio.paused && !!next.audio;
  select(items.indexOf(next));
  if (resume) play();
}
$("#prev").onclick = () => skip(-1);
$("#next").onclick = () => skip(1);
audio.ontimeupdate = () =>
  ($("progress").value = audio.currentTime / audio.duration || 0);
audio.onended = () => playing(false);
function spin() {
  $("#caption small").textContent = "Visual only";
  playing(true);
}
async function play() {
  const item = items[index];
  if (!item || wall || item.type !== "song") return;
  if (detail.classList.contains("playing")) {
    audio.pause();
    playing(false);
    $("#caption small").textContent = item.artist;
    return;
  }
  if (!item.audio) return editor.listen(item);
  const request = playRequest;
  try {
    if (!audioURL) {
      await readySound;
      if (request !== playRequest) return;
      if (!audioURL) throw new Error("Missing audio");
    }
    await audio.play();
    if (request === playRequest) playing(true);
  } catch (error) {
    if (request !== playRequest) return;
    if (error.name === "NotAllowedError") {
      $("#caption small").textContent = "Tap Play again";
      return;
    }
    editor.open(item, "This audio could not play. Choose another file.");
  }
}
$("#play").onclick = play;
const editor = setupEditor({
  items,
  img,
  select,
  play,
  spin,
  async save(next, id) {
    const records = await persist(items, next);
    items.splice(0, items.length, ...records);
    stop();
    mode(true);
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
$("#add").onclick = () => editor.open();
$("#empty").onclick = () => editor.open(undefined, "", upper());
$("#emptyRack").onclick = () => editor.open(undefined, "", lower());
$("#edit").onclick = $("#cover").onclick = () => editor.open(items[index]);
$("#library").onclick = editor.manage;
document.addEventListener("keydown", (e) => {
  if ($("dialog").open || wall) return;
  if (e.key === "Escape") showWall();
  if (e.target.closest("#rack")) return;
  if (e.key === "ArrowLeft") skip(-1);
  if (e.key === "ArrowRight") skip(1);
});
draw();
showWall(true);

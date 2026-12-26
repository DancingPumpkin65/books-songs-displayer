import { get, set, del } from "idb-keyval";
import { matchFiles } from "./storage.js";

const $ = (s) => document.querySelector(s);
const dialog = $("dialog");
const type = $("select"),
  query = $("#query"),
  results = $("#results");
const message = (text) => ($("output").textContent = text);
function row(item, img, action) {
  const b = document.createElement("button");
  b.type = "button";
  const label = document.createElement("span");
  const artist = document.createElement("small");
  label.textContent = item.title;
  artist.textContent = item.artist;
  label.append(artist);
  b.append(img(item), label);
  b.onclick = action;
  return b;
}
async function catalog(kind, q, signal) {
  const term = encodeURIComponent(q);
  const books = kind === "book";
  const url = books
    ? "https://openlibrary.org/search.json?limit=8&fields=key,title,author_name,cover_i,first_publish_year&q=" +
      term
    : "https://itunes.apple.com/search?media=music&entity=song&limit=8&term=" +
      term;
  const r = await fetch(url, { signal });
  if (!r.ok) throw Error();
  const data = await r.json();
  if (books)
    return data.docs.map((b) => ({
      title: b.title,
      artist: b.author_name?.[0] || "",
      album: String(b.first_publish_year || ""),
      image: b.cover_i
        ? "https://covers.openlibrary.org/b/id/" + b.cover_i + "-L.jpg"
        : "",
      link: "https://openlibrary.org" + b.key,
    }));
  return data.results.map((s) => ({
    title: s.trackName,
    artist: s.artistName,
    album: s.collectionName,
    image: s.artworkUrl100?.replace("100x100bb", "600x600bb") || "",
    link: s.trackViewUrl,
  }));
}
async function photo(file, size) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally {
    bitmap.close();
  }
}
export function setupEditor({ items, img, save, select, play, spin }) {
  let draft, editing, controller;
  function show(manage) {
    $("#listen").hidden = true;
    $("form").hidden = manage;
    $("#manage").hidden = !manage;
    message("");
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  function preview() {
    $("#preview").replaceChildren(img({ ...draft, title: $("#title").value }));
    $("#restore").hidden = !draft.custom;
    $("#filename").textContent = draft.audio?.name || "";
    $("#detach").hidden = !draft.audio;
    $("#sound").hidden = type.value === "book";
    $("#by").textContent = type.value === "book" ? "Author" : "Artist";
    query.placeholder =
      type.value === "book"
        ? "Search by book or author"
        : "Search by song or artist";
  }
  function cancel() {
    controller?.abort();
    results.replaceChildren();
  }
  function open(item, warning = "", kind = "song") {
    cancel();
    $("#save").disabled = false;
    editing = !!item;
    draft = item
      ? { ...item }
      : { id: crypto.randomUUID(), type: kind, color: "#775971" };
    $("form").reset();
    $("h2").textContent = item ? "Edit " + item.type : "Add to library";
    $("#remove").hidden = !item;
    $("#remove").textContent = "Remove";
    $("#title").value = item?.title || "";
    $("#creator").value = item?.artist || "";
    $("#color").value = draft.color;
    type.value = draft.type;
    type.disabled = editing;
    preview();
    show(false);
    message(warning);
    if (!item) query.focus();
  }
  function filter() {
    const q = $("#filter").value.toLowerCase();
    const list = $("#items");
    list.replaceChildren();
    items.forEach((item, i) => {
      if (!(item.title + " " + item.artist).toLowerCase().includes(q)) return;
      const el = row(item, img, () => {
        dialog.close();
        select(i);
      });
      const edit = document.createElement("button");
      edit.textContent = "Edit";
      edit.onclick = () => open(item);
      const line = document.createElement("div");
      line.append(el, edit);
      list.append(line);
    });
    if (!list.children.length) list.textContent = "No matching items.";
  }
  const name = $("#name");
  name.value = localStorage.displayName || "Lilian";
  name.oninput = () =>
    ($("#library span").textContent = localStorage.displayName =
      name.value.trim() || "Lilian");
  name.oninput();
  function avatar(src) {
    for (const el of document.querySelectorAll("#library img,#profile img"))
      el.src = src || "/covers/0.jpg";
    $("#resetAvatar").hidden = !src;
    $("#library").classList.toggle("custom", !!src);
  }
  get("avatar").then(avatar);
  $("#avatar").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = await photo(file, 320);
      await set("avatar", data);
      avatar(data);
      message("");
    } catch {
      message("Could not save this photo. Choose a smaller image.");
    }
    e.target.value = "";
  };
  $("#resetAvatar").onclick = async () => {
    await del("avatar");
    avatar(null);
  };
  function clearMatches() {
    $("#matches").hidden = true;
    $("#matches div").replaceChildren();
    $("#confirmMatches").onclick = null;
    $("#audioFiles").value = "";
  }
  $("#audioFiles").onchange = (e) => {
    const files = Array.from(e.target.files);
    const matches = matchFiles(items, files);
    clearMatches();
    $("#matches").hidden = false;
    $("#matches p").textContent = matches.length
      ? "Choose the files to save in this browser. " +
        matches.length +
        " of " +
        files.length +
        " matched."
      : "No matches. Use a song title or “Artist - Title” as the filename. Songs with audio are skipped.";
    $("#confirmMatches").hidden = !matches.length;
    matches.forEach(({ item, file }) => {
      const label = document.createElement("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = true;
      label.append(check, file.name + " → " + item.title);
      $("#matches div").append(label);
    });
    $("#confirmMatches").onclick = async () => {
      const choices = matches.filter(
        (_, i) => $("#matches div").children[i].firstChild.checked,
      );
      if (!choices.length) return clearMatches();
      const next = items.map((item) => {
        const match = choices.find((x) => x.item === item);
        return match ? { ...item, audio: match.file } : item;
      });
      $("#confirmMatches").disabled = true;
      try {
        await commit(next, choices[0].item.id);
      } finally {
        $("#confirmMatches").disabled = false;
      }
    };
  };
  $("#filter").oninput = filter;
  $("#new").onclick = () => open();
  $("#close").onclick = () => dialog.close();
  dialog.onclose = () => {
    cancel();
    clearMatches();
    $("#playFile").value = "";
  };
  dialog.onclick = (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close();
  };
  type.onchange = () => {
    cancel();
    draft.type = type.value;
    draft.image = draft.album = draft.link = "";
    preview();
  };
  query.oninput = cancel;
  query.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("#search").click();
    }
  };
  $("#search").onclick = async () => {
    cancel();
    if (!query.value.trim()) return query.focus();
    controller = new AbortController();
    const signal = controller.signal;
    results.textContent = "Searching…";
    try {
      const matches = await catalog(type.value, query.value.trim(), signal);
      if (signal.aborted) return;
      results.replaceChildren();
      if (!matches.length)
        results.textContent = "No results. Enter the details below.";
      matches.forEach((item) =>
        results.append(
          row(item, img, () => {
            Object.assign(draft, item);
            delete draft.custom;
            $("#title").value = item.title;
            $("#creator").value = item.artist;
            query.value = "";
            cancel();
            preview();
          }),
        ),
      );
    } catch {
      if (!signal.aborted)
        results.textContent =
          "Search unavailable. You can enter details and upload a cover.";
    }
  };
  $("#restore").onclick = () => {
    delete draft.custom;
    $("#upload").value = "";
    preview();
  };
  $("#upload").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const target = draft;
    $("#save").disabled = true;
    try {
      target.custom = await photo(file, 1000);
      message("");
      preview();
    } catch {
      message("Choose a valid image file.");
    } finally {
      if (target === draft) $("#save").disabled = false;
    }
  };
  $("#file").onchange = (e) => {
    draft.audio = e.target.files[0];
    preview();
  };
  $("#detach").onclick = () => {
    delete draft.audio;
    $("#file").value = "";
    preview();
  };
  async function commit(next, id) {
    try {
      $("#save").disabled = true;
      await save(next, id);
      dialog.close();
      return true;
    } catch {
      message("Could not save. Check available browser storage.");
    } finally {
      $("#save").disabled = false;
    }
  }
  $("#remove").onclick = () => {
    if ($("#remove").textContent === "Remove") {
      $("#remove").textContent = "Confirm removal";
      return;
    }
    const next = items.filter((x) => x.id !== draft.id);
    commit(next, next[0]?.id);
  };
  $("form").onsubmit = (e) => {
    e.preventDefault();
    draft.title = $("#title").value.trim();
    if (!draft.title) return message("Enter a title.");
    draft.artist = $("#creator").value.trim();
    draft.color = $("#color").value;
    if (draft.type === "book") delete draft.audio;
    const next = editing
      ? items.map((x) => (x.id === draft.id ? draft : x))
      : [...items, draft];
    commit(next, draft.id);
  };
  return {
    open,
    listen(item) {
      $("h2").textContent = "Play song";
      show(false);
      $("form").hidden = true;
      $("#listen").hidden = false;
      $("#songCard").replaceChildren(
        img(item),
        item.title + " — " + item.artist,
      );
      $("#youtube").href =
        "https://music.youtube.com/search?q=" +
        encodeURIComponent(item.artist + " " + item.title);
      $("#spin").onclick = () => {
        dialog.close();
        spin();
      };
      $("#playFile").onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const next = items.map((x) =>
          x === item ? { ...item, audio: file } : x,
        );
        if (await commit(next, item.id)) play();
      };
      $("#youtube").focus();
    },
    manage() {
      $("h2").textContent = "Library";
      $("#filter").value = "";
      filter();
      show(true);
    },
  };
}

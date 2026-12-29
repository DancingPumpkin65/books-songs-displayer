import { findVideo, songKey, videoId } from "./catalog.js";

const $ = (selector) => document.querySelector(selector);

let api;
function officialPlayer() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (api) return api;
  api = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.referrerPolicy = "strict-origin-when-cross-origin";
    script.async = true;
    const timeout = setTimeout(failed, 12000);
    function failed() {
      clearTimeout(timeout);
      script.remove();
      api = null;
      reject(new Error("YouTube couldn’t load. Try again."));
    }
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout);
      resolve(window.YT);
    };
    script.onerror = failed;
    document.head.append(script);
  });
  return api;
}

const clock = (seconds) =>
  Math.floor(seconds / 60) +
  ":" +
  String(Math.floor(seconds % 60)).padStart(2, "0");

function setupVolume(apply, icons) {
  const button = $("#volume"),
    panel = $("#volumePanel"),
    slider = $("#volumeLevel");
  const saved = localStorage.getItem("volume");
  slider.value = saved ?? 100;
  function update() {
    const level = Number(slider.value);
    apply(level);
    slider.style.setProperty("--level", level + "%");
    const name = !level ? "volume-x" : level < 50 ? "volume-1" : "volume-2";
    if (button.dataset.icon === name) return;
    button.dataset.icon = name;
    button.innerHTML = `<i data-lucide="${name}"></i>`;
    icons();
  }
  function toggle(open) {
    panel.hidden = !open;
    button.ariaExpanded = String(open);
  }
  slider.oninput = () => {
    localStorage.setItem("volume", slider.value);
    update();
  };
  button.onclick = () => {
    toggle(panel.hidden);
    if (!panel.hidden) slider.focus();
  };
  document.addEventListener("pointerdown", (e) => {
    if (!e.target.closest("#volume, #volumePanel")) toggle(false);
  });
  panel.onkeydown = (e) => {
    // The page uses the arrow keys and Escape for browsing.
    e.stopPropagation();
    if (e.key !== "Escape") return;
    toggle(false);
    button.focus();
  };
  update();
  return { apply: update, close: () => toggle(false) };
}

export function createPlayer({ icons, onOpen, onFound, onEnded }) {
  const detail = $("#detail"),
    bar = $("#nowBar"),
    dock = $("#mediaDock"),
    slot = $("#provider");
  const progress = $("progress"),
    seek = $("#seek"),
    status = $("#audioStatus");
  const label = $("#nowPlaying");
  const wave = $("#waves");
  for (let i = 0; i < 13; i++) {
    const bar = document.createElement("i");
    bar.style.animationDelay = -((i * 117) % 560) + "ms";
    bar.style.animationDuration = 460 + ((i * 59) % 250) + "ms";
    wave.append(bar);
  }
  let current = null,
    playing = null,
    widget = null,
    ready = false,
    started = false;
  let seekTarget = null,
    seekTimer;
  let phase = "idle",
    generation = 0,
    timer,
    timeout,
    feedback = "";
  const volume = setupVolume((level) => {
    if (!ready) return;
    widget.setVolume(level);
    if (!level) widget.mute();
    else if (widget.isMuted()) widget.unMute();
  }, icons);
  const same = () => playing && current?.id === playing.id;
  const active = () => phase === "playing";
  const waiting = () => phase === "loading" || phase === "buffering";
  function setButton(button, on, loading = false) {
    const text = loading ? "Cancel loading" : on ? "Pause" : "Play";
    if (button.title === text) return;
    button.ariaLabel = button.title = text;
    const icon = loading ? "x" : on ? "pause" : "play";
    button.innerHTML = '<i data-lucide="' + icon + '"></i>';
    icons();
  }
  function tick() {
    const duration = ready && started ? Number(widget.getDuration()) : 0;
    const timed = !!same() && Number.isFinite(duration) && duration > 0;
    $("#timing").hidden = seek.hidden = !timed;
    if (!timed) {
      progress.value = 0;
      return;
    }
    const elapsed =
      seekTarget ??
      Math.min(duration, Math.max(0, Number(widget.getCurrentTime()) || 0));
    progress.value = elapsed / duration;
    seek.value = String(Math.round(progress.value * 1000));
    $("#elapsed").textContent = clock(elapsed);
    $("#total").textContent = clock(Math.round(duration));
    seek.ariaValueText = clock(elapsed) + " of " + clock(duration);
  }
  function refresh() {
    const selected = !!same();
    const connected = !!widget;
    const show = selected && active();
    detail.classList.toggle("current", selected);
    detail.classList.toggle("playing", show);
    detail.classList.toggle("loading", selected && waiting());
    $("#play").ariaBusy = String(selected && waiting());
    setButton($("#play"), show, selected && waiting());
    setButton($("#nowToggle"), active(), waiting());
    $("#closePlayer").hidden = !selected || !connected;
    status.textContent = selected ? feedback : "";
    status.hidden = !status.textContent;
    bar.hidden = !playing || (!connected && !feedback);
    if (playing) {
      label.textContent = feedback || playing.title + " — " + playing.artist;
      label.title = "Show " + playing.title;
    }
    dock.hidden = !playing;
    dock.classList.toggle("has-frame", connected);
    tick();
  }
  function update(next, text = "") {
    phase = next;
    feedback = text;
    clearInterval(timer);
    if (active()) timer = setInterval(tick, 250);
    refresh();
  }
  function release() {
    generation++;
    clearTimeout(timeout);
    clearInterval(timer);
    clearTimeout(seekTimer);
    seekTarget = null;
    started = false;
    ready = false;
    widget?.destroy();
    widget = null;
    slot.replaceChildren();
  }
  function stop() {
    release();
    playing = null;
    update("idle");
    volume.close();
  }
  function fail(message) {
    release();
    update("error", message);
  }
  function pause() {
    if (ready) {
      widget.pauseVideo();
      update("paused");
    } else if (waiting()) stop();
  }
  function resume() {
    if (!ready) {
      if (playing) start(playing);
      return;
    }
    if (document.hidden || $("dialog").open) return;
    update("buffering");
    widget.playVideo();
  }
  function toggle() {
    if (active() || waiting()) pause();
    else resume();
  }

  let activeId, exclusions;
  async function start(item, rejected = new Set()) {
    if (item?.type !== "song" || document.hidden || $("dialog").open) return;
    // Keep the already activated frame for automatic queue progression.
    // User skips and pending catalog requests get an isolated session below.
    if (phase === "ended" && ready && videoId(item.youtubeId)) {
      playing = item;
      activeId = item.youtubeId;
      exclusions = new Set();
      started = false;
      clearTimeout(seekTimer);
      seekTarget = null;
      update("loading", "Loading next song…");
      try {
        widget.loadVideoById(item.youtubeId);
        return;
      } catch {
        // A disconnected frame can still be replaced by a fresh player.
      }
    }
    release();
    const token = generation;
    playing = item;
    update(
      "loading",
      rejected.size
        ? "Checking another version…"
        : item.youtubeId
          ? "Loading player…"
          : "Finding this song…",
    );
    const valid = () => token === generation;
    try {
      const [YT, id] = await Promise.all([
        officialPlayer(),
        findVideo(item, rejected),
      ]);
      if (!valid()) return;
      activeId = id;
      exclusions = rejected;
      if (document.hidden || $("dialog").open) return stop();
      const mount = document.createElement("div");
      slot.replaceChildren(mount);
      dock.classList.add("has-frame");
      // Keep the provider's own player visible and intact. We only send
      // commands and use the state, duration and position it reports.
      widget = new YT.Player(mount, {
        videoId: id,
        width: "100%",
        height: "100%",
        playerVars: {
          controls: 1,
          playsinline: 1,
          origin: location.origin,
          rel: 0,
        },
        events: {
          onReady: () => {
            if (!valid()) return;
            clearTimeout(timeout);
            ready = true;
            volume.apply();
            if (document.hidden || $("dialog").open) return update("paused");
            resume();
          },
          onStateChange: ({ data }) => {
            if (!valid() || !ready) return;
            if (data === YT.PlayerState.PLAYING) {
              if (document.hidden || $("dialog").open) return pause();
              if (!started && playing.youtubeId !== activeId)
                onFound(playing, { youtubeId: activeId });
              started = true;
              update("playing");
            }
            if (data === YT.PlayerState.PAUSED) update("paused");
            if (data === YT.PlayerState.BUFFERING) update("buffering");
            if (data === YT.PlayerState.ENDED && started && phase !== "ended") {
              update("ended");
              if (!document.hidden && !$("dialog").open) onEnded(playing);
            }
          },
          onAutoplayBlocked: () => {
            if (valid()) update("paused", "Tap Play in the YouTube player.");
          },
          onError: ({ data }) => {
            if (!valid()) return;
            if (data === 153) return fail("YouTube couldn’t verify this site.");
            if ([100, 101, 150].includes(data)) {
              const attempted = new Set(exclusions);
              attempted.add(activeId);
              if (attempted.size < 3 && !document.hidden && !$("dialog").open)
                return start(playing, attempted);
              return fail("Embedding unavailable. No more matching versions.");
            }
            fail("YouTube playback failed. Tap Play to retry.");
          },
        },
      });
      refresh();
      timeout = setTimeout(() => {
        if (valid() && !ready) fail("Player timed out. Tap Play to retry.");
      }, 15000);
    } catch (error) {
      if (valid())
        fail(
          rejected.size
            ? "Embedding unavailable. No alternate confirmed. Tap Play to retry."
            : error.message || "Player unavailable. Try again.",
        );
    }
  }
  function play() {
    if (current?.type !== "song") return;
    if (same()) toggle();
    else start(current);
  }
  function restoreClock() {
    seekTarget = null;
    tick();
  }
  seek.oninput = () => {
    if (!ready || !started || !same()) return;
    clearTimeout(seekTimer);
    seekTarget = (widget.getDuration() * Number(seek.value)) / 1000;
    tick();
  };
  seek.onchange = () => {
    if (!ready || !same() || seekTarget === null) return;
    widget.seekTo(seekTarget, true);
    // The provider reports the old time until the iframe acknowledges the seek.
    seekTimer = setTimeout(restoreClock, 750);
    tick();
  };
  seek.onpointercancel = restoreClock;
  seek.onkeydown = (e) => e.stopPropagation();
  $("#play").onclick = play;
  $("#nowToggle").onclick = toggle;
  $("#closePlayer").onclick = $("#nowStop").onclick = stop;
  label.onclick = () => playing && onOpen(playing);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && (active() || waiting())) pause();
  });
  new MutationObserver(() => {
    if ($("dialog").open && (active() || waiting())) pause();
  }).observe($("dialog"), { attributes: true, attributeFilter: ["open"] });
  return {
    play,
    start,
    isPlaying: () => same() && (active() || waiting()),
    select(item) {
      if (phase === "error" && item.id !== playing.id) stop();
      clearTimeout(seekTimer);
      seekTarget = null;
      current = item;
      volume.close();
      $("#link").hidden = item.type !== "book" || !item.link;
      $("#link").href = item.type === "book" ? item.link || "" : "";
      refresh();
    },
    sync(items) {
      if (!playing) return;
      const next = items.find((x) => x.id === playing.id);
      if (
        !next ||
        next.youtubeId !== playing.youtubeId ||
        songKey(next) !== songKey(playing)
      )
        stop();
      else playing = next;
    },
  };
}

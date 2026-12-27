// A player double. No provider scripts, media requests or recordings in tests.
export function fakeProvider() {
  const PlayerState = {
    ENDED: 0,
    PLAYING: 1,
    PAUSED: 2,
    BUFFERING: 3,
    CUED: 5,
  };
  window.sessions = [];
  class Player {
    constructor(el, { events, videoId, playerVars }) {
      this.events = events;
      this.videoId = videoId;
      this.playerVars = playerVars;
      this.history = [videoId];
      this.time = 61;
      this.volume = 100;
      this.state = -1;
      this.frame = document.createElement("iframe");
      this.frame.setAttribute("title", "YouTube player test double");
      this.frame.srcdoc =
        '<body style="background:#16141e;color:#bcb8cb;display:grid;place-items:center;font:13px Arial;margin:0">Player test fixture</body>';
      el.replaceWith(this.frame);
      window.sessions.push(this);
      queueMicrotask(() => events.onReady({ target: this }));
    }
    report(data) {
      this.state = data;
      this.events.onStateChange({ target: this, data });
    }
    mute() {
      this.muted = true;
    }
    isMuted() {
      return this.muted;
    }
    unMute() {
      this.muted = false;
    }
    setVolume(n) {
      this.volume = n;
    }
    getVolume() {
      return this.volume;
    }
    getDuration() {
      return 247;
    }
    getCurrentTime() {
      return this.time;
    }
    seekTo(t) {
      this.time = t;
    }
    loadVideoById(id) {
      this.videoId = id;
      this.history.push(id);
      this.time = 0;
      this.playVideo();
    }
    playVideo() {
      if (window.blockPlayback) this.events.onAutoplayBlocked({ target: this });
      else this.report(1);
    }
    pauseVideo() {
      this.report(2);
    }
    destroy() {
      this.frame.remove();
      this.destroyed = true;
    }
  }
  window.YT = { PlayerState, Player };
}
export async function stubProvider(page) {
  await page.addInitScript(fakeProvider);
  await page.route(
    /https:\/\/(?:www\.)?(?:youtube(?:-nocookie)?\.com|googlevideo\.com|.*itunes\.apple\.com|www\.theaudiodb\.com|www\.wikidata\.org)\//,
    (route) => route.abort(),
  );
}

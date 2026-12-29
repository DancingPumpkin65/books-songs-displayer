// Catalog lookups return identifiers and metadata only. Playback is handled
// entirely by the official player, including its regional and account checks.
const validId = /^[a-zA-Z0-9_-]{11}$/;

export function videoId(value) {
  if (!value || typeof value !== "string") return "";
  const input = value.trim();
  if (validId.test(input)) return input;
  try {
    const url = new URL(input);
    if (!/^https?:$/.test(url.protocol)) return "";
    const host = url.hostname.replace(/^(www|m|music)\./, "");
    const [, segment, id] = url.pathname.split("/");
    let result;
    if (host === "youtu.be") result = segment;
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (segment === "watch") result = url.searchParams.get("v");
      if (["embed", "live"].includes(segment)) result = id;
    }
    return validId.test(result) ? result : "";
  } catch {
    return "";
  }
}

const normalize = (text = "") =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const baseTitle = (text) =>
  text
    .replace(/\s*[\[(](?:feat\.?|ft\.?|featuring)\s+[^\])]+[\])]/gi, "")
    .trim();
const mainArtist = (text) =>
  text.split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0].trim();
const titleKey = (text) => normalize(baseTitle(text));
const artistKey = (text) => normalize(mainArtist(text));
export const songKey = (item) =>
  JSON.stringify([titleKey(item.title), artistKey(item.artist || "")]);

async function query(url, params, signal) {
  const response = await fetch(url + "?" + new URLSearchParams(params), {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error("Catalog unavailable");
  return response.json();
}

async function audioDb({ title, artist }, signal) {
  const data = await query(
    "https://www.theaudiodb.com/api/v1/json/123/searchtrack.php",
    { s: artist, t: title },
    signal,
  );
  const matches = [];
  for (const row of data.track || []) {
    if (!row.strTrack || !row.strArtist) continue;
    if (
      titleKey(row.strTrack) !== titleKey(title) ||
      artistKey(row.strArtist) !== artistKey(artist)
    )
      continue;
    const id = videoId(row.strMusicVid);
    if (id) matches.push(id);
  }
  return matches;
}

async function wikidata({ title, artist }, signal) {
  const api = "https://www.wikidata.org/w/api.php";
  const base = { origin: "*", format: "json" };
  const data = await query(
    api,
    {
      ...base,
      action: "wbsearchentities",
      search: title,
      language: "en",
      limit: 25,
    },
    signal,
  );
  if (data.error) throw new Error("Catalog unavailable");
  const ids = (data.search || [])
    .filter((row) => {
      const desc = normalize(row.description);
      const credits = desc.split(" by ").at(-1);
      const artistName = artistKey(artist);
      return (
        /^Q\d+$/.test(row.id) &&
        titleKey(row.label || "") === titleKey(title) &&
        /\b(single|song|track|recording)\b/.test(desc) &&
        (credits === artistName ||
          credits.startsWith(artistName + " featuring "))
      );
    })
    .map((row) => row.id);
  if (!ids.length) return [];
  const { entities } = await query(
    api,
    {
      ...base,
      action: "wbgetentities",
      props: "claims",
      ids: ids.slice(0, 5).join("|"),
    },
    signal,
  );
  const matches = [];
  for (const key of ids) {
    const entity = entities?.[key];
    if (!entity) continue;
    const links = (entity.claims?.P1651 || [])
      .filter((v) => v.rank !== "deprecated")
      .sort(
        (a, b) =>
          Number(b.rank === "preferred") - Number(a.rank === "preferred"),
      );
    for (const link of links) {
      const id = videoId(link.mainsnak?.datavalue?.value);
      if (id) matches.push(id);
    }
  }
  return matches;
}

// A catalog can point at a cover, an interview, or another artist's version.
// Verify the publisher's public label before saving an automatic match.
function matchesPublication(song, metadata) {
  const title = titleKey(song.title),
    artist = artistKey(song.artist);
  const caption = " " + normalize(metadata.title) + " ";
  if (!title || !artist || !caption.includes(" " + title + " ")) return false;
  const rest = caption
    .replace(" " + title + " ", " ")
    .replace(" " + artist + " ", " ");
  if (
    /\b(cover|concert|behind the|interview|remix|karaoke|slowed|sped up|reaction|instrumental|live|tutorial|teaser|trailer|shorts|acoustic|mashup)\b/.test(
      rest,
    )
  )
    return false;
  const publisher = normalize(metadata.author_name).replaceAll(" ", "");
  const name = artist.replaceAll(" ", "");
  const owned = [
    "",
    "vevo",
    "music",
    "musicvevo",
    "topic",
    "official",
    "officialmusic",
  ].some((suffix) => publisher === name + suffix);
  return (
    owned ||
    (rest.includes(" official ") && caption.includes(" " + artist + " "))
  );
}

async function verify(song, id, signal) {
  const metadata = await query(
    "https://www.youtube.com/oembed",
    {
      format: "json",
      url: "https://www.youtube.com/watch?v=" + id,
    },
    signal,
  );
  return matchesPublication(song, metadata);
}

const pending = new Map();
export async function findVideo(item, excluded = new Set()) {
  const known = videoId(item.youtubeId);
  if (known && !excluded.has(known)) return known;
  if (!item.artist?.trim())
    throw new Error("Add an artist or YouTube link in Edit song.");
  const key = JSON.stringify([songKey(item), [...excluded].sort()]);
  if (pending.has(key)) return pending.get(key);
  const resolve = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    const checks = new Map();
    const song = {
      title: baseTitle(item.title),
      artist: mainArtist(item.artist),
    };
    try {
      const results = [audioDb, wikidata].map(async (provider) => {
        const candidates = await provider(song, controller.signal);
        let error;
        for (const id of [...new Set(candidates)]
          .filter((id) => !excluded.has(id))
          .slice(0, 3)) {
          if (!checks.has(id))
            checks.set(id, verify(song, id, controller.signal));
          try {
            if (await checks.get(id)) return id;
          } catch (cause) {
            if (controller.signal.aborted) throw cause;
            error = cause;
          }
        }
        throw error || new Error("missing");
      });
      return await Promise.any(results);
    } catch (error) {
      if (error.errors?.every((e) => e.message === "missing"))
        throw new Error("No exact match. Add a YouTube link in Edit song.");
      throw new Error("Catalog unavailable. Retry or add a YouTube link.");
    } finally {
      clearTimeout(timeout);
      controller.abort();
      pending.delete(key);
    }
  };
  const request = resolve();
  pending.set(key, request);
  return request;
}

import { get, setMany, delMany } from "idb-keyval";

export async function loadCollection(starters) {
  const saved = await get("collection");
  if (!saved) return starters;
  // Older libraries kept audio inside each item. Separate it on the first load.
  if (saved.some((item) => item.audio?.data || item.audio instanceof Blob)) {
    try {
      return await persist(saved, saved);
    } catch {
      /* Keep the original playable if migration does not fit. */
    }
  }
  return saved;
}

export async function persist(previous, next) {
  const writes = [];
  const records = [];
  for (const item of next) {
    const file = item.audio;
    if (file instanceof Blob || file?.data) {
      const key = "audio:" + item.id;
      const data = file instanceof Blob ? await file.arrayBuffer() : file.data;
      writes.push([key, data]);
      records.push({
        ...item,
        audio: { key, type: file.type, name: file.name },
      });
    } else records.push(item);
  }
  const keep = new Set(records.map((item) => item.audio?.key));
  const remove = previous
    .map((item) => item.audio?.key)
    .filter((key) => key && !keep.has(key));
  await setMany([...writes, ["collection", records]]);
  if (remove.length) await delMany(remove);
  return records;
}

export async function readSound(audio) {
  if (audio instanceof Blob) return audio;
  const data = audio.data || (await get(audio.key));
  if (!data) throw new Error("Audio unavailable");
  return new Blob([data], { type: audio.type });
}

function normalize(text) {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Match only unambiguous full filenames. Never overwrite an attached recording.
export function matchFiles(items, files) {
  const songs = items.filter((item) => item.type === "song" && !item.audio);
  const candidates = [];
  for (const file of files) {
    if (
      !file.type.startsWith("audio/") &&
      !/\.(wav|m4a|aac|flac|ogg|mp3|opus)$/i.test(file.name)
    )
      continue;
    const base = file.name.replace(/\.[^.]+$/, "");
    const variants = [
      normalize(base),
      normalize(base.replace(/^\d{1,3}[ ._-]+/, "")),
    ];
    const matches = songs.filter(({ title, artist }) =>
      [title, artist + " " + title, title + " " + artist].some((s) =>
        variants.includes(normalize(s)),
      ),
    );
    if (matches.length === 1) candidates.push({ item: matches[0], file });
  }
  return candidates.filter(
    (pair) => candidates.filter((x) => x.item === pair.item).length === 1,
  );
}

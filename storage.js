import { get, setMany, delMany } from "idb-keyval";

export async function loadCollection(starters) {
  const saved = await get("collection");
  if (!saved) return starters;
  const items = saved
    // Ignore former auto-discoveries without touching their source files.
    .filter((item) => !item.localId)
    .map((item) => {
      const { video, preview, ...rest } = item;
      return rest;
    });
  // Older libraries kept audio inside each item. Separate it on the first load.
  if (items.some((item) => item.audio?.data || item.audio instanceof Blob)) {
    try {
      return await persist(saved, items);
    } catch {
      /* Leave the original records if migration does not fit. */
    }
  }
  return items;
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

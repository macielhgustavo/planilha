import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { Diary } from "./school";

const pathname = "private/diario-letivo/v1.json";
type Snapshot = { revision: number; data: Diary };

export async function loadDiary() {
  const stored = await get(pathname, { access: "private", useCache: false });
  if (!stored) return null;
  if (stored.statusCode !== 200) throw new Error("Não foi possível abrir o diário.");
  const snapshot = await new Response(stored.stream).json() as Snapshot;
  return { ...snapshot, etag: stored.blob.etag };
}

export async function saveDiary(expectedRevision: number, data: Diary) {
  const previous = await loadDiary();
  if ((previous?.revision ?? 0) !== expectedRevision) return false;
  const value = JSON.stringify({ revision: expectedRevision + 1, data });
  try {
    await put(pathname, value, {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: !!previous,
      ...(previous ? { ifMatch: previous.etag } : {}),
    });
    return true;
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) return false;
    if (!previous && await loadDiary()) return false;
    throw error;
  }
}

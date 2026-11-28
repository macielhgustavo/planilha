import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from "@vercel/blob";
import type { Diary } from "./school";

const pathname = "private/diario-letivo/v1.json";
type Snapshot = { revision: number; data: Diary };

export async function loadDiary() {
  const stored = await get(pathname, { access: "private", useCache: false });
  if (!stored) return null;
  if (stored.statusCode !== 200) throw new Error("Não foi possível abrir o diário.");
  return await new Response(stored.stream).json() as Snapshot;
}

export async function saveDiary(expectedRevision: number, data: Diary) {
  // The download endpoint returns a weak HTTP ETag. Conditional writes need
  // the storage ETag, read before reading the latest snapshot.
  const metadata = await head(pathname).catch(error => {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  });
  const current = await loadDiary();
  if ((current?.revision ?? 0) !== expectedRevision || Boolean(metadata) !== Boolean(current)) return false;
  if (metadata && !metadata.etag) throw new Error("Versão do diário indisponível.");
  const value = JSON.stringify({ revision: expectedRevision + 1, data });
  try {
    await put(pathname, value, {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: !!metadata,
      ...(metadata ? { ifMatch: metadata.etag } : {}),
    });
    return true;
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) return false;
    if (!metadata && await loadDiary()) return false;
    throw error;
  }
}

import "server-only";
// Photo and video storage. Development keeps files in ./uploads and serves them through
// /api/files/<name>. In production, swap saveFile for a Saudi-region object
// store (S3-compatible) and return its URL; nothing else needs to change.
import { randomBytes } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { FILE_NAME, MEDIA_TYPES, MIME_BY_EXT, baseType, isAudioUrl, isVideoUrl } from "./media";

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export async function saveFile(file: File, { allowVideo = false, allowAudio = false } = {}): Promise<string | null> {
  if (!file || file.size === 0) return null;
  const ext = MEDIA_TYPES[baseType(file.type)];
  if (!ext) return null;
  const video = isVideoUrl(`x.${ext}`);
  const audio = isAudioUrl(`x.${ext}`);
  if ((video && !allowVideo) || (audio && !allowAudio)) return null;
  if (file.size > (video || audio ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) return null;
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${Date.now()}-${randomBytes(8).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return `/api/files/${name}`;
}

/** Save uploaded files. At most `max` are kept, and at most one video. */
export async function saveFiles(files: FormDataEntryValue[], { allowVideo = false, max = 20 } = {}) {
  const urls: string[] = [];
  let videos = 0;
  for (const f of files) {
    if (!(f instanceof File) || urls.length >= max) continue;
    const isVid = f.type.startsWith("video/");
    if (isVid && videos >= 1) continue;
    const url = await saveFile(f, { allowVideo });
    if (url) {
      urls.push(url);
      if (isVid) videos++;
    }
  }
  return urls;
}

/** Read back a file saved by saveFile, from its /api/files/<name> URL. Null if missing. */
export async function readSavedFile(url: string): Promise<File | null> {
  const name = url.split("/").pop() ?? "";
  if (!FILE_NAME.test(name)) return null;
  try {
    const bytes = await readFile(path.join(UPLOAD_DIR, name));
    const ext = name.split(".").pop()!;
    return new File([bytes], name, { type: MIME_BY_EXT[ext] ?? "application/octet-stream" });
  } catch {
    return null;
  }
}

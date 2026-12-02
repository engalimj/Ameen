import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
import path from "path";
import { getCurrentUser } from "@/lib/auth";
import { UPLOAD_DIR } from "@/lib/storage";
import { FILE_NAME, MIME_BY_EXT } from "@/lib/media";

// Serves uploaded photos and videos to signed-in users. Supports Range requests,
// which phones (Safari in particular) need to play video.
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  if (!(await getCurrentUser())) return new Response("Unauthorized", { status: 401 });
  const { name } = await params;
  if (!FILE_NAME.test(name)) return new Response("Not found", { status: 404 });
  const file = path.join(UPLOAD_DIR, name);
  let size: number;
  try {
    size = (await stat(file)).size;
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const headers: Record<string, string> = {
    "Content-Type": MIME_BY_EXT[name.split(".").pop()!],
    "Cache-Control": "private, max-age=86400",
    "Accept-Ranges": "bytes",
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  let start = 0;
  let end = size - 1;
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(Number(range[2]), size - 1);
    } else {
      start = Math.max(0, size - Number(range[2]));
    }
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const length = end - start + 1;
  const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
  if (range && (range[1] || range[2])) {
    return new Response(body, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(length) } });
  }
  return new Response(body, { headers: { ...headers, "Content-Length": String(size) } });
}

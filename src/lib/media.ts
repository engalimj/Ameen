// Upload types shared by storage, the file route and the pages that show them.

export const MEDIA_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/3gpp": "3gp",
};

export const MIME_BY_EXT: Record<string, string> = Object.fromEntries(Object.entries(MEDIA_TYPES).map(([m, e]) => [e, m]));

export const FILE_NAME = /^[\w-]+\.(jpg|png|webp|heic|mp4|mov|webm|3gp)$/;

export function isVideoUrl(url: string) {
  return /\.(mp4|mov|webm|3gp)$/i.test(url);
}

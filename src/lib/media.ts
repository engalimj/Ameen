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
  // voice notes: Chrome and Android record webm/ogg, iPhone records mp4 audio
  "audio/x-m4a": "m4a",
  "audio/mp4": "m4a",
  "audio/webm": "weba",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/aac": "aac",
  "audio/wav": "wav",
};

export const MIME_BY_EXT: Record<string, string> = Object.fromEntries(Object.entries(MEDIA_TYPES).map(([m, e]) => [e, m]));

export const FILE_NAME = /^[\w-]+\.(jpg|png|webp|heic|mp4|mov|webm|3gp|m4a|weba|ogg|mp3|aac|wav)$/;

/** Base type of a browser MIME string, e.g. "audio/webm;codecs=opus" -> "audio/webm". */
export function baseType(type: string) {
  return type.split(";")[0].trim().toLowerCase();
}

export function isVideoUrl(url: string) {
  return /\.(mp4|mov|webm|3gp)$/i.test(url);
}

export function isAudioUrl(url: string) {
  return /\.(m4a|weba|ogg|mp3|aac|wav)$/i.test(url);
}

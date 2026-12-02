"use client";
import { useRef, useState } from "react";
import { Icon } from "./Icon";

type Item = { file: File; url: string; video: boolean };

const MAX_IMAGE = 10 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;
const MAX_SECONDS = 60;
const MAX_PHOTOS = 5;

function videoSeconds(url: string) {
  return new Promise<number>((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => resolve(v.duration);
    v.onerror = () => resolve(0);
    v.src = url;
  });
}

/**
 * One big button for a tenant's phone: take or pick photos, or one short video.
 * The chosen files are kept in a hidden input named `name`, so the form posts them as usual.
 */
export function MediaPicker({ name, labels }: { name: string; labels: { add: string; hint: string; tooLong: string; tooBig: string; remove: string } }) {
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const hidden = useRef<HTMLInputElement>(null);

  function sync(next: Item[]) {
    setItems(next);
    if (hidden.current) {
      const dt = new DataTransfer();
      next.forEach((i) => dt.items.add(i.file));
      hidden.current.files = dt.files;
    }
  }

  async function add(files: FileList | null) {
    setError("");
    const next = [...items];
    for (const file of Array.from(files ?? [])) {
      const video = file.type.startsWith("video/");
      if (!video && !file.type.startsWith("image/")) continue;
      if (file.size > (video ? MAX_VIDEO : MAX_IMAGE)) {
        setError(labels.tooBig);
        continue;
      }
      const url = URL.createObjectURL(file);
      if (video) {
        const secs = await videoSeconds(url);
        if (secs > MAX_SECONDS + 1) {
          setError(labels.tooLong);
          URL.revokeObjectURL(url);
          continue;
        }
        // one video at most: a new one replaces the old
        const old = next.findIndex((i) => i.video);
        if (old >= 0) next.splice(old, 1);
      } else if (next.filter((i) => !i.video).length >= MAX_PHOTOS) {
        continue;
      }
      next.push({ file, url, video });
    }
    sync(next);
  }

  return (
    <div>
      <input ref={hidden} type="file" name={name} multiple className="hidden" tabIndex={-1} aria-hidden="true" />
      <label className={`flex min-h-20 cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-4 text-center text-lg font-semibold ${items.length ? "border-sage-deep bg-sage-tint text-sage-deep" : "border-line bg-white"}`}>
        <input
          type="file"
          accept="image/*,video/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            void add(e.target.files);
            e.target.value = "";
          }}
        />
        <Icon name="camera" size={30} />
        <span>{labels.add}</span>
      </label>
      <p className="hint">{labels.hint}</p>
      {error && <p role="alert" className="mt-1 text-sm text-urgent-ink">{error}</p>}
      {items.length > 0 && (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {items.map((i) => (
            <li key={i.url} className="relative shrink-0">
              {i.video ? (
                <video src={i.url} className="h-20 w-28 rounded-lg bg-slate object-cover" muted playsInline preload="metadata" />
              ) : (
                <img src={i.url} alt="" className="size-20 rounded-lg object-cover" />
              )}
              <button
                type="button"
                onClick={() => sync(items.filter((x) => x !== i))}
                className="absolute end-1 top-1 flex size-6 items-center justify-center rounded-full bg-white/90 text-slate shadow"
                aria-label={labels.remove}
              >
                <Icon name="x" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

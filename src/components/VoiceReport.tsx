"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { analyzeRecording, createRequest, type RecordingResult } from "@/app/actions/tenant";
import { CATEGORIES, type Category } from "@/lib/categories";
import { Icon } from "./Icon";
import { SubmitButton } from "./SubmitButton";

const MAX_SECONDS = 60;
const MIN_SECONDS = 2;
const MAX_VIDEO = 50 * 1024 * 1024;

type Labels = Record<
  | "title" | "sub" | "record" | "video" | "orType" | "recording" | "stop" | "cancel" | "analyzing" | "understood" | "checkHint"
  | "noSpeech" | "whatYouSaid" | "voiceTitle" | "videoTitle" | "again" | "micBlocked" | "failed" | "tooShort" | "urgent" | "tooLong"
  | "tooBig" | "category" | "shortTitle" | "send",
  string
> & { categories: Record<Category, string> };

type State =
  | { step: "idle"; error?: string }
  | { step: "recording"; seconds: number }
  | { step: "analyzing"; previewUrl: string; video: boolean }
  | { step: "review"; previewUrl: string; result: Extract<RecordingResult, { ok: true }> };

function pickAudioType() {
  if (typeof MediaRecorder === "undefined") return "";
  return ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

/** Duration and one still frame (JPEG) of a video, for the AI to look at. */
function videoInfo(url: string) {
  return new Promise<{ seconds: number; frame: Blob | null }>((resolve) => {
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.playsInline = true;
    let seconds = 0;
    const done = (frame: Blob | null) => resolve({ seconds, frame });
    v.onloadedmetadata = () => {
      seconds = v.duration;
      v.currentTime = Math.min(1, (v.duration || 0) / 2);
    };
    v.onseeked = () => {
      const w = Math.min(768, v.videoWidth || 768);
      const h = Math.round(((v.videoHeight || 432) / (v.videoWidth || 768)) * w);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      try {
        c.getContext("2d")?.drawImage(v, 0, 0, w, h);
        c.toBlob((b) => done(b), "image/jpeg", 0.75);
      } catch {
        done(null);
      }
    };
    v.onerror = () => done(null);
    setTimeout(() => done(null), 8000);
    v.src = url;
  });
}

/**
 * The tenant's main action: record a voice note or film a video describing the
 * problem. The recording is uploaded and understood (speech to text, category,
 * title, urgency); the tenant checks the result and sends it in one tap.
 */
export function VoiceReport({ labels, locale }: { labels: Labels; locale: string }) {
  const [state, setState] = useState<State>({ step: "idle" });
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const cancelled = useRef(false);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopTracks() {
    if (timer.current) clearInterval(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }
  useEffect(() => stopTracks, []);

  async function upload(file: File, frame: Blob | null, video: boolean) {
    const previewUrl = URL.createObjectURL(file);
    setState({ step: "analyzing", previewUrl, video });
    const fd = new FormData();
    fd.append("media", file);
    if (frame) fd.append("frame", new File([frame], "frame.jpg", { type: "image/jpeg" }));
    try {
      const result = await analyzeRecording(fd);
      if (!result.ok) throw new Error("upload");
      setState({ step: "review", previewUrl, result });
    } catch {
      URL.revokeObjectURL(previewUrl);
      setState({ step: "idle", error: labels.failed });
    }
  }

  async function startVoice() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setState({ step: "idle", error: labels.micBlocked });
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState({ step: "idle", error: labels.micBlocked });
      return;
    }
    const type = pickAudioType();
    const rec = new MediaRecorder(stream.current, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    cancelled.current = false;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stopTracks();
      if (cancelled.current) return setState({ step: "idle" });
      const secs = (Date.now() - started.current) / 1000;
      if (secs < MIN_SECONDS) return setState({ step: "idle", error: labels.tooShort });
      const mime = (rec.mimeType || type || "audio/webm").split(";")[0];
      const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "weba";
      void upload(new File(chunks, `voice.${ext}`, { type: mime }), null, false);
    };
    recorder.current = rec;
    started.current = Date.now();
    rec.start(1000);
    setState({ step: "recording", seconds: 0 });
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - started.current) / 1000);
      if (s >= MAX_SECONDS) {
        if (rec.state === "recording") rec.stop();
      } else setState({ step: "recording", seconds: s });
    }, 250);
  }

  function stopVoice(cancel = false) {
    cancelled.current = cancel;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function pickVideo(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_VIDEO) return setState({ step: "idle", error: labels.tooBig });
    const url = URL.createObjectURL(file);
    const { seconds, frame } = await videoInfo(url);
    URL.revokeObjectURL(url);
    if (seconds > MAX_SECONDS + 1) return setState({ step: "idle", error: labels.tooLong });
    void upload(file, frame, true);
  }

  function reset() {
    if (state.step === "review" || state.step === "analyzing") URL.revokeObjectURL(state.previewUrl);
    setState({ step: "idle" });
  }

  if (state.step === "review") {
    const { result, previewUrl } = state;
    const a = result.analysis;
    const video = result.kind === "VIDEO";
    const understood = a.by !== "NONE";
    return (
      <form action={createRequest} className="card flex flex-col gap-4 border-2 border-sage-deep">
        <input type="hidden" name="savedMedia" value={result.mediaUrl} />
        <input type="hidden" name="reportedBy" value={result.kind} />
        <div>
          <h2 className="h2">{understood ? labels.understood : labels.category}</h2>
          <p className="mt-1 text-sm text-muted">{understood ? labels.checkHint : labels.noSpeech}</p>
        </div>
        {video ? (
          <video src={previewUrl} controls playsInline className="aspect-video w-full rounded-xl bg-slate" />
        ) : (
          <audio src={previewUrl} controls className="w-full" />
        )}
        <fieldset>
          <legend className="label">{labels.category}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CATEGORIES.map((c) => (
              <label key={c} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-3 has-[:checked]:border-2 has-[:checked]:border-sage-deep has-[:checked]:bg-sage-tint">
                <input type="radio" name="category" value={c} defaultChecked={c === a.category} className="accent-sage-deep" />
                {labels.categories[c]}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="vr-title" className="label">{labels.shortTitle}</label>
          <input
            id="vr-title"
            name="title"
            className="input"
            required
            minLength={3}
            maxLength={120}
            defaultValue={a.title || (video ? labels.videoTitle : labels.voiceTitle)}
          />
        </div>
        {a.transcript && (
          <div>
            <label htmlFor="vr-desc" className="label">{labels.whatYouSaid}</label>
            <textarea id="vr-desc" name="description" rows={3} maxLength={1000} className="input py-2" defaultValue={a.transcript} dir="auto" />
          </div>
        )}
        <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 has-[:checked]:border-2 has-[:checked]:border-urgent-ink has-[:checked]:bg-urgent-bg">
          <input type="checkbox" name="priority" value="URGENT" defaultChecked={a.urgent} className="accent-urgent-ink" />
          {labels.urgent}
        </label>
        <SubmitButton className="btn-primary btn min-h-14 w-full text-lg">{labels.send}</SubmitButton>
        <button type="button" onClick={reset} className="btn-quiet btn">{labels.again}</button>
      </form>
    );
  }

  return (
    <section className="card bg-sage-deep text-white" aria-live="polite" lang={locale}>
      {state.step === "recording" ? (
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <p className="text-lg font-semibold">{labels.recording}</p>
          <p className="text-4xl font-bold tabular-nums" dir="ltr">
            0:{String(state.seconds).padStart(2, "0")} <span className="text-base font-normal text-white/70">/ 1:00</span>
          </p>
          <button
            type="button"
            onClick={() => stopVoice()}
            className="flex size-28 items-center justify-center rounded-full bg-white text-urgent-ink shadow-lg ring-8 ring-white/25 motion-safe:animate-pulse"
            aria-label={labels.stop}
          >
            <Icon name="stop" size={44} />
          </button>
          <p className="font-medium">{labels.stop}</p>
          <button type="button" onClick={() => stopVoice(true)} className="text-sm text-white/85 underline">{labels.cancel}</button>
        </div>
      ) : state.step === "analyzing" ? (
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <span className="size-12 rounded-full border-4 border-white/30 border-t-white motion-safe:animate-spin" aria-hidden="true" />
          <p className="text-lg font-semibold">{labels.analyzing}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-bold">{labels.title}</h2>
            <p className="mt-1 text-sm text-white/85">{labels.sub}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void startVoice()}
              className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl bg-white text-lg font-semibold text-sage-deep shadow-sm hover:bg-sage-tint"
            >
              <Icon name="mic" size={40} />
              {labels.record}
            </button>
            <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl bg-white/15 text-lg font-semibold hover:bg-white/25">
              <input
                type="file"
                accept="video/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => {
                  void pickVideo(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <Icon name="video" size={40} />
              {labels.video}
            </label>
          </div>
          {state.error && <p role="alert" className="rounded-xl bg-white px-3 py-2 text-sm text-urgent-ink">{state.error}</p>}
          <Link href="/tenant/new" className="self-center text-sm font-medium text-white underline underline-offset-4">{labels.orType}</Link>
        </div>
      )}
    </section>
  );
}

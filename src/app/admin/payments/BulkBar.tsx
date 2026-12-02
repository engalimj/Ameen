"use client";
import { useEffect, useRef, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";

export const BULK_FORM = "bulk-bills";

/**
 * Select all / message selected tenants. The bill checkboxes live in each bill
 * card and join this form with form="bulk-bills", so the page stays a server page.
 */
export function BulkBar({
  period,
  total,
  messageAction,
  remindAction,
  labels,
}: {
  period: string;
  total: number;
  messageAction: (f: FormData) => Promise<void>;
  remindAction: (f: FormData) => Promise<void>;
  labels: { selectAll: string; selected: string; title: string; ph: string; send: string; remind: string; hint: string };
}) {
  const [count, setCount] = useState(0);
  const allRef = useRef<HTMLInputElement>(null);
  const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>(`input[type=checkbox][form="${BULK_FORM}"][name=billId]`));

  useEffect(() => {
    const sync = () => {
      const all = boxes();
      const n = all.filter((b) => b.checked).length;
      setCount(n);
      if (allRef.current) {
        allRef.current.checked = n > 0 && n === all.length;
        allRef.current.indeterminate = n > 0 && n < all.length;
      }
    };
    document.addEventListener("change", sync);
    sync();
    return () => document.removeEventListener("change", sync);
  }, []);

  if (!total) return null;
  return (
    <form id={BULK_FORM} action={messageAction} className="card mt-6 flex flex-col gap-3">
      <input type="hidden" name="period" value={period} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h2">{labels.title}</h2>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border-2 border-line px-3 text-sm font-semibold has-[:checked]:border-sage-deep has-[:checked]:bg-sage-tint">
          <input
            ref={allRef}
            type="checkbox"
            className="size-4 accent-sage-deep"
            onChange={(e) => {
              boxes().forEach((b) => (b.checked = e.target.checked));
              setCount(e.target.checked ? boxes().length : 0);
            }}
          />
          {labels.selectAll}
          <span className="font-normal text-muted">({labels.selected.replace("{count}", String(count))})</span>
        </label>
      </div>
      <textarea name="message" rows={2} maxLength={1000} placeholder={labels.ph} className="input py-2" aria-label={labels.title} />
      <p className="text-xs text-muted">{labels.hint}</p>
      <div className="flex flex-wrap gap-2">
        <SubmitButton className="btn-primary btn">{labels.send}</SubmitButton>
        <button formAction={remindAction} className="btn-secondary btn" disabled={!count}>
          {labels.remind}
        </button>
      </div>
    </form>
  );
}

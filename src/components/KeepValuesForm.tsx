"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";

export type FormProblem = { error?: string; who?: string };

/**
 * A form for a server action that returns a problem instead of redirecting.
 * What was typed stays in the boxes, and the problem shows at the top of the
 * form, scrolled into view, so it is never missed on a phone.
 */
export function KeepValuesForm({
  action,
  messages,
  submitLabel,
  className,
  children,
}: {
  action: (prev: FormProblem, formData: FormData) => Promise<FormProblem>;
  /** Text for each error code; "{who}" is replaced with the name the action returns. */
  messages: Record<string, string>;
  submitLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const alertRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state.error) alertRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [state]);
  return (
    <form
      className={className}
      noValidate
      onSubmit={(e) => {
        // Submitting by hand keeps the typed values: a plain form action would clear them.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {state.error && (
        <p ref={alertRef} role="alert" className="rounded-xl bg-urgent-bg px-4 py-3 text-urgent-ink sm:col-span-2">
          {(messages[state.error] ?? messages.default ?? "").replace("{who}", state.who ?? "")}
        </p>
      )}
      {children}
      <button className="btn-primary btn sm:col-span-2" disabled={pending} aria-busy={pending}>
        {submitLabel}
      </button>
    </form>
  );
}

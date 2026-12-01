import type { Dict } from "@/i18n";

/** The two monthly plans and what each includes. Price up front filters out leads it doesn't fit. */
export function PlanCard({ L }: { L: Dict["landing"] }) {
  return (
    <section aria-labelledby="plan-title" className="mt-6">
      <h2 id="plan-title" className="font-semibold">{L.planTitle}</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {L.plans.map((plan, i) => {
          const full = i === L.plans.length - 1;
          return (
            <div
              key={plan.name}
              className={`rounded-[20px] p-5 ${full ? "bg-sage-deep text-white" : "border border-line/70 bg-white"}`}
            >
              <h3 className={`text-sm font-semibold ${full ? "text-white/80" : "text-sage-deep"}`}>{plan.name}</h3>
              <p className={`text-2xl font-bold ${full ? "text-white" : "text-sage-deep"}`}>{plan.price}</p>
              <p className={`text-sm ${full ? "text-white/80" : "text-muted"}`}>{plan.per}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {plan.incl.map((x) => (
                  <li key={x} className="flex items-start gap-2 text-[15px]">
                    <svg className={`mt-1 shrink-0 ${full ? "text-white" : "text-sage-deep"}`} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-muted">{L.planNote}</p>
    </section>
  );
}

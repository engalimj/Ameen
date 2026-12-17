import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n";
import { BackLink, Empty, PageHeader } from "@/components/PortalShell";
import { Icon } from "@/components/Icon";
import { Chip } from "@/components/StatusChip";
import { SubmitButton } from "@/components/SubmitButton";
import { simulateAction, staffReplyAction } from "@/app/actions/whatsapp";

// The WhatsApp agent's conversations, and a simulator that sends a message as
// any phone through the same code as a real WhatsApp message.

const CHIP: Record<string, string> = { OPEN: "NEW", CLARIFYING: "DUE", QUOTED: "NEEDS_APPROVAL", CONFIRMED: "COMPLETED", DECLINED: "SCHEDULED", HANDOFF: "URGENT", CLOSED: "SCHEDULED" };

/** WhatsApp's *bold* markers, shown as bold. */
function Body({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*)/g);
  return (
    <p dir="auto" className="whitespace-pre-line [overflow-wrap:anywhere]">
      {parts.map((p, i) => (p.startsWith("*") && p.endsWith("*") && p.length > 2 ? <strong key={i}>{p.slice(1, -1)}</strong> : p))}
    </p>
  );
}

export default async function WhatsApp({ searchParams }: { searchParams: Promise<{ c?: string; phone?: string; error?: string }> }) {
  await requireRole("ADMIN");
  const { t, fmtDateTime } = await getI18n();
  const sp = await searchParams;
  const [conversations, tenants] = await Promise.all([
    db.conversation.findMany({ orderBy: { updatedAt: "desc" }, take: 30, include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } } }),
    db.user.findMany({ where: { role: "TENANT", active: true, unitId: { not: null } }, include: { unit: { include: { site: true } } }, orderBy: { name: "asc" } }),
  ]);
  const current = sp.c ? await db.conversation.findUnique({ where: { id: sp.c }, include: { messages: { orderBy: { createdAt: "asc" } } } }) : null;
  const phone = sp.phone ?? current?.phone ?? tenants[0]?.phone ?? "";
  const names = new Map(tenants.map((u) => [u.phone, u.name]));
  const job = current?.jobId ? await db.job.findUnique({ where: { id: current.jobId } }) : null;
  const live = (process.env.MESSAGING_MODE ?? "console") !== "console" && !!process.env.WHATSAPP_TOKEN;

  return (
    <>
      <BackLink href="/admin/settings" label={t("nav.settings")} />
      <PageHeader title={t("wa.title")} sub={t("wa.sub")} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section aria-labelledby="wa-list" className={`min-w-0 flex-col gap-2 ${current ? "hidden lg:flex" : "flex"}`}>
          <h2 id="wa-list" className="h2">{t("wa.conversations")}</h2>
          {conversations.length === 0 ? (
            <Empty text={t("wa.empty")} />
          ) : (
            <ul className="flex flex-col gap-2">
              {conversations.map((c) => (
                <li key={c.id}>
                  <Link href={`/admin/whatsapp?c=${c.id}`} className={`card block transition-colors hover:bg-sage-tint/40 ${c.id === current?.id ? "ring-2 ring-sage-deep" : ""}`}>
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{names.get(c.phone) ?? <span dir="ltr">{c.phone}</span>}</span>
                      <Chip kind={CHIP[c.status] ?? "NEW"} label={t(`wa.status.${c.status}` as never)} />
                    </span>
                    <span className="mt-1 line-clamp-2 block break-all text-sm text-muted [overflow-wrap:anywhere]">{c.messages[0]?.body || "…"}</span>
                    <span className="mt-1 block text-xs text-muted">{fmtDateTime(c.updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="wa-chat" className="flex min-w-0 flex-col gap-3">
          {current && (
            <Link href="/admin/whatsapp" className="inline-flex items-center gap-1 text-sm text-sage-deep lg:hidden">
              <Icon name="back" size={18} />
              {t("wa.allConversations")}
            </Link>
          )}
          <h2 id="wa-chat" className="h2 [overflow-wrap:anywhere]">
            {current ? (names.get(current.phone) ?? <span dir="ltr">{current.phone}</span>) : t("wa.simulator")}
          </h2>
          {current && (
            <div className="card flex flex-col gap-3 bg-ivory">
              {current.messages.map((m) => {
                const out = m.direction === "OUT";
                const buttons = m.buttons ? (JSON.parse(m.buttons) as { id: string; title: string }[]) : [];
                return (
                  <div key={m.id} className={`flex flex-col ${out ? "items-end" : "items-start"}`}>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${out ? "bg-sage-tint" : "bg-white border border-line"}`}>
                      {m.mediaUrl && /\.(jpg|png|webp)$/.test(m.mediaUrl) && (
                        <img src={m.mediaUrl} alt="" className="mb-2 max-h-56 max-w-full rounded-lg" />
                      )}
                      {m.mediaUrl && /\.(m4a|weba|ogg|mp3|aac|wav)$/.test(m.mediaUrl) && <audio src={m.mediaUrl} controls className="mb-2 w-full max-w-60" />}
                      {m.mediaUrl && /\.(mp4|mov|webm|3gp)$/.test(m.mediaUrl) && <video src={m.mediaUrl} controls className="mb-2 max-h-56 max-w-full rounded-lg" />}
                      {m.kind === "BUTTON_REPLY" ? <p className="font-semibold">↩ {m.body}</p> : m.body && <Body text={m.body} />}
                    </div>
                    {buttons.length > 0 && (
                      <form action={simulateAction} className="mt-1 flex max-w-[85%] flex-wrap justify-end gap-2">
                        <input type="hidden" name="phone" value={current.phone} />
                        {buttons.map((b) => (
                          <SubmitButton key={b.id} className="btn-secondary btn min-h-9 text-sm" name="button" value={`${b.id}|${b.title}`}>
                            {b.title}
                          </SubmitButton>
                        ))}
                      </form>
                    )}
                    <span className="mt-0.5 text-[11px] text-muted">{fmtDateTime(m.createdAt)}</span>
                  </div>
                );
              })}
              {job && (
                <Link href={`/admin/jobs/${job.id}`} className="self-center text-sm font-semibold text-sage-deep">
                  {t("wa.openJob", { number: job.number })}
                </Link>
              )}
            </div>
          )}

          {current?.status === "HANDOFF" && (
            <form action={staffReplyAction} className="card flex flex-col gap-2">
              <input type="hidden" name="conversationId" value={current.id} />
              <label htmlFor="staff-text" className="font-semibold">{t("wa.staffReply")}</label>
              <textarea id="staff-text" name="text" rows={2} className="input" required />
              <SubmitButton>{t("wa.send")}</SubmitButton>
            </form>
          )}

          <form action={simulateAction} className="card flex flex-col gap-3">
            <div>
              <p className="font-semibold">{t("wa.simulator")}</p>
              <p className="text-sm text-muted">{live ? t("wa.simLive") : t("wa.simConsole")}</p>
            </div>
            <label className="flex flex-col gap-1 text-sm">
              {t("wa.from")}
              <select name="phone" defaultValue={phone} className="input w-full min-w-0">
                {tenants.map((u) => (
                  <option key={u.id} value={u.phone}>
                    {u.name} · {u.unit?.label} · {u.unit?.site.name} ({u.phone})
                  </option>
                ))}
              </select>
            </label>
            {sp.error === "phone" && <p className="text-sm text-urgent-ink">{t("wa.badPhone")}</p>}
            <label className="flex flex-col gap-1 text-sm">
              {t("wa.message")}
              <textarea name="text" rows={2} className="input" placeholder={t("wa.messageHint")} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {t("wa.file")}
              <input type="file" name="file" accept="image/*,audio/*,video/*" className="text-sm" />
            </label>
            <SubmitButton>{t("wa.send")}</SubmitButton>
            <p className="text-xs text-muted">{t("wa.wait")}</p>
          </form>
        </section>
      </div>
    </>
  );
}

import { getTranslations } from "next-intl/server";
import { OFFICER_ONLY_EVENTS, REJECT_REASON_LABELS, type EventDto, type EventType } from "@kya/shared";
import { currentLocale } from "@/i18n/request";
import { dateTime, money } from "@/lib/format";

const DOT: Partial<Record<EventType, string>> = {
  SENT_BACK: "bg-amber-500",
  REJECTED: "bg-red-600",
  SLA_CANCELLED: "bg-red-600",
  PRESANCTION_LAPSED: "bg-red-600",
  FUND_DISBURSED: "bg-brand-600",
  PAYMENT_APPROVED: "bg-brand-600",
  PRESANCTION_ISSUED: "bg-brand-600",
  AI_SUGGESTION_READY: "bg-violet-500",
  AI_SUGGESTION_FAILED: "bg-violet-300",
};

/** B11 history timeline: oldest first, Marathi label, time, actor, reason, document versions. */
export async function Timeline({ events, viewer }: { events: EventDto[]; viewer: "FARMER" | "OFFICER" }) {
  const t = await getTranslations();
  const locale = await currentLocale();
  const visible = (viewer === "FARMER" ? events.filter((e) => !OFFICER_ONLY_EVENTS.includes(e.type)) : events)
    .slice()
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  const actor = (e: EventDto) => {
    if (viewer === "FARMER") return e.actorRole === "FARMER" ? t("actor.self") : t(`actor.${e.actorRole}`);
    return e.actorName ? `${e.actorName} (${t(`actor.${e.actorRole}`)})` : t(`actor.${e.actorRole}`);
  };

  return (
    <ol className="flex flex-col gap-0">
      {visible.map((e, i) => {
        const d = e.data ?? {};
        const docs = d.documents ?? (d.documentKind ? [{ kind: d.documentKind, version: d.documentVersion ?? 1 }] : []);
        const suggested = d.aiSuggestedAction && t.has(`suggested.${d.aiSuggestedAction}`) ? t(`suggested.${d.aiSuggestedAction}`) : null;
        return (
          <li key={e.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={`h-3 w-3 shrink-0 rounded-full ${DOT[e.type] ?? "bg-sky-600"}`} style={{ transform: "translateY(0.45rem)" }} />
              {i < visible.length - 1 ? <span className="w-0.5 flex-1 bg-stone-200" /> : null}
            </div>
            <div className="flex flex-1 flex-col gap-1 py-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{t(`event.${e.type}`)}</span>
                <span className="text-sm text-stone-500">
                  {dateTime(e.at, locale)} · {actor(e)}
                </span>
              </div>
              {docs.length > 0 ? (
                <span className="text-sm text-stone-600">{docs.map((x) => `${t(`doc.${x.kind}`)} v${x.version}`).join(", ")}</span>
              ) : null}
              {e.type === "PRESANCTION_ISSUED" && d.presanctionNo ? (
                <span className="text-sm text-stone-600">
                  {d.presanctionNo}
                  {d.amount ? ` · ${money(d.amount)}` : ""}
                </span>
              ) : null}
              {(e.type === "FUND_DISBURSED" || e.type === "PAYMENT_APPROVED") && d.amount ? <span className="text-sm text-stone-600">{money(d.amount)}</span> : null}
              {e.type === "WAITLISTED" && d.waitlistPosition ? <span className="text-sm text-stone-600">#{d.waitlistPosition}</span> : null}
              {d.rejectCode ? <span className="text-sm font-semibold text-red-800">{REJECT_REASON_LABELS[d.rejectCode][locale]}</span> : null}
              {e.reasonMr ? <blockquote className="rounded-lg border-l-4 border-amber-400 bg-amber-50 px-3 py-1 text-sm">“{e.reasonMr}”</blockquote> : null}
              {d.noteMr ? <span className="text-sm text-stone-600">✎ {d.noteMr}</span> : null}
              {viewer === "OFFICER" && (e.type === "AI_SUGGESTION_READY" || e.type === "AI_SUGGESTION_FAILED") ? (
                <span className="text-sm text-violet-800">
                  {suggested ? t("timeline.aiSuggestion", { action: suggested }) : t("ai.failed")}
                  {d.aiSummaryMr ? ` · ${d.aiSummaryMr}` : ""}
                </span>
              ) : null}
              {viewer === "OFFICER" && d.aiDisposition ? (
                <span className="text-sm text-violet-800">
                  {suggested ? `${t("timeline.aiSuggestion", { action: suggested })} · ` : ""}
                  {t("timeline.officerDid", { disposition: t(`disposition.${d.aiDisposition}`) })}
                </span>
              ) : null}
              <div aria-hidden className="h-2" />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

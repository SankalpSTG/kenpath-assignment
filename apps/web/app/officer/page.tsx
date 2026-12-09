import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { QUEUE_TABS, VILLAGES, type QueueTab } from "@kya/shared";
import { FlagChips } from "@/components/FlagChips";
import { Countdown } from "@/components/Countdown";
import { PageShell, buttonClass, inputClass } from "@/components/ui";
import { currentLocale } from "@/i18n/request";
import { getMe, getOfficerCounts, getOfficerQueue } from "@/lib/api";
import { villageLabel } from "@kya/shared";

function isTab(v: string | undefined): v is QueueTab {
  return !!v && (QUEUE_TABS as readonly string[]).includes(v);
}

export default async function OfficerQueue({ searchParams }: { searchParams: Promise<{ tab?: string; village?: string; q?: string }> }) {
  const sp = await searchParams;
  const tab: QueueTab = isTab(sp.tab) ? sp.tab : "DOCUMENT_SCRUTINY";
  const village = sp.village && VILLAGES.some((v) => v.code === sp.village) ? sp.village : undefined;
  const q = sp.q?.trim().slice(0, 80) || undefined;
  const [me, counts, rows] = await Promise.all([getMe(), getOfficerCounts(), getOfficerQueue(tab, village, q)]);
  const t = await getTranslations();
  const locale = await currentLocale();
  const myVillages = me.role === "OFFICER" ? VILLAGES.filter((v) => me.officer.villages.includes(v.code)) : VILLAGES;
  const target = tab === "WAITING_ON_FARMER" ? null : counts.stepTargetDays[tab];
  const waiting = tab === "WAITING_ON_FARMER";

  const href = (nextTab: QueueTab) => {
    const p = new URLSearchParams({ tab: nextTab });
    if (village) p.set("village", village);
    if (q) p.set("q", q);
    return `/officer?${p.toString()}`;
  };

  return (
    <PageShell>
      <h1 className="text-2xl font-bold text-brand-800">{t("queue.title")}</h1>

      <nav className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label={t("queue.title")}>
        {QUEUE_TABS.map((k) => {
          const active = k === tab;
          const c = counts[k];
          const sub =
            k === "WAITING_ON_FARMER"
              ? counts.WAITING_ON_FARMER.dueSoon > 0
                ? t("queue.dueSoonCount", { count: counts.WAITING_ON_FARMER.dueSoon })
                : null
              : counts[k].flagged > 0
                ? t("queue.flaggedCount", { count: counts[k].flagged })
                : null;
          return (
            <Link
              key={k}
              href={href(k)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-20 flex-col justify-between gap-1 rounded-xl border px-3 py-3 ${active ? "border-brand-600 bg-brand-600 text-white shadow" : k === "WAITING_ON_FARMER" ? "border-stone-200 bg-stone-50 hover:bg-stone-100" : "border-stone-200 bg-white hover:bg-brand-50"}`}
            >
              <span className="text-sm font-semibold">{t(`queue.tab.${k}`)}</span>
              <span className="flex flex-wrap items-baseline gap-2">
                <span className="text-3xl font-bold">{c.total}</span>
                {sub ? (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${active ? "bg-white text-brand-800" : "bg-amber-100 text-amber-900"}`}>{sub}</span>
                ) : null}
              </span>
            </Link>
          );
        })}
      </nav>

      <form className="flex flex-col gap-2 sm:flex-row sm:items-end" action="/officer" method="get">
        <input type="hidden" name="tab" value={tab} />
        <label className="flex flex-col gap-1 sm:w-48">
          <span className="text-sm font-semibold text-stone-700">{t("queue.village")}</span>
          <select name="village" defaultValue={village ?? ""} className={inputClass}>
            <option value="">{t("common.all")}</option>
            {myVillages.map((v) => (
              <option key={v.code} value={v.code}>
                {v[locale]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-1 flex-col gap-1">
          <span className="text-sm font-semibold text-stone-700">{t("common.search")}</span>
          <input name="q" defaultValue={q ?? ""} placeholder={t("queue.searchPlaceholder")} className={inputClass} />
        </label>
        <button type="submit" className={buttonClass("secondary")}>
          {t("common.search")}
        </button>
      </form>

      <p className="text-sm text-stone-600">{waiting ? t("queue.readOnly") : t("queue.orderNote")}</p>

      {rows.length === 0 ? <p className="rounded-xl border border-stone-200 bg-white px-4 py-6 text-center text-stone-600">{t("queue.empty")}</p> : null}

      {/* Desktop table */}
      {rows.length > 0 ? (
        <div className="hidden overflow-hidden rounded-xl border border-stone-200 bg-white md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-stone-600">
              <tr>
                <th className="px-3 py-2 font-semibold">{t("queue.col.farmer")}</th>
                <th className="px-3 py-2 font-semibold">{t("queue.col.machine")}</th>
                <th className="px-3 py-2 font-semibold">{t("queue.col.why")}</th>
                <th className="px-3 py-2 font-semibold">{waiting ? t("queue.col.due") : t("queue.col.ai")}</th>
                <th className="px-3 py-2 font-semibold">{t("queue.col.waiting")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-stone-100 hover:bg-brand-50">
                  <td className="px-3 py-3">
                    <Link href={`/officer/applications/${r.id}`} className="flex flex-col font-semibold text-stone-900 hover:underline">
                      <span>
                        {r.farmerName} · {villageLabel(r.village, locale)}
                      </span>
                      <span className="font-mono text-xs font-normal text-stone-500">
                        {r.appNo} · {r.farmerMobile}
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-3">{locale === "mr" ? r.componentLabelMr : r.componentLabelEn}</td>
                  <td className="px-3 py-3">
                    <FlagChips flags={r.flags} daysInStep={r.daysInStep} target={target} />
                  </td>
                  <td className="px-3 py-3 text-stone-700">
                    {waiting ? (r.dueAt ? <Countdown dueAt={r.dueAt} /> : "—") : r.aiSummaryMr ?? <span className="text-stone-400">{t("queue.aiPending")}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold">{t("common.days", { count: r.daysInStep })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* Phone list */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/officer/applications/${r.id}`} className="flex flex-col gap-1 rounded-xl border border-stone-200 bg-white px-3 py-3 active:bg-brand-50">
              <span className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">
                  {r.farmerName} · {villageLabel(r.village, locale)}
                </span>
                <span className="text-sm font-semibold text-stone-600">{t("common.days", { count: r.daysInStep })}</span>
              </span>
              <span className="text-sm text-stone-600">
                {locale === "mr" ? r.componentLabelMr : r.componentLabelEn} · <span className="font-mono">{r.appNo}</span> ·{" "}
                <span className="font-mono">{r.farmerMobile}</span>
              </span>
              <FlagChips flags={r.flags} daysInStep={r.daysInStep} target={target} />
              {waiting ? (
                r.dueAt ? <Countdown dueAt={r.dueAt} /> : null
              ) : (
                <span className="text-sm text-stone-700">{r.aiSummaryMr ?? <span className="text-stone-400">{t("queue.aiPending")}</span>}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}

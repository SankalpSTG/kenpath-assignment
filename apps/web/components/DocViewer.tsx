"use client";

import { useEffect, useState } from "react";
import { useAtom } from "jotai";
import { useTranslations } from "next-intl";
import type { DocumentDto, DocumentKind } from "@kya/shared";
import { documentUrl } from "@/actions/applications";
import { viewerKindAtom } from "@/state/atoms";
import { buttonClass } from "./ui";

type Loaded = { state: "idle" } | { state: "loading" } | { state: "error" } | { state: "ready"; url: string; mimeType: string };

function useDocUrl(documentId: string | null): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({ state: "idle" });
  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;
    setLoaded({ state: "loading" });
    void documentUrl(documentId).then((r) => {
      if (cancelled) return;
      setLoaded(r.ok ? { state: "ready", url: r.data.url, mimeType: r.data.mimeType } : { state: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [documentId]);
  return loaded;
}

function Viewport({ loaded, tall, documentId }: { loaded: Loaded; tall?: boolean; documentId: string | null }) {
  const t = useTranslations("viewer");
  const tc = useTranslations("common");
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  if (loaded.state === "loading" || loaded.state === "idle") {
    return <div className={`flex items-center justify-center rounded-lg bg-stone-100 ${tall ? "h-[70vh]" : "h-80"} animate-pulse`}>{tc("loading")}</div>;
  }
  if (loaded.state === "error") return <div className="rounded-lg bg-red-50 px-3 py-3 text-red-800">{t("loadFailed")}</div>;
  const pdf = loaded.mimeType === "application/pdf";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {!pdf ? (
          <>
            <button type="button" className={buttonClass("secondary", "min-h-9 px-3")} onClick={() => setZoom((z) => Math.min(4, z + 0.5))} aria-label={t("zoomIn")}>
              ＋
            </button>
            <button type="button" className={buttonClass("secondary", "min-h-9 px-3")} onClick={() => setZoom((z) => Math.max(0.5, z - 0.5))} aria-label={t("zoomOut")}>
              －
            </button>
            <button type="button" className={buttonClass("secondary", "min-h-9 px-3")} onClick={() => setRot((r) => (r + 90) % 360)} aria-label={t("rotate")}>
              ⟳
            </button>
          </>
        ) : null}
        <a href={documentId ? `/files/doc/${documentId}` : loaded.url} target="_blank" rel="noreferrer" className={buttonClass("ghost", "min-h-9 px-3")}>
          {t("openNew")} ↗
        </a>
      </div>
      {pdf ? (
        <iframe src={loaded.url} title="document" className={`w-full rounded-lg border border-stone-200 bg-white ${tall ? "h-[70vh]" : "h-[32rem]"}`} />
      ) : (
        <div className={`overflow-auto rounded-lg border border-stone-200 bg-stone-100 ${tall ? "h-[70vh]" : "h-[32rem]"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={loaded.url}
            alt=""
            className="origin-top-left transition-transform"
            style={{ transform: `scale(${zoom}) rotate(${rot}deg)`, maxWidth: zoom === 1 && rot === 0 ? "100%" : "none" }}
          />
        </div>
      )}
    </div>
  );
}

/** Small "पहा" link that opens a single document in a modal viewer. */
export function DocLink({ documentId, label }: { documentId: string; mimeType?: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="font-semibold text-brand-700 underline cursor-pointer" onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? <DocModal documentId={documentId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function DocModal({ documentId, onClose }: { documentId: string; onClose: () => void }) {
  const tc = useTranslations("common");
  const loaded = useDocUrl(documentId);
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-2 py-2" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-4xl flex-col gap-2 overflow-auto rounded-xl bg-white px-3 py-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-end">
          <button type="button" className={buttonClass("secondary", "min-h-9")} onClick={onClose}>
            ✕ {tc("close")}
          </button>
        </div>
        <Viewport loaded={loaded} tall documentId={documentId} />
      </div>
    </div>
  );
}

/** Tabbed document viewer for an application's active documents (with older versions listed). */
export function DocViewer({ applicationId, documents }: { applicationId: string; documents: DocumentDto[] }) {
  const td = useTranslations("doc");
  const tv = useTranslations("viewer");
  const tc = useTranslations("common");
  const [kindMap, setKindMap] = useAtom(viewerKindAtom);
  const active = documents.filter((d) => d.state === "UPLOADED" && !d.supersededAt && d.kind !== "INSPECTION_PHOTO");
  const photos = documents.filter((d) => d.state === "UPLOADED" && !d.supersededAt && d.kind === "INSPECTION_PHOTO");
  const tabs: DocumentDto[] = [...active, ...photos];
  const wantedKind = kindMap[applicationId];
  const [selectedId, setSelectedId] = useState<string | null>(tabs[0]?.id ?? null);

  useEffect(() => {
    if (!wantedKind) return;
    const d = tabs.find((x) => x.kind === wantedKind);
    if (d) setSelectedId(d.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedKind]);

  const selected = tabs.find((d) => d.id === selectedId) ?? tabs[0] ?? null;
  const loaded = useDocUrl(selected?.id ?? null);
  const older = documents.filter((d) => d.supersededAt && d.kind === selected?.kind);

  if (tabs.length === 0) return <p className="rounded-lg bg-stone-100 px-3 py-3 text-stone-600">{tv("noDocs")}</p>;

  return (
    <div className="flex flex-col gap-3" id={`viewer-${applicationId}`}>
      <div role="tablist" className="flex flex-wrap gap-2">
        {tabs.map((d, i) => (
          <button
            key={d.id}
            role="tab"
            type="button"
            aria-selected={d.id === selected?.id}
            onClick={() => {
              setSelectedId(d.id);
              setKindMap((m) => ({ ...m, [applicationId]: d.kind as DocumentKind }));
            }}
            className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-semibold cursor-pointer ${d.id === selected?.id ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"}`}
          >
            {td(d.kind)}
            {d.kind === "INSPECTION_PHOTO" ? ` ${i - active.length + 1}` : ` v${d.version}`}
          </button>
        ))}
      </div>
      {selected ? <Viewport key={selected.id} loaded={loaded} documentId={selected.id} /> : null}
      {older.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm text-stone-600">
          {older.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2">
              <span>
                {td(d.kind)} · {tc("version", { version: d.version })} · {d.fileName}
              </span>
              <DocLink documentId={d.id} label={tc("view")} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

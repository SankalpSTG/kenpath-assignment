import { atom } from "jotai";
import type { AiSuggestionDto, DocumentKind } from "@kya/shared";

/** Upload progress per `${applicationId}:${kind}` (0–100). Presence means an upload is in flight. */
export const uploadProgressAtom = atom<Record<string, number>>({});

/** Which document the in-page viewer shows, per application (AI evidence links set this). */
export const viewerKindAtom = atom<Record<string, DocumentKind>>({});

/** Latest AI suggestion fetched on this page, per `${applicationId}:${slot}`. */
export const aiSuggestionAtom = atom<Record<string, AiSuggestionDto>>({});

/**
 * The newer of the client-cached suggestion and the one the server just rendered. The cache outlives
 * page navigation, so after the file changed (resubmitted, re-run elsewhere) the server copy must win.
 */
export function newerSuggestion(cached: AiSuggestionDto | undefined, server: AiSuggestionDto | null | undefined): AiSuggestionDto | null {
  if (!cached) return server ?? null;
  if (!server) return cached;
  return server.createdAt > cached.createdAt ? server : cached;
}

/** Which officer action dialog is open (null = none). */
export const openDialogAtom = atom<string | null>(null);

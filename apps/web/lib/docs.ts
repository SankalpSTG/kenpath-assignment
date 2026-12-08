import type { DocumentDto, DocumentKind } from "@kya/shared";

export function activeDoc(docs: DocumentDto[], kind: DocumentKind): DocumentDto | null {
  return docs.find((d) => d.kind === kind && d.state === "UPLOADED" && !d.supersededAt) ?? null;
}

export function uploadedAfter(doc: DocumentDto | null, iso: string | null | undefined): boolean {
  if (!doc || !doc.uploadedAt) return false;
  if (!iso) return true;
  return new Date(doc.uploadedAt).getTime() > new Date(iso).getTime();
}

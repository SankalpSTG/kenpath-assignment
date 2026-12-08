import "server-only";
import type {
  AppCardDto,
  ApplicationDetailDto,
  ComponentDto,
  EventDto,
  MeDto,
  OfficerCountsDto,
  QueueRowDto,
  QueueTab,
} from "@kya/shared";
import { apiCall, apiLoad } from "./client";

export { apiCall, apiLoad, ApiError, sessionFromSetCookie } from "./client";
export type { ApiResult } from "./client";

/** Current user, or null when signed out / session invalid. */
export async function getMeOptional(): Promise<MeDto | null> {
  const r = await apiCall<MeDto>("GET", "/me", undefined, 10_000);
  return r.ok ? r.data : null;
}

export const getMe = (): Promise<MeDto> => apiLoad<MeDto>("/me");
export const getMyApplications = (): Promise<AppCardDto[]> => apiLoad<AppCardDto[]>("/applications/mine");
export const getComponents = (): Promise<ComponentDto[]> => apiLoad<ComponentDto[]>("/master/components");
export const getApplication = (id: string): Promise<ApplicationDetailDto> =>
  apiLoad<ApplicationDetailDto>(`/applications/${encodeURIComponent(id)}`);
export const getEvents = (id: string): Promise<EventDto[]> => apiLoad<EventDto[]>(`/applications/${encodeURIComponent(id)}/events`);
export const getOfficerCounts = (): Promise<OfficerCountsDto> => apiLoad<OfficerCountsDto>("/officer/counts");

export function getOfficerQueue(tab: QueueTab, village?: string, q?: string): Promise<QueueRowDto[]> {
  const p = new URLSearchParams({ tab });
  if (village) p.set("village", village);
  if (q) p.set("q", q);
  return apiLoad<QueueRowDto[]>(`/officer/queue?${p.toString()}`);
}

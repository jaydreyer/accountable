/** TanStack Query hooks per resource. After any change, everything but the stages is refetched. */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, fetchAll } from "../lib/api";
import type { Activity, Contact, DashboardMetrics, Deal, DeletionPreview, Organization } from "./types";

export function invalidateRecords(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "stages" });
}

export const useOrganizations = () =>
  useQuery({ queryKey: ["organizations"], queryFn: () => fetchAll<Organization>("/organizations") });

export const useOrganization = (id: string | undefined) =>
  useQuery({ queryKey: ["organization", id], queryFn: () => api<Organization>(`/organizations/${id}`), enabled: !!id, retry: false });

export const useContacts = (organizationId?: string) =>
  useQuery({
    queryKey: ["contacts", organizationId ?? "all"],
    queryFn: () => fetchAll<Contact>(organizationId ? `/contacts?organization_id=${organizationId}` : "/contacts"),
  });

export const useContact = (id: string | undefined) =>
  useQuery({ queryKey: ["contact", id], queryFn: () => api<Contact>(`/contacts/${id}`), enabled: !!id, retry: false });

export const DEALS_KEY = ["deals", "all"] as const;

export const useDeals = () => useQuery({ queryKey: DEALS_KEY, queryFn: () => fetchAll<Deal>("/deals") });

export const useDealsWhere = (filter: string) =>
  useQuery({ queryKey: ["deals", filter], queryFn: () => fetchAll<Deal>(`/deals?${filter}`) });

export const useDeal = (id: string | undefined) =>
  useQuery({ queryKey: ["deal", id], queryFn: () => api<Deal>(`/deals/${id}`), enabled: !!id, retry: false });

export const useActivities = (filter: string) =>
  useQuery({ queryKey: ["activities", filter], queryFn: () => fetchAll<Activity>(`/activities?${filter}`) });

export const useDashboardMetrics = (today: string) =>
  useQuery({ queryKey: ["dashboard", today], queryFn: () => api<DashboardMetrics>(`/dashboard_metrics?today=${today}`) });

export const useDeletionPreview = (type: string, id: string | null) =>
  useQuery({
    queryKey: ["deletion_preview", type, id],
    queryFn: () => api<DeletionPreview>(`/deletion_previews/${type}/${id}`),
    enabled: !!id,
    gcTime: 0,
    staleTime: 0,
  });

type Path = "organizations" | "contacts" | "deals" | "activities";

/** Create (no id) or update (id) a record, then refetch. */
export function useSave<T>(path: Path) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: unknown }) =>
      id ? api<T>(`/${path}/${id}`, { method: "PATCH", body }) : api<T>(`/${path}`, { method: "POST", body }),
    onSuccess: () => invalidateRecords(queryClient),
  });
}

/** Delete a record, then refetch everything except queries about the deleted record itself. */
export function useDelete(path: Path) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/${path}/${id}`, { method: "DELETE" }),
    onSuccess: (_result, id) => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey.includes(id) });
      return queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== "stages" && !query.queryKey.includes(id),
      });
    },
  });
}

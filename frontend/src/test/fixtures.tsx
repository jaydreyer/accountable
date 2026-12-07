/** Shared test data and wrappers. The stages mirror what GET /stages returns. */
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { StagesTestProvider } from "../api/stages";
import { ToastProvider } from "../components/Toast";
import type { Activity, Contact, Deal, Organization, Stage } from "../api/types";

export const STAGES: Stage[] = [
  { id: "new", label: "New", default_probability: 10, is_open: true },
  { id: "qualified", label: "Qualified", default_probability: 25, is_open: true },
  { id: "proposal", label: "Proposal", default_probability: 50, is_open: true },
  { id: "negotiation", label: "Negotiation", default_probability: 75, is_open: true },
  { id: "won", label: "Won", default_probability: 100, is_open: false },
  { id: "lost", label: "Lost", default_probability: 0, is_open: false },
];

const usd = (amount: number) => ({ amount, currency: "USD" as const });

export function makeDeal(overrides: Partial<Deal> = {}): Deal {
  const value = overrides.value ?? usd(1_000_000);
  const probability = overrides.probability ?? 25;
  return {
    id: "deal_1",
    name: "Fleet telematics pilot",
    organization_id: "org_1",
    organization_name: "Northwind Freight",
    main_contact_id: "con_1",
    main_contact_name: "Ada Brooks",
    main_contact_in_organization: true,
    stage: "qualified",
    value,
    probability,
    expected_revenue: usd(Math.round((value.amount * probability) / 100)),
    close_date: "2027-01-15",
    position: 1,
    stage_changed_at: "2026-11-01T10:00:00Z",
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-11-01T10:00:00Z",
    ...overrides,
  };
}

export function makeOrg(overrides: Partial<Organization> = {}): Organization {
  return {
    id: "org_1",
    name: "Northwind Freight",
    website: null,
    industry: "Logistics",
    notes: null,
    contact_count: 0,
    deal_count: 0,
    open_deal_count: 0,
    open_value: usd(0),
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-10-01T10:00:00Z",
    ...overrides,
  };
}

export function makeContact(overrides: Partial<Contact> = {}): Contact {
  const first = overrides.first_name ?? "Ada";
  const last = overrides.last_name ?? "Brooks";
  return {
    id: "con_1",
    first_name: first,
    last_name: last,
    full_name: `${first} ${last}`,
    email: null,
    phone: null,
    job_title: null,
    organization_id: "org_1",
    organization_name: "Northwind Freight",
    status: "lead",
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-10-01T10:00:00Z",
    ...overrides,
  };
}

export function makeActivity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: "act_1",
    type: "note",
    contact_id: "con_1",
    contact_name: "Ada Brooks",
    deal_id: null,
    deal_name: null,
    description: "Spoke about the pilot",
    occurred_at: "2026-12-01T15:30:00Z",
    follow_up_date: null,
    is_follow_up_done: false,
    from_stage: null,
    to_stage: null,
    created_at: "2026-12-01T15:30:00Z",
    updated_at: "2026-12-01T15:30:00Z",
    ...overrides,
  };
}

export function page<T>(data: T[], next_cursor: string | null = null) {
  return { data, pagination: { next_cursor, has_more: next_cursor !== null } };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Replaces fetch with a handler keyed on "METHOD /path?query" (without /api/v1). */
export function mockFetch(handler: (method: string, path: string, body: unknown) => Response | Promise<Response>) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fn = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace(/^\/api\/v1/, "");
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path: url, body });
    return handler(method, url, body);
  };
  globalThis.fetch = fn as typeof fetch;
  return calls;
}

export function newQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
}

export function Providers({ children, client = newQueryClient(), route = "/" }: { children: ReactNode; client?: QueryClient; route?: string }) {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <StagesTestProvider stages={STAGES}>
          <ToastProvider>{children}</ToastProvider>
        </StagesTestProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

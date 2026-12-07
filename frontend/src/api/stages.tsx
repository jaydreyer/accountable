/**
 * The stages come from GET /stages, loaded once at start-up and kept (S1). The frontend has no
 * stage list of its own: only colors live here, keyed by the stage IDs the API returns.
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { Stage, StageId } from "./types";

export interface StageColor {
  /** Fill for charts, dots and bars. */
  fill: string;
  /** Background for chips, strip segments and avatars that carry text. */
  bg: string;
  /** Text on `bg`. */
  fg: string;
}

export const STAGE_COLORS: Record<string, StageColor> = {
  new: { fill: "#06D6A0", bg: "var(--sea)", fg: "var(--ink)" },
  qualified: { fill: "#FFC145", bg: "var(--mari)", fg: "var(--ink)" },
  proposal: { fill: "#F78C6B", bg: "var(--coral)", fg: "var(--ink)" },
  negotiation: { fill: "#118AB2", bg: "var(--cer-ink)", fg: "#fff" },
  won: { fill: "#073B4C", bg: "var(--midnight)", fg: "var(--mist)" },
  lost: { fill: "#CDD8DB", bg: "var(--mist)", fg: "var(--ink)" },
};

const FALLBACK: StageColor = { fill: "#CDD8DB", bg: "var(--bg)", fg: "var(--ink)" };

export function stageColor(id: string): StageColor {
  return STAGE_COLORS[id] ?? FALLBACK;
}

export interface StageInfo {
  stages: Stage[];
  openIds: StageId[];
  closedIds: StageId[];
  byId: Record<string, Stage>;
  label: (id: string) => string;
  isOpen: (id: string) => boolean;
  defaultProbability: (id: string) => number;
}

export function stageInfo(stages: Stage[]): StageInfo {
  const byId = Object.fromEntries(stages.map((s) => [s.id, s]));
  return {
    stages,
    openIds: stages.filter((s) => s.is_open).map((s) => s.id),
    closedIds: stages.filter((s) => !s.is_open).map((s) => s.id),
    byId,
    label: (id) => byId[id]?.label ?? id,
    isOpen: (id) => byId[id]?.is_open ?? false,
    defaultProbability: (id) => byId[id]?.default_probability ?? 0,
  };
}

const StagesContext = createContext<StageInfo | null>(null);

export function StagesProvider({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const query = useQuery({
    queryKey: ["stages"],
    queryFn: () => api<{ data: Stage[] }>("/stages").then((r) => r.data),
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const info = useMemo(() => (query.data ? stageInfo(query.data) : null), [query.data]);
  if (query.isError) return <p className="muted" style={{ padding: 32 }}>Can't reach Accountable. Check that it's still running, then reload.</p>;
  if (!info) return <>{fallback}</>;
  return <StagesContext.Provider value={info}>{children}</StagesContext.Provider>;
}

export function StagesTestProvider({ stages, children }: { stages: Stage[]; children: ReactNode }) {
  return <StagesContext.Provider value={stageInfo(stages)}>{children}</StagesContext.Provider>;
}

export function useStages(): StageInfo {
  const info = useContext(StagesContext);
  if (!info) throw new Error("useStages needs a StagesProvider");
  return info;
}

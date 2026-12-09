import type { Stage } from "../queries";

export const STAGE_COLORS: Record<Stage, { fill: string; ink: string }> = {
  new: { fill: "var(--color-sea-green)", ink: "var(--color-on-bright)" },
  qualified: { fill: "var(--color-marigold)", ink: "var(--color-on-bright)" },
  proposal: { fill: "var(--color-coral)", ink: "var(--color-on-bright)" },
  negotiation: { fill: "var(--color-cerulean)", ink: "var(--color-on-strong)" },
  won: { fill: "var(--color-won)", ink: "var(--color-on-won)" },
  lost: { fill: "var(--color-raspberry)", ink: "var(--color-on-strong)" },
};

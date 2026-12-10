/**
 * Visual constants. Hues come from the Weaviate brand palette; each chart uses
 * one small categorical set so a colour never means two things on one chart.
 */
import * as Plot from "@observablehq/plot";
import * as d3 from "d3";

/**
 * Every colour is a CSS custom property so the light/dark toggle restyles
 * rendered charts without re-rendering them. Values live in style.css under
 * `:root` (dark) and `[data-theme="light"]`.
 */
export const ink = {
  bg: "var(--bg)",
  text: "var(--text)",
  muted: "var(--muted)",
  faint: "var(--faint)",
  grid: "var(--grid)",
};

/** Who opened an item. Team is deliberately quiet; outside groups stand out. */
export const groupColor = {
  team: "var(--c-team)",
  org: "var(--c-org)",
  community: "var(--c-community)",
} as const;

export const groupLabel = {
  team: "SDK team",
  org: "Other Weaviate staff",
  community: "Community",
} as const;

/** Monthly flow: arrivals above the axis, closures below. */
export const flowColor = { opened: "var(--c-opened)", closed: "var(--c-closed)" } as const;

/** Reference lines on the waiting chart: the response target and the 30-day mark. */
export const markColor = { target: "var(--c-good)", overdue: "var(--c-bad)" } as const;

export const outcomeColor = { merged: "var(--c-good)", closed: "var(--c-bad)", open: "var(--c-team)" } as const;
export const outcomeLabel = { merged: "Merged", closed: "Closed unmerged", open: "Still open" } as const;

/** Open-queue states, ordered by urgency for the team. */
export const statusColor = {
  noFirstReply: "var(--c-bad)",
  teamFollowUp: "var(--c-followup)",
  waitingOnContributor: "var(--c-org)",
  teamWip: "var(--c-team)",
} as const;

export const statusLabel = {
  noFirstReply: "No 1st reply",
  teamFollowUp: "Team follow-up",
  waitingOnContributor: "On contributor",
  teamWip: "Team WIP",
} as const;

export const plotStyle = {
  background: "transparent",
  color: ink.muted,
  fontFamily: "Inter, system-ui, sans-serif",
  fontSize: "12px",
  overflow: "visible",
} as const;

export const fmtInt = d3.format(",d");
export const fmtPct = d3.format(".0%");
export const fmtMonth = d3.utcFormat("%b %Y");
export const fmtShortMonth = d3.utcFormat("%b");
export const fmtDate = d3.utcFormat("%-d %b %Y");
export const fmtQuarter = (d: Date) => `Q${Math.floor(d.getUTCMonth() / 3) + 1} ’${String(d.getUTCFullYear()).slice(2)}`;

export function fmtDays(days: number): string {
  if (days < 1) return "<1 day";
  if (days < 60) return `${Math.round(days)} days`;
  if (days < 730) return `${Math.round(days / 30.4)} months`;
  return `${(days / 365).toFixed(1)} years`;
}

/** Tick values for a log-scaled day axis. */
export const dayTicks = [1, 7, 30, 90, 365, 730];

/**
 * Axis marks for a log-scaled day axis. Plot's log scale overrides a custom
 * tickFormat function, so the axis is drawn explicitly. Set `x.axis: null`.
 */
export function dayAxis(label: string) {
  return [
    Plot.gridX(dayTicks, { stroke: ink.grid, strokeOpacity: 1 }),
    Plot.axisX(dayTicks, { tickFormat: () => "", label, labelAnchor: "right", labelArrow: "none", color: ink.muted }),
    Plot.text(dayTicks, {
      x: (d: number) => d,
      text: dayTickFormat,
      frameAnchor: "bottom",
      dy: 14,
      fill: ink.muted,
      facetAnchor: "bottom",
    }),
  ];
}
export function dayTickFormat(d: number): string {
  if (d < 7) return `${d}d`;
  if (d < 30) return "1 wk";
  if (d < 365) return `${Math.round(d / 30)} mo`;
  return `${d / 365} yr`;
}

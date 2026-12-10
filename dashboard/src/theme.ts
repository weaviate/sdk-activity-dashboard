/**
 * Light-mode editorial visual constants for Meridian.
 * Every hue is calibrated for crisp contrast on pure white and warm alabaster surfaces.
 */
import * as d3 from "d3";

export const ink = {
  bg: "#ffffff",
  surface: "#f6f6f2",
  text: "#130c49",
  soft: "#333057",
  muted: "#64637d",
  faint: "#9897ad",
  grid: "#e9e8e1",
  rule: "#d8d7ce",
} as const;

/** Who opened an item. Team stays calm and neutral; external groups carry visual weight. */
export const groupColor = {
  team: "#aebacb",
  org: "#7666dc",
  community: "#e2a322",
} as const;

export const groupLabel = {
  team: "SDK team",
  org: "Other Weaviate staff",
  community: "Community",
} as const;

/** Monthly flow: arrivals above zero, closures below. */
export const flowColor = {
  opened: "#2563a8",
  closed: "#ce6d28",
  partial: "#cfd5df",
} as const;

/** External PR outcomes. */
export const outcomeColor = {
  merged: "#1f8e5b",
  closed: "#d64545",
  open: "#aeb9ca",
} as const;

export const outcomeLabel = {
  merged: "Merged",
  closed: "Closed unmerged",
  open: "Still open",
} as const;

/** Open-queue states ordered by team urgency. */
export const statusColor = {
  noFirstReply: "#d64545",
  teamFollowUp: "#df7b24",
  waitingOnContributor: "#6b5ce7",
  teamWip: "#a4afc0",
} as const;

export const statusLabel = {
  noFirstReply: "No 1st reply",
  teamFollowUp: "Team follow-up",
  waitingOnContributor: "On contributor",
  teamWip: "Team WIP",
} as const;

/** Consistent categorical palette for the 5 SDK series on multi-line charts. */
export const sdkPalette: Record<string, string> = {
  python: "#2563a8",
  typescript: "#d47026",
  go: "#1d8a56",
  java: "#765cd6",
  csharp: "#64748b",
};

export const sdkFallbackPalette = ["#2563a8", "#d47026", "#1d8a56", "#765cd6", "#64748b"];

export const openKindColor = {
  issues: "#1f8e5b",
  prs: "#6b5ce7",
} as const;

export const plotStyle = {
  background: "transparent",
  color: ink.muted,
  fontFamily: "Inter, system-ui, sans-serif",
  fontSize: "11.5px",
  overflow: "visible",
} as const;

export const fmtInt = d3.format(",d");
export const fmtPct = d3.format(".0%");
export const fmtMonth = d3.utcFormat("%b %Y");
export const fmtShortMonth = d3.utcFormat("%b");
export const fmtDate = d3.utcFormat("%-d %b %Y");
export const fmtQuarter = (d: Date) =>
  `Q${Math.floor(d.getUTCMonth() / 3) + 1} ’${String(d.getUTCFullYear()).slice(2)}`;

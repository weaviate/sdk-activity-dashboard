/**
 * Contribution policy: what happens to external PRs, how broad participation
 * is, and whether review capacity or fit is the constraint, per SDK.
 * Counts and shares only; no chart lists individual PRs.
 */
import * as d3 from "d3";
import type { Context } from "../context";
import { figure, h, legend, section } from "../dom";
import {
  MIN_POSTURE_PRS,
  MIN_RATE_N,
  UNDECIDED_SHARE_LIMIT,
  posture,
  prOutcomeSummary,
  type Posture,
  type PrOutcomeSummary,
} from "../metrics";
import { fmtDays, fmtPct, outcomeColor, outcomeLabel } from "../theme";
import type { Participation } from "../types";

/** Matches the 12-month window the pipeline uses for participation counts. */
export const POLICY_MONTHS = 12;
const OUTCOMES = ["merged", "closed", "open"] as const;

const postureText: Record<Posture, { label: string; note: (s: PrOutcomeSummary, p: Participation) => string }> = {
  "low-volume": {
    label: "Too few PRs to call",
    note: (s) => `Only ${s.total} external PR${s.total === 1 ? "" : "s"} in ${POLICY_MONTHS} months; read the counts, not the rates.`,
  },
  "review-constrained": {
    label: "Review-constrained",
    note: (s, p) =>
      `${fmtPct(s.open / s.total)} of ${s.total} PRs from ${p.authors} authors are still undecided. ` +
      "Demand outpaces review; add review time or narrow what the SDK accepts.",
  },
  "often-declined": {
    label: "Often declined",
    note: (s) =>
      `Even the top of the 95% interval for the merge rate is below half (${s.merged} of ${s.merged + s.closed} decided). ` +
      "Contributions may not match what the team wants; consider issue-first or scope guidance.",
  },
  healthy: {
    label: "Healthy",
    note: (s, p) => `${s.total} PRs from ${p.authors} authors; most get a decision and the undecided share is low.`,
  },
};

export function contributions(ctx: Context): HTMLElement {
  const root = section(
    "contributions",
    "Contribution policy",
    "What happens to outside PRs, and who sends them?",
    `Pull requests from anyone outside the SDK team, opened in the last ${POLICY_MONTHS} months. ` +
      "Outcomes show whether the team merges, declines, or leaves PRs undecided; breadth shows whether that " +
      "demand comes from many people or a few regulars.",
  );

  const participation = new Map(ctx.snapshot.participation.map((p) => [p.sdk, p]));
  const rows = ctx.sdks.flatMap((sdk) => {
    const p = participation.get(sdk.id);
    if (!p) return [];
    return [{ label: sdk.label, summary: prOutcomeSummary(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf, POLICY_MONTHS), participation: p }];
  });

  root.append(
    h(
      "div",
      { class: "split split-policy" },
      figure(
        "External PR outcomes",
        "Left: every PR opened in the window, by outcome. Right: merged share of decided PRs with a 95% interval; " +
          "hollow markers mean fewer than 8 decided PRs.",
        legend(OUTCOMES.map((o) => ({ label: outcomeLabel[o], color: outcomeColor[o] }))),
        outcomeTable(rows),
      ),
      figure(
        "Breadth & review posture",
        `Counts of people, never names. A posture is named only with at least ${MIN_POSTURE_PRS} PRs; ` +
          `"review-constrained" means ${fmtPct(UNDECIDED_SHARE_LIMIT)} or more are still undecided.`,
        h("div", { class: "posture-list" }, ...rows.map((r) => postureCard(r.label, r.summary, r.participation))),
      ),
    ),
  );
  return root;
}

function outcomeTable(rows: { label: string; summary: PrOutcomeSummary }[]): HTMLElement {
  return h(
    "div",
    { class: "outcomes" },
    h("div", { class: "outcome-head" }, h("span", {}), h("span", {}, "All PRs (share)"), h("span", {}, "Merge rate of decided")),
    ...rows.map(({ label, summary: s }) =>
      h(
        "div",
        { class: "outcome-row" },
        h("div", { class: "ta-label" }, h("b", {}, label), h("span", {}, `n=${s.total}`)),
        h(
          "div",
          {},
          h(
            "div",
            {
              class: "stackbar",
              role: "img",
              "aria-label": `${label}: ${s.merged} merged, ${s.closed} closed unmerged, ${s.open} still open`,
            },
            ...OUTCOMES.map((o) =>
              s[o] ? h("span", { style: `flex:${s[o]};background:${outcomeColor[o]}`, title: `${outcomeLabel[o]}: ${s[o]}` }, s[o] / s.total >= 0.1 ? String(s[o]) : "") : null,
            ),
          ),
          h("p", { class: "sub" }, s.total ? `${s.merged} merged · ${s.closed} closed · ${s.open} open` : "No external PRs"),
        ),
        mergeRate(s),
      ),
    ),
    h("div", { class: "outcome-axis" }, h("span", {}), h("span", {}), h("span", {}, h("i", {}, "0%"), h("i", {}, "50%"), h("i", {}, "100%"))),
  );
}

/** Same threshold as Signal Deck: below this many decided PRs the interval is too wide to read as a rate. */
const MIN_DECIDED = 8;

function mergeRate(s: PrOutcomeSummary): HTMLElement {
  const r = s.mergeRate;
  const decided = s.merged + s.closed;
  if (!r) return h("div", { class: "ci" }, h("p", { class: "sub" }, "No decided PRs"));
  const low = decided < MIN_DECIDED;
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  return h(
    "div",
    { class: `ci${low ? " low" : ""}`, title: `${s.merged} of ${decided} decided PRs merged; 95% interval ${fmtPct(r.low)}–${fmtPct(r.high)}` },
    h(
      "div",
      { class: "ci-track" },
      h("span", { class: "ci-whisker", style: `left:${pct(r.low)};width:${pct(r.high - r.low)}` }),
      h("span", { class: "ci-dot", style: `left:${pct(r.rate)}` }),
    ),
    h("p", { class: "sub" }, `${s.merged}/${decided} (${fmtPct(r.rate)} · CI ${fmtPct(r.low)}–${fmtPct(r.high)})${low ? " · low n" : ""}`),
  );
}

function postureCard(label: string, s: PrOutcomeSummary, p: Participation): HTMLElement {
  const kind = posture(s);
  const text = postureText[kind];
  const stat = (name: string, value: string, hint?: string) =>
    h("div", { class: "bstat", title: hint }, h("span", { class: "bstat-label" }, name), h("span", { class: "bstat-val" }, value));
  return h(
    "article",
    { class: `posture posture-${kind}` },
    h("header", {}, h("h4", {}, label), h("span", { class: "badge" }, text.label)),
    h(
      "div",
      { class: "bstats" },
      stat("Distinct authors", String(p.authors)),
      stat("First-time PRs", `${p.firstTimePrs}/${p.prs}`, "PRs that were their author's first external PR to this repository"),
      stat(
        "Top-3 share",
        p.prs >= MIN_RATE_N ? fmtPct(p.top3Prs / p.prs) : "—",
        "Share of external PRs opened by the three most active outside authors",
      ),
      stat(
        "Median merge · ext / team",
        `${shortDays(s.medianMergeDays)} / ${shortDays(s.teamMedianMergeDays)}`,
        `Median days from ready-for-review to merge; shown when at least ${MIN_RATE_N} PRs merged`,
      ),
    ),
    h("p", { class: "posture-note" }, text.note(s, p)),
  );
}

function shortDays(days: number | null): string {
  if (days === null) return "—";
  if (days < 1) return `${Math.max(1, Math.round(days * 24))}h`;
  if (days < 60) return `${d3.format(".1f")(days)}d`;
  return fmtDays(days);
}

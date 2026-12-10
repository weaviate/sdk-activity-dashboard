/**
 * Contribution policy: what happens to external PRs, how broad participation
 * is, and whether review capacity or fit is the constraint, per SDK.
 * Counts and shares only; no chart lists individual PRs.
 */
import type { Context } from "../context";
import { figure, h, legend, section } from "../dom";
import {
  MIN_RATE_N,
  posture,
  prOutcomeSummary,
  type Posture,
  type PrOutcomeSummary,
} from "../metrics";
import { fmtPct, outcomeColor, outcomeLabel } from "../theme";
import type { Participation } from "../types";

/** Matches the 12-month window the pipeline uses for participation counts. */
export const POLICY_MONTHS = 12;
const OUTCOMES = ["merged", "closed", "open"] as const;

const postureLabel: Record<Posture, string> = {
  "low-volume": "Too few PRs to call",
  "review-constrained": "Review-constrained",
  "often-declined": "Often declined",
  healthy: "Healthy",
};

export function contributions(ctx: Context): HTMLElement {
  const root = section(
    "contributions",
    "Contribution policy",
    `External PRs opened in the last ${POLICY_MONTHS} months`,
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
        `Merge rate: 95% interval; hollow marker for fewer than ${MIN_DECIDED} decided PRs.`,
        legend(OUTCOMES.map((o) => ({ label: outcomeLabel[o], color: outcomeColor[o] }))),
        outcomeTable(rows),
      ),
      figure(
        "Breadth & review posture",
        null,
        h("div", { class: "posture-list" }, ...rows.map((r) => postureCard(r.label, r.summary, r.participation))),
      ),
    ),
  );
  return root;
}

function outcomeTable(rows: { label: string; summary: PrOutcomeSummary }[]): HTMLElement {
  const maxTotal = Math.max(1, ...rows.map(({ summary }) => summary.total));
  return h(
    "div",
    { class: "outcomes" },
    h("div", { class: "outcome-head" }, h("span", {}), h("span", {}, "External PRs (count)"), h("span", {}, "Merge rate of decided")),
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
              style: `width:${100 * s.total / maxTotal}%`,
              role: "img",
              "aria-label": `${label}: ${s.merged} merged, ${s.closed} closed unmerged, ${s.open} still open`,
            },
            ...OUTCOMES.map((o) =>
              s[o] ? h("span", { style: `flex:${s[o]};background:${outcomeColor[o]}`, title: `${outcomeLabel[o]}: ${s[o]}` }) : null,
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
  const stat = (name: string, value: string, hint?: string) =>
    h("div", { class: "bstat", title: hint }, h("span", { class: "bstat-label" }, name), h("span", { class: "bstat-val" }, value));
  return h(
    "article",
    { class: `posture posture-${kind}` },
    h("header", {}, h("h4", {}, label), h("span", { class: "badge" }, postureLabel[kind])),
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
    ),
  );
}

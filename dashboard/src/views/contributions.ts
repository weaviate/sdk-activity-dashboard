/** External PR outcomes by SDK and by quarter opened. */
import type { Context } from "../context";
import { h, legend, section } from "../dom";
import { prOutcomeSummary, type PrOutcomeSummary } from "../metrics";
import { fmtPct, outcomeColor, outcomeLabel } from "../theme";
import { prHistory } from "./prHistory";

/** Matches the 12-month window the pipeline uses for participation counts. */
export const POLICY_MONTHS = 12;
const OUTCOMES = ["merged", "closed", "open"] as const;

export function contributions(ctx: Context): HTMLElement {
  const root = section(
    "contributions",
    "External PR quality",
    "How often do we merge external contributions?",
    "Merge outcomes show what the team accepted, not why a PR was merged or closed.",
  );

  const rows = ctx.sdks.map((sdk) => ({
    label: sdk.label,
    summary: prOutcomeSummary(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf, POLICY_MONTHS),
  }));

  root.append(h("div", { class: "pr-outcomes-layout" },
    h("section", { "aria-labelledby": "pr-year-title" },
      h("header", {}, h("h3", { id: "pr-year-title" }, `External PR outcomes · last ${POLICY_MONTHS} months`),
        h("p", { class: "note" }, `Merge rate: 95% interval; hollow marker for fewer than ${MIN_DECIDED} decided PRs.`)),
      legend(OUTCOMES.map((o) => ({ label: outcomeLabel[o], color: outcomeColor[o] }))),
      outcomeTable(rows),
    ),
    prHistory(ctx),
  ));
  return root;
}

function outcomeTable(rows: { label: string; summary: PrOutcomeSummary }[]): HTMLElement {
  const maxTotal = Math.max(1, ...rows.map(({ summary }) => summary.total));
  return h(
    "div",
    { class: "outcomes panel" },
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

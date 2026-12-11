/** Section 03: External PR outcomes by SDK (12 months) and by quarter opened. */
import type { Context } from "../context";
import { h, legend, section } from "../dom";
import { prOutcomeSummary, type PrOutcomeSummary } from "../metrics";
import { fmtPct, outcomeColor, outcomeLabel, sdkFallbackPalette, sdkPalette } from "../theme";
import { prHistory } from "./prHistory";

export const POLICY_MONTHS = 12;
const OUTCOMES = ["merged", "closed", "open"] as const;
const MIN_DECIDED = 8;

export function contributions(ctx: Context): HTMLElement {
  const root = section(
    "contributions",
    "03",
    "External PR quality",
    "How often do we merge external contributions?",
    "External PRs are those opened by someone outside the maintainer roster, including other Weaviate staff. Outcomes show what merged, not why.",
  );

  const rows = ctx.sdks.map((sdk, i) => ({
    label: sdk.label,
    color: sdkPalette[sdk.id] ?? sdkFallbackPalette[i % sdkFallbackPalette.length],
    summary: prOutcomeSummary(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf, POLICY_MONTHS),
  }));

  const outcomePanel = h(
    "figure",
    { class: "panel annual-outcomes" },
    h(
      "figcaption",
      { class: "panel-head panel-head-split" },
      h(
        "div",
        {},
        h("h3", { id: "pr-year-title" }, `External PR outcomes · last ${POLICY_MONTHS} months`),
        h(
          "p",
          { class: "note" },
          `Merge rate shows decided PRs with a 95% Wilson interval; dashed line and hollow dot mark fewer than ${MIN_DECIDED} decided PRs.`,
        ),
      ),
      legend(OUTCOMES.map((o) => ({ label: outcomeLabel[o], color: outcomeColor[o], marker: "dot" }))),
    ),
    outcomeTable(rows),
  );

  root.append(outcomePanel, prHistory(ctx));
  return root;
}

function outcomeTable(rows: { label: string; color: string; summary: PrOutcomeSummary }[]): HTMLElement {
  const maxTotal = Math.max(1, ...rows.map(({ summary }) => summary.total));

  return h(
    "div",
    { class: "outcomes" },
    h(
      "div",
      { class: "outcome-head" },
      h("span", {}, "SDK"),
      h("span", {}, "External PRs (count)"),
      h("span", {}, "Merge rate of decided (95% CI)"),
      h("span", { class: "ta-right" }, "Rate & interval"),
    ),
    ...rows.map(({ label, color, summary: s }) =>
      h(
        "div",
        { class: "outcome-row" },
        h(
          "div",
          { class: "outcome-sdk" },
          h("b", { class: "sdk-title-dot" }, h("span", { class: "sdk-dot", style: `--c:${color}`, "aria-hidden": "true" }), label),
          h("span", { class: "mono-sub outcome-n" }, `n=${s.total}`),
        ),
        h(
          "div",
          { class: "outcome-bars" },
          h(
            "div",
            {
              class: "stackbar",
              style: `width:${Math.max(s.total ? 2.5 : 0, (100 * s.total) / maxTotal)}%`,
              role: "img",
              "aria-label": `${label}: ${s.merged} merged, ${s.closed} closed unmerged, ${s.open} still open`,
            },
            ...OUTCOMES.map((o) =>
              s[o]
                ? h("span", {
                    style: `flex:${s[o]};background:${outcomeColor[o]}`,
                    title: `${outcomeLabel[o]}: ${s[o]}`,
                  })
                : null,
            ),
          ),
          h(
            "p",
            { class: "sub" },
            s.total ? `${s.merged} merged · ${s.closed} closed · ${s.open} open` : "No external PRs",
          ),
        ),
        mergeRateTrack(s),
        mergeRateReadout(s),
      ),
    ),
    h(
      "div",
      { class: "outcome-axis" },
      h("span", {}),
      h("span", {}),
      h(
        "span",
        { class: "ci-axis-labels" },
        h("i", {}, "0%"),
        h("i", {}, "25%"),
        h("i", {}, "50%"),
        h("i", {}, "75%"),
        h("i", {}, "100%"),
      ),
      h("span", {}),
    ),
  );
}

function mergeRateTrack(s: PrOutcomeSummary): HTMLElement {
  const r = s.mergeRate;
  const decided = s.merged + s.closed;
  if (!r) {
    return h("div", { class: "ci ci-empty" }, h("p", { class: "sub" }, "No decided PRs"));
  }
  const low = decided < MIN_DECIDED;
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  return h(
    "div",
    {
      class: `ci${low ? " low" : ""}`,
      title: `${s.merged} of ${decided} decided PRs merged (${fmtPct(r.rate)}); 95% CI ${fmtPct(r.low)}–${fmtPct(r.high)}`,
    },
    h(
      "div",
      { class: "ci-track" },
      h("span", { class: "ci-whisker", style: `left:${pct(r.low)};width:${pct(r.high - r.low)}` }),
      h("span", { class: "ci-dot", style: `left:${pct(r.rate)}` }),
    ),
  );
}

function mergeRateReadout(s: PrOutcomeSummary): HTMLElement {
  const r = s.mergeRate;
  const decided = s.merged + s.closed;
  if (!r) return h("div", { class: "outcome-readout" }, h("span", { class: "sub" }, "—"));
  const low = decided < MIN_DECIDED;
  return h(
    "div",
    { class: "outcome-readout" },
    h(
      "div",
      { class: "outcome-readout-top" },
      low ? h("span", { class: "low-n-tag" }, "low n") : null,
      h("strong", { class: low ? "is-muted-pct" : "" }, fmtPct(r.rate)),
    ),
    h("p", { class: "sub mono-sub" }, `${s.merged}/${decided} · CI ${fmtPct(r.low)}–${fmtPct(r.high)}`),
  );
}

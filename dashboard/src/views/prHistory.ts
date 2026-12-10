/** Quarterly PR volume and outcomes share an opening-quarter axis in each SDK panel. */
import * as Plot from "@observablehq/plot";
import { onResize, type Context } from "../context";
import { h, legend, replace } from "../dom";
import { quarterlyPrOutcomes } from "../metrics";
import { fmtDate, fmtPct, fmtQuarter, ink, outcomeColor, outcomeLabel, plotStyle } from "../theme";

const outcomes = ["merged", "closed", "open"] as const;
type Cohort = ReturnType<typeof quarterlyPrOutcomes>[number];

export function prHistory(ctx: Context): HTMLElement {
  const repos = ctx.sdks.map((sdk) => ({ sdk, cohorts: quarterlyPrOutcomes(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf) }));
  const maxCount = Math.max(1, ...repos.flatMap(({ cohorts }) => cohorts.map((c) => c.total)));
  const primary = h("div", { class: "pr-history-column" });
  const secondary = h("div", { class: "pr-history-column compact" });
  const grid = h("div", { class: "pr-history-grid" }, primary, secondary);
  for (const { sdk, cohorts } of repos) {
    const chart = h("div", { class: "chart" });
    const compact = sdk.id !== "python" && sdk.id !== "typescript";
    (compact ? secondary : primary).append(h("figure", { class: "panel" }, h("figcaption", {}, sdk.label), chart));
    onResize(chart, (width) => replace(chart, ...chartPair(cohorts, width, maxCount, compact)));
  }
  return h("section", { id: "pr-history", "aria-labelledby": "pr-history-title" },
    h("header", {}, h("h3", { id: "pr-history-title" }, "External PR outcomes by quarter opened"),
      h("p", { class: "note" }, `Outcomes as of ${fmtDate(ctx.asOf)}. ${fmtQuarter(ctx.asOf)} is in progress; newer PRs have had less time to merge or close.`)),
    legend(outcomes.map((o) => ({ label: outcomeLabel[o], color: outcomeColor[o] }))), grid);
}

function chartPair(cohorts: Cohort[], width: number, maxCount: number, compact: boolean) {
  const domain = cohorts.map((c) => fmtQuarter(c.start));
  const shared = { width, marginLeft: 39, marginRight: 6, style: plotStyle,
    x: { type: "band" as const, domain, padding: 0.2, label: null, tickSize: 0 } };
  const x = (c: Cohort) => fmtQuarter(c.start);
  const volume = Plot.plot({ ...shared, height: 55, marginTop: 13, marginBottom: 2,
    ariaLabel: "Total external PRs opened per quarter", x: { ...shared.x, axis: null },
    y: { domain: [0, maxCount], axis: null },
    marks: [Plot.barY(cohorts, { x, y: "total", fill: ink.faint }), Plot.ruleY([0], { stroke: ink.grid }),
      Plot.text(cohorts, { x, y: "total", text: (c) => String(c.total), dy: -6, fill: ink.text })],
  });
  const segments = cohorts.flatMap((c) => {
    let bottom = 0;
    return outcomes.filter((o) => c[o] > 0).map((o) => {
      const share = c[o] / c.total;
      const low = bottom;
      bottom += share;
      return { quarter: x(c), outcome: o, low, high: bottom, share,
        title: `${x(c)} · ${outcomeLabel[o]}: ${fmtPct(share)} (${c[o]} of ${c.total})` };
    });
  });
  const shareHeight = compact ? 109 : 191;
  const shares = Plot.plot({ ...shared, height: shareHeight, marginTop: 5, marginBottom: 33,
    ariaLabel: "Outcomes as percentages of all external PRs opened in each quarter",
    x: { ...shared.x, tickFormat: (q: string) => q.replace(" ", "\n") },
    y: { domain: [0, 1], ticks: [0, 0.5, 1], tickSize: 0, label: null, tickFormat: fmtPct },
    color: { domain: outcomes, range: outcomes.map((o) => outcomeColor[o]) },
    marks: [Plot.ruleY([0, 0.5, 1], { stroke: ink.grid }),
      Plot.barY(segments, { x: "quarter", y1: "low", y2: "high", fill: "outcome", title: "title" }),
      Plot.text(segments.filter((s) => s.share * (shareHeight - 38) >= 12), { x: "quarter", y: (s) => (s.low + s.high) / 2,
        text: (s) => fmtPct(s.share), title: "title", fill: "var(--on-bar)", fontSize: 10, fontWeight: 600 })],
  });
  return [h("p", { class: "label" }, "PRs opened"), volume, h("p", { class: "label" }, "Share of PRs opened"), shares];
}

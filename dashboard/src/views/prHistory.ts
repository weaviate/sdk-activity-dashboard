/** Quarterly PR volume and outcomes share an opening-quarter axis in each SDK panel. */
import * as d3 from "d3";
import * as Plot from "@observablehq/plot";
import { onResize, type Context } from "../context";
import { h, legend, replace } from "../dom";
import { quarterlyPrOutcomes } from "../metrics";
import { fmtDate, fmtPct, fmtQuarter, ink, outcomeColor, outcomeLabel, plotStyle, sdkFallbackPalette, sdkPalette } from "../theme";

const outcomes = ["merged", "closed", "open"] as const;
type Cohort = ReturnType<typeof quarterlyPrOutcomes>[number];

export function prHistory(ctx: Context): HTMLElement {
  const repos = ctx.sdks.map((sdk) => ({
    sdk,
    cohorts: quarterlyPrOutcomes(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf),
  }));
  const maxCount = Math.max(1, ...repos.flatMap(({ cohorts }) => cohorts.map((c) => c.total)));

  // Balanced 2-top (Python, TypeScript) + 3-bottom (Go, Java, C#) editorial grid.
  const primaryRow = h("div", { class: "pr-history-row pr-history-row-2" });
  const secondaryRow = h("div", { class: "pr-history-row pr-history-row-3" });

  for (const [i, { sdk, cohorts }] of repos.entries()) {
    const chart = h("div", { class: "chart" });
    const isPrimary = sdk.id === "python" || sdk.id === "typescript";
    const total8q = d3.sum(cohorts, (c) => c.total);
    const color = sdkPalette[sdk.id] ?? sdkFallbackPalette[i % sdkFallbackPalette.length];

    const card = h(
      "figure",
      { class: "panel pr-history-card" },
      h(
        "figcaption",
        { class: "panel-head pr-card-head" },
        h("h4", { class: "sdk-title-dot" }, h("span", { class: "sdk-dot", style: `--c:${color}`, "aria-hidden": "true" }), sdk.label),
        h("span", { class: "mono-badge" }, `${total8q} PRs · 8 qtrs`),
      ),
      chart,
    );

    (isPrimary ? primaryRow : secondaryRow).append(card);
    onResize(chart, (width) => replace(chart, ...chartPair(cohorts, width, maxCount, !isPrimary)));
  }

  return h(
    "div",
    { id: "pr-history", class: "pr-history-wrap" },
    h(
      "div",
      { class: "sub-section-head" },
      h(
        "div",
        {},
        h("h3", { id: "pr-history-title" }, "External PR outcomes by quarter opened"),
        h(
          "p",
          { class: "note" },
          `Outcomes as of ${fmtDate(ctx.asOf)}. ${fmtQuarter(ctx.asOf)} is in progress; newer PRs have had less time to merge or close.`,
        ),
      ),
      legend(outcomes.map((o) => ({ label: outcomeLabel[o], color: outcomeColor[o], marker: "dot" }))),
    ),
    primaryRow,
    secondaryRow,
  );
}

function chartPair(cohorts: Cohort[], width: number, maxCount: number, compact: boolean) {
  const domain = cohorts.map((c) => fmtQuarter(c.start));
  const shared = {
    width,
    marginLeft: 38,
    marginRight: 8,
    style: plotStyle,
    x: { type: "band" as const, domain, padding: 0.22, label: null, tickSize: 0 },
  };
  const x = (c: Cohort) => fmtQuarter(c.start);

  const volume = Plot.plot({
    ...shared,
    height: 60,
    marginTop: 16,
    marginBottom: 4,
    ariaLabel: "Total external PRs opened per quarter",
    x: { ...shared.x, axis: null },
    y: { domain: [0, maxCount], axis: null },
    marks: [
      Plot.barY(cohorts, {
        x,
        y: "total",
        fill: "#cbd4e1",
        rx: 2,
        title: (c: Cohort) => `${x(c)}: ${c.total} external PRs opened`,
      }),
      Plot.ruleY([0], { stroke: ink.rule }),
      Plot.text(cohorts, {
        x,
        y: "total",
        text: (c: Cohort) => String(c.total),
        dy: -6,
        fill: ink.soft,
        fontSize: 10.5,
        fontWeight: 600,
      }),
    ],
  });

  const segments = cohorts.flatMap((c) => {
    let bottom = 0;
    return outcomes
      .filter((o) => c[o] > 0)
      .map((o) => {
        const share = c[o] / c.total;
        const low = bottom;
        bottom += share;
        return {
          quarter: x(c),
          outcome: o,
          low,
          high: bottom,
          share,
          title: `${x(c)} · ${outcomeLabel[o]}: ${fmtPct(share)} (${c[o]} of ${c.total})`,
        };
      });
  });

  const shareHeight = compact ? 148 : 196;
  const plotInnerHeight = shareHeight - 44;

  const shares = Plot.plot({
    ...shared,
    height: shareHeight,
    marginTop: 8,
    marginBottom: 36,
    ariaLabel: "Outcomes as percentages of all external PRs opened in each quarter",
    x: { ...shared.x, tickFormat: (q: string) => q.replace(" ", "\n") },
    y: { domain: [0, 1], ticks: [0, 0.5, 1], tickSize: 0, label: null, tickFormat: fmtPct },
    color: { domain: outcomes, range: outcomes.map((o) => outcomeColor[o]) },
    marks: [
      Plot.ruleY([0.5, 1], { stroke: ink.grid, strokeDasharray: "2,2" }),
      Plot.ruleY([0], { stroke: ink.rule }),
      Plot.barY(segments, {
        x: "quarter",
        y1: "low",
        y2: "high",
        fill: "outcome",
        rx: 1.5,
        title: "title",
      }),
      Plot.text(
        segments.filter((s) => s.share * plotInnerHeight >= 15),
        {
          x: "quarter",
          y: (s) => (s.low + s.high) / 2,
          text: (s) => fmtPct(s.share),
          title: "title",
          fill: "#ffffff",
          fontSize: compact ? 9.5 : 10.5,
          fontWeight: 600,
        },
      ),
    ],
  });

  return [
    h("p", { class: "chart-micro-label" }, "PRs opened"),
    volume,
    h("p", { class: "chart-micro-label chart-micro-label-spaced" }, "Share of PRs opened"),
    shares,
  ];
}

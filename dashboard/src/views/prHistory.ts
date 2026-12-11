/** Quarterly PR volume and outcomes share an opening-quarter axis in each SDK panel. */
import * as d3 from "d3";
import * as Plot from "@observablehq/plot";
import { onResize, type Context } from "../context";
import { h, legend, replace } from "../dom";
import { quarterlyPrOutcomes } from "../metrics";
import { fmtDate, fmtPct, fmtQuarter, ink, outcomeColor, outcomeLabel, plotStyle, sdkFallbackPalette, sdkPalette } from "../theme";

type Cohort = ReturnType<typeof quarterlyPrOutcomes>[number];

export function prHistory(ctx: Context): HTMLElement {
  const repos = ctx.sdks.map((sdk) => ({
    sdk,
    cohorts: quarterlyPrOutcomes(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf),
  }));
  const maxCount = Math.max(1, ...repos.flatMap(({ cohorts }) => cohorts.map((c) => c.total)));

  const cards = h("div", { class: "sdk-card-grid" });

  for (const [i, { sdk, cohorts }] of repos.entries()) {
    const chart = h("div", { class: "chart" });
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

    cards.append(card);
    onResize(chart, (width) => replace(chart, ...chartPair(cohorts, width, maxCount)));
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
          `Bars split arrivals into decided (merged or closed unmerged) and still open as of ${fmtDate(ctx.asOf)}. Points show merged / decided; no point means no decisions. ${fmtQuarter(ctx.asOf)} is in progress.`,
        ),
      ),
      legend([
        { label: "Decided", color: outcomeColor.decided },
        { label: outcomeLabel.open, color: outcomeColor.open },
        { label: "Merge rate of decided", color: outcomeColor.merged, marker: "dot" },
      ]),
    ),
    cards,
  );
}

function chartPair(cohorts: Cohort[], width: number, maxCount: number) {
  const domain = cohorts.map((c) => fmtQuarter(c.start));
  const shared = {
    width,
    marginLeft: 32,
    marginRight: 8,
    style: plotStyle,
    x: { type: "band" as const, domain, padding: 0.22, label: null, tickSize: 0 },
  };
  const x = (c: Cohort) => fmtQuarter(c.start);
  const countTitle = (c: Cohort) => `${x(c)}: ${c.decided} decided (${c.merged} merged, ${c.closed} closed unmerged), ${c.open} still open`;

  const volume = Plot.plot({
    ...shared,
    height: 78,
    marginTop: 16,
    marginBottom: 4,
    ariaLabel: "Decided and still-open external PRs by opening quarter",
    x: { ...shared.x, axis: null },
    y: { domain: [0, maxCount], axis: null },
    marks: [
      Plot.barY(cohorts.filter((c) => c.decided > 0), { x, y1: 0, y2: "decided", fill: outcomeColor.decided, title: countTitle }),
      Plot.barY(cohorts.filter((c) => c.open > 0), { x, y1: "decided", y2: "total", fill: outcomeColor.open, title: countTitle }),
      Plot.ruleY([0], { stroke: ink.rule }),
      Plot.text(cohorts, {
        x,
        y: "total",
        text: (c: Cohort) => String(c.total),
        title: countTitle,
        dy: -6,
        fill: ink.soft,
        fontSize: 10.5,
        fontWeight: 600,
      }),
    ],
  });

  const rates = cohorts.flatMap((c) => c.mergeRate === null ? [] : [{
    quarter: x(c), rate: c.mergeRate,
    title: `${x(c)}: ${c.merged}/${c.decided} decided PRs merged (${fmtPct(c.mergeRate)})`,
  }]);
  const quarterWidth = (width - shared.marginLeft - shared.marginRight) / cohorts.length;
  const mergeRates = Plot.plot({
    ...shared,
    height: 144,
    marginTop: 18,
    marginBottom: 36,
    ariaLabel: "Merge rate of decided external PRs by opening quarter",
    x: {
      ...shared.x,
      ticks: quarterWidth < 28 ? domain.filter((_, i) => i % 2 === 1) : domain,
      tickFormat: (q: string) => q.replace(" ", "\n"),
    },
    y: { domain: [0, 1], ticks: [0, 0.5, 1], tickSize: 0, label: null, tickFormat: fmtPct },
    marks: [
      Plot.ruleY([0.5, 1], { stroke: ink.grid, strokeDasharray: "2,2" }),
      Plot.ruleY([0], { stroke: ink.rule }),
      Plot.dot(rates, { x: "quarter", y: "rate", fill: outcomeColor.merged, r: 4, title: "title" }),
      quarterWidth >= 34 ? Plot.text(rates, {
        x: "quarter", y: "rate", text: (d) => fmtPct(d.rate), dy: -10, fill: ink.soft, fontSize: 10,
      }) : null,
    ],
  });

  return [
    h("p", { class: "chart-micro-label" }, "Decided vs still open"),
    volume,
    h("p", { class: "chart-micro-label chart-micro-label-spaced" }, "Merge rate of decided"),
    mergeRates,
  ];
}

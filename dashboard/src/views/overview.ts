/** Section 01: Repository activity and the issues and PRs still open at each week end. */
import * as Plot from "@observablehq/plot";
import * as d3 from "d3";
import type { Context } from "../context";
import { h, legend, section } from "../dom";
import { repoOverview } from "../metrics";
import { flowColor, fmtDate, ink, openKindColor, plotStyle, sdkFallbackPalette, sdkPalette } from "../theme";
import type { Sdk } from "../types";

const languageLogos = import.meta.glob<string>("../assets/languages/*.svg", {
  eager: true,
  import: "default",
});

type Summary = ReturnType<typeof repoOverview>;

const openKinds = [
  { label: "Issues", color: openKindColor.issues },
  { label: "PRs", color: openKindColor.prs },
];

export function overview(ctx: Context): HTMLElement {
  const repos = ctx.sdks.map((sdk) => ({
    sdk,
    summary: repoOverview(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf),
  }));
  const totalScale = Math.max(
    1,
    ...repos.flatMap(({ summary }) => [summary.last13.opened, summary.last13.closed]),
  );
  const openScale = Math.max(
    1,
    ...repos.flatMap(({ summary }) => summary.weeks.map((w) => w.openIssues + w.openPrs)),
  );

  const legendStrip = h(
    "div",
    { class: "legend-strip" },
    legend(
      [
        { label: "Opened", color: flowColor.opened },
        { label: "Closed/merged", color: flowColor.closed },
      ],
      "Flow",
    ),
    legend(openKinds, "Weekly open"),
  );

  const root = section(
    "overview",
    "01",
    "At a glance",
    "State of the repos",
    "Open counts today, recent 13-week and 4-week throughput on a shared scale, and Sunday-close open totals.",
    legendStrip,
  );

  root.append(
    h(
      "div",
      { class: "repo-cards" },
      ...repos.map(({ sdk, summary }, i) =>
        card(sdk, summary, totalScale, openScale, sdkPalette[sdk.id] ?? sdkFallbackPalette[i % sdkFallbackPalette.length]),
      ),
    ),
  );
  return root;
}

function card(sdk: Sdk, s: Summary, totalScale: number, openScale: number, accent: string): HTMLElement {
  const logo = languageLogos[`../assets/languages/${sdk.id}.svg`];
  const openTotal = s.openIssues + s.openPrs;
  const net4 = s.last4.opened - s.last4.closed;
  const netClass = net4 < 0 ? "is-good" : net4 > 0 ? "is-warn" : "is-neutral";
  const netText = net4 === 0 ? "0 net · 4 wk" : `${net4 > 0 ? "+" : "−"}${Math.abs(net4)} net · 4 wk`;

  return h(
    "article",
    { class: "repo-card", style: `--sdk-accent:${accent}` },
    h(
      "header",
      { class: "repo-card-head" },
      h(
        "a",
        {
          class: "repo-link",
          href: `https://github.com/${sdk.repo}`,
          target: "_blank",
          rel: "noopener",
          title: `Open ${sdk.repo} on GitHub`,
        },
        logo
          ? h("span", { class: "lang-badge" }, h("img", { src: logo, alt: sdk.label, class: "language-logo" }))
          : h("span", { class: "lang-badge lang-badge-text" }, sdk.label.slice(0, 2)),
        h(
          "span",
          { class: "repo-titles" },
          h("span", { class: "repo-sdk" }, sdk.label),
          h("span", { class: "repo-slug" }, sdk.repo.split("/")[1]),
        ),
        h("span", { class: "ext-arrow", "aria-hidden": "true" }, "↗"),
      ),
    ),
    h(
      "div",
      { class: "repo-hero" },
      h(
        "div",
        { class: "repo-hero-row" },
        h("p", { class: "big-num" }, openTotal),
        h("span", { class: `delta-pill ${netClass}`, title: "Opened minus closed/merged over the last 4 complete weeks" }, netText),
      ),
      h(
        "p",
        { class: "repo-split-label" },
        "Open now · ",
        h("strong", {}, s.openIssues),
        " issues · ",
        h("strong", {}, s.openPrs),
        " PRs",
      ),
    ),
    h(
      "figure",
      { class: "repo-block" },
      h("figcaption", { class: "micro-heading" }, "Opened vs. closed"),
      flowTable(s, totalScale),
    ),
    h(
      "figure",
      { class: "repo-block repo-block-chart" },
      h("figcaption", { class: "micro-heading" }, "Issues & PRs open each Sunday"),
      openChart(s.weeks, openScale),
    ),
  );
}

function flowTable(s: Summary, scale: number) {
  const bar = (value: number, color: string) =>
    h(
      "td",
      { class: "flow-cell" },
      h("span", { class: "flow-val" }, value),
      h(
        "div",
        { class: "flow-track" },
        h("i", { style: `width:${(100 * value) / scale}%;background:${color}` }),
      ),
    );
  return h(
    "table",
    { class: "flow-windows", "aria-label": "Activity in the last 13 and 4 complete weeks" },
    h(
      "thead",
      {},
      h(
        "tr",
        {},
        h("td", {}),
        h("th", { scope: "col" }, "13 wk"),
        h("th", { scope: "col" }, "4 wk"),
      ),
    ),
    h(
      "tbody",
      {},
      h(
        "tr",
        {},
        h("th", { scope: "row" }, "Opened"),
        bar(s.last13.opened, flowColor.opened),
        bar(s.last4.opened, flowColor.opened),
      ),
      h(
        "tr",
        {},
        h("th", { scope: "row" }, "Closed/merged"),
        bar(s.last13.closed, flowColor.closed),
        bar(s.last4.closed, flowColor.closed),
      ),
    ),
  );
}

function openChart(weeks: Summary["weeks"], scale: number) {
  const segments = weeks.flatMap((w) => {
    const title = `${fmtDate(w.weekEnd)}: ${w.openIssues} issues + ${w.openPrs} PRs = ${w.openIssues + w.openPrs} open`;
    return [
      { week: w.weekEnd, kind: "Issues", count: w.openIssues, title },
      { week: w.weekEnd, kind: "PRs", count: w.openPrs, title },
    ];
  });
  return Plot.plot({
    width: 230,
    height: 92,
    marginLeft: 24,
    marginRight: 16,
    marginBottom: 22,
    marginTop: 10,
    style: plotStyle,
    ariaLabel: "Open issues and PRs at the end of each of the last 13 complete weeks",
    color: {
      domain: openKinds.map((k) => k.label),
      range: openKinds.map((k) => k.color),
    },
    x: {
      type: "band",
      padding: 0.18,
      ticks: [weeks[0].weekEnd, weeks[6].weekEnd, weeks[12].weekEnd],
      tickFormat: d3.utcFormat("%b %-d"),
      label: null,
      tickSize: 0,
    },
    y: {
      domain: [0, scale],
      ticks: [0, scale],
      label: null,
      tickSize: 0,
    },
    marks: [
      Plot.ruleY([scale], { stroke: ink.grid, strokeDasharray: "2,2" }),
      Plot.ruleY([0], { stroke: ink.rule }),
      Plot.barY(segments, { x: "week", y: "count", fill: "kind", rx: 1.5, title: "title" }),
    ],
  });
}

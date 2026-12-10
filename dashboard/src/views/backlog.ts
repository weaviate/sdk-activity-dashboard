/** Section 04: Monthly backlog stacked by author group, aligned over diverging monthly flow. */
import * as d3 from "d3";
import * as Plot from "@observablehq/plot";
import type { Context } from "../context";
import { onResize } from "../context";
import { h, legend, replace, section } from "../dom";
import { backlogByGroup, monthlyFlow } from "../metrics";
import { flowColor, fmtMonth, groupColor, groupLabel, ink, plotStyle, sdkFallbackPalette, sdkPalette } from "../theme";

const MONTHS = 24;

export function backlog(ctx: Context): HTMLElement {
  const legendStrip = h(
    "div",
    { class: "legend-strip" },
    legend(
      [
        { label: groupLabel.community, color: groupColor.community },
        { label: groupLabel.org, color: groupColor.org },
        { label: groupLabel.team, color: groupColor.team },
      ],
      "Backlog",
    ),
    legend(
      [
        { label: "Opened", color: flowColor.opened },
        { label: "Closed", color: flowColor.closed },
        { label: "Current month", color: flowColor.partial },
      ],
      "Flow",
    ),
  );

  const root = section(
    "backlog",
    "04",
    "Backlog health",
    "Monthly backlog, arrivals and closures",
    "Stacked open backlog by author group above monthly arrivals and closures over 24 months. Each SDK uses its own vertical scale.",
    legendStrip,
  );

  // Balanced 2-top (Python, TypeScript) + 3-bottom (Go, Java, C#) grid.
  const primaryRow = h("div", { class: "backlog-row backlog-row-2" });
  const secondaryRow = h("div", { class: "backlog-row backlog-row-3" });

  for (const [i, sdk] of ctx.sdks.entries()) {
    const rows = ctx.rowsBySdk.get(sdk.id) ?? [];
    const levels = backlogByGroup(rows, ctx.asOf, MONTHS);
    const flow = monthlyFlow(rows, ctx.asOf, MONTHS);
    const isPrimary = sdk.id === "python" || sdk.id === "typescript";
    const color = sdkPalette[sdk.id] ?? sdkFallbackPalette[i % sdkFallbackPalette.length];

    // Latest point total for scannable card header badge.
    const latestMonth = levels.length ? levels[levels.length - 1].month.getTime() : 0;
    const latestOpen = d3.sum(
      levels.filter((d) => d.month.getTime() === latestMonth),
      (d) => d.count,
    );
    const lastComplete = [...flow].reverse().find((m) => !m.partial);
    const lastNet = lastComplete ? lastComplete.opened - lastComplete.closed : 0;
    const lastNetText = lastComplete
      ? `${fmtMonth(lastComplete.month).split(" ")[0]}: ${lastNet > 0 ? "+" : lastNet < 0 ? "−" : ""}${Math.abs(lastNet)}`
      : "";

    const body = h("div", { class: "chart" });
    const card = h(
      "figure",
      { class: "panel backlog-card" },
      h(
        "figcaption",
        { class: "panel-head pr-card-head" },
        h("h3", { class: "sdk-title-dot" }, h("span", { class: "sdk-dot", style: `--c:${color}`, "aria-hidden": "true" }), sdk.label),
        h(
          "div",
          { class: "backlog-badges" },
          h("span", { class: "mono-badge" }, `${latestOpen} in backlog`),
          lastNetText
            ? h(
                "span",
                { class: `delta-pill ${lastNet < 0 ? "is-good" : lastNet > 0 ? "is-warn" : "is-neutral"}`, title: "Net opened minus closed in the latest complete month" },
                lastNetText,
              )
            : null,
        ),
      ),
      body,
    );

    (isPrimary ? primaryRow : secondaryRow).append(card);
    onResize(body, (width) =>
      replace(
        body,
        h("p", { class: "chart-micro-label" }, "Open backlog by author"),
        levelChart(levels, width, ctx.asOf),
        h("p", { class: "chart-micro-label chart-micro-label-spaced" }, "Monthly flow · ↑ opened / ↓ closed"),
        flowChart(flow, width),
      ),
    );
  }

  root.append(primaryRow, secondaryRow);
  return root;
}

function levelChart(levels: ReturnType<typeof backlogByGroup>, width: number, asOf: Date) {
  const order = ["team", "org", "community"];
  return Plot.plot({
    width,
    height: 152,
    marginLeft: 34,
    marginRight: 8,
    marginTop: 8,
    marginBottom: 8,
    style: plotStyle,
    ariaLabel: "Monthly open backlog stacked by author group",
    x: { type: "utc", axis: null, domain: xDomain(asOf) },
    y: { grid: true, nice: true, ticks: 3, label: null, tickFormat: "d", tickSize: 0 },
    color: {
      domain: order,
      range: order.map((g) => groupColor[g as keyof typeof groupColor]),
    },
    marks: [
      Plot.areaY(levels, {
        x: "month",
        y: "count",
        fill: "group",
        z: "group",
        order,
        curve: "step-after",
        fillOpacity: 0.9,
      }),
      Plot.ruleY([0], { stroke: ink.rule }),
      Plot.tip(
        levels,
        Plot.pointerX(
          Plot.stackY({
            x: "month",
            y: "count",
            fill: "group",
            z: "group",
            order,
            channels: { Who: (d: { group: keyof typeof groupLabel }) => groupLabel[d.group] },
            title: (d: { month: Date; group: keyof typeof groupLabel; count: number }) =>
              `${fmtMonth(d.month)}\n${groupLabel[d.group]}: ${d.count} open`,
          }),
        ),
      ),
    ],
  });
}

function flowChart(flow: ReturnType<typeof monthlyFlow>, width: number) {
  const bars = flow.flatMap((m) => [
    { month: m.month, value: m.opened, kind: "Opened", partial: m.partial, m },
    { month: m.month, value: -m.closed, kind: "Closed", partial: m.partial, m },
  ]);
  return Plot.plot({
    width,
    height: 126,
    marginLeft: 34,
    marginRight: 8,
    marginTop: 6,
    marginBottom: 24,
    style: plotStyle,
    ariaLabel: "Monthly opened and closed item counts",
    x: {
      type: "band",
      tickFormat: (d: Date) => (d.getUTCMonth() === 0 ? String(d.getUTCFullYear()) : ""),
      tickSize: 0,
      label: null,
      padding: 0.2,
    },
    y: {
      grid: true,
      ticks: 4,
      tickFormat: (d: number) => String(Math.abs(d)),
      label: null,
      tickSize: 0,
    },
    marks: [
      Plot.barY(bars, {
        x: "month",
        y: "value",
        fill: barColor,
        rx: 1.5,
      }),
      Plot.ruleY([0], { stroke: ink.soft, strokeWidth: 1 }),
      Plot.tip(
        flow,
        Plot.pointerX({
          x: "month",
          y: 0,
          title: (m: ReturnType<typeof monthlyFlow>[number]) =>
            `${fmtMonth(m.month)}${m.partial ? " (in progress)" : ""}\nOpened ${m.opened} · Closed ${m.closed}\nNet ${m.opened - m.closed >= 0 ? "+" : ""}${m.opened - m.closed}`,
        }),
      ),
    ],
  });
}

function barColor(d: { partial: boolean; kind: string }): string {
  if (d.partial) return flowColor.partial;
  return d.kind === "Opened" ? flowColor.opened : flowColor.closed;
}

function xDomain(asOf: Date): [Date, Date] {
  const end = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() + 1, 1));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - MONTHS, 1));
  return [start, asOf];
}

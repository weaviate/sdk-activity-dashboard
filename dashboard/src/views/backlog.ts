/**
 * Backlog health: is each SDK falling behind, and is demand or completion the cause?
 *
 * Two aligned small-multiple rows per SDK share one time axis:
 *   1. backlog level, stacked by who opened the item (team / org / community);
 *   2. monthly flow, arrivals above zero and closures below, so a gap reads directly.
 * Each SDK keeps its own y scale (labelled) because volumes differ by ~10x;
 * a shared scale would flatten the smaller SDKs into lines.
 */
import * as Plot from "@observablehq/plot";
import type { Context } from "../context";
import { onResize } from "../context";
import { figure, h, legend, replace, section } from "../dom";
import { backlogByGroup, monthlyFlow } from "../metrics";
import { flowColor, fmtMonth, groupColor, groupLabel, ink, plotStyle } from "../theme";

const MONTHS = 24;

export function backlog(ctx: Context): HTMLElement {
  const root = section(
    "backlog",
    "Backlog health",
    "Who is falling behind, and why?",
    "Top: open backlog at each month end, split by who opened it. Bottom: items opened (above the line) and closed (below) each month. " +
      "When the teal bars keep out-reaching the green ones, the backlog grows. Each SDK has its own scale.",
  );
  const keys = h(
    "div",
    { class: "keys" },
    legend([
      { label: groupLabel.community, color: groupColor.community },
      { label: groupLabel.org, color: groupColor.org },
      { label: groupLabel.team, color: groupColor.team },
    ]),
    legend([
      { label: "Opened", color: flowColor.opened },
      { label: "Closed", color: flowColor.closed },
      { label: "Current month (incomplete)", color: ink.faint },
    ]),
  );
  const grid = h("div", { class: "multiples" });
  root.append(keys, grid);

  for (const sdk of ctx.sdks) {
    const rows = ctx.rowsBySdk.get(sdk.id) ?? [];
    const levels = backlogByGroup(rows, ctx.asOf, MONTHS);
    const flow = monthlyFlow(rows, ctx.asOf, MONTHS);
    const body = h("div", { class: "chart" });
    grid.append(figure(sdk.label, null, body));
    onResize(body, (width) => replace(body, levelChart(levels, width, ctx.asOf), flowChart(flow, width)));
  }
  return root;
}

function levelChart(levels: ReturnType<typeof backlogByGroup>, width: number, asOf: Date) {
  const order = ["team", "org", "community"];
  return Plot.plot({
    width,
    height: 150,
    marginLeft: 36,
    marginBottom: 6,
    style: plotStyle,
    x: { type: "utc", axis: null, domain: xDomain(asOf) },
    y: { grid: true, nice: true, ticks: 3, label: "Open", tickFormat: "d" },
    color: { domain: order, range: order.map((g) => groupColor[g as keyof typeof groupColor]) },
    marks: [
      Plot.areaY(levels, {
        x: "month",
        y: "count",
        fill: "group",
        z: "group",
        order,
        curve: "step-after",
        fillOpacity: 0.85,
      }),
      Plot.ruleY([0], { stroke: ink.faint }),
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
    height: 130,
    marginLeft: 36,
    style: plotStyle,
    x: { type: "band", tickFormat: (d: Date) => (d.getUTCMonth() === 0 ? String(d.getUTCFullYear()) : ""), tickSize: 0, label: null, padding: 0.18 },
    y: { grid: true, ticks: 4, tickFormat: (d: number) => String(Math.abs(d)), label: "↑ opened · closed ↓" },
    marks: [
      Plot.barY(bars, {
        x: "month",
        y: "value",
        fill: barColor,
        rx: 1.5,
      }),
      Plot.ruleY([0], { stroke: ink.muted }),
      Plot.tip(
        flow,
        Plot.pointerX({
          x: "month",
          y: 0,
          title: (m: ReturnType<typeof monthlyFlow>[number]) =>
            `${fmtMonth(m.month)}${m.partial ? " (so far)" : ""}\nOpened ${m.opened} · Closed ${m.closed}\nNet ${m.opened - m.closed >= 0 ? "+" : ""}${m.opened - m.closed}`,
        }),
      ),
    ],
  });
}

/** Grey out the incomplete current month so it is not read as a drop. */
function barColor(d: { partial: boolean; kind: string }): string {
  if (d.partial) return ink.faint;
  return d.kind === "Opened" ? flowColor.opened : flowColor.closed;
}

function xDomain(asOf: Date): [Date, Date] {
  const end = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() + 1, 1));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - MONTHS, 1));
  return [start, asOf];
}

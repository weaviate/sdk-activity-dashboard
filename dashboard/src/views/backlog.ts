/** Monthly open work and flow for issues and PRs, with one card per SDK. */
import * as Plot from "@observablehq/plot";
import { onResize, type Context } from "../context";
import { h, legend, replace, section } from "../dom";
import { monthlyOpenWork } from "../metrics";
import { flowColor, fmtMonth, groupColor, groupLabel, ink, plotStyle } from "../theme";
import type { Kind } from "../types";

const groups = ["staff", "community"] as const;
type Activity = ReturnType<typeof monthlyOpenWork>;

export function backlog(ctx: Context): HTMLElement {
  const root = section(
    "backlog", "02", "Repository activity", "Monthly open work, arrivals and closures",
    "Lines show open items by author at each month end. Bars count openings and closures in that month. Each SDK has its own vertical scale; the current month runs through the snapshot date.",
    h("div", { class: "legend-strip" },
      legend(groups.map((g) => ({ label: groupLabel[g], color: groupColor[g], marker: "line" })), "Open"),
      legend([
        { label: "Opened", color: flowColor.opened },
        { label: "Closed", color: flowColor.closed },
        { label: "Partial month", color: flowColor.partial },
      ], "Flow"),
    ),
  );

  for (const kind of ["issue", "pr"] as const) {
    const title = kind === "issue" ? "Issues" : "Pull requests";
    root.append(h("section", { class: "monthly-section" }, h("h3", {}, title),
      h("div", { class: "sdk-card-grid" }, ...ctx.sdks.map((sdk) => {
        const activity = monthlyOpenWork(ctx.rowsBySdk.get(sdk.id) ?? [], kind, ctx.asOf);
        return monthlyCard(sdk.label, kind, activity);
      })),
    ));
  }
  return root;
}

function monthlyCard(sdk: string, kind: Kind, activity: Activity) {
  const latest = activity[activity.length - 1];
  const closedLabel = kind === "issue" ? "closed" : "closed or merged";
  const chart = h("div", { class: "chart" });
  onResize(chart, (width) => {
    const shared = {
      width, marginLeft: 28, marginRight: 8, marginTop: 8, style: plotStyle,
      x: { type: "band" as const, domain: activity.map((m) => m.month), padding: 0.18, tickSize: 0, label: null },
    };
    const levels = activity.flatMap((m) => groups.map((group) => ({
      month: m.month, group, count: m[group],
      title: `${fmtMonth(m.month)}${m.partial ? " (partial)" : ""}\n${groupLabel[group]}: ${m[group]} open`,
    })));
    const bars = activity.flatMap((m) => [
      { month: m.month, count: m.opened, color: m.partial ? flowColor.partial : flowColor.opened, title: `${fmtMonth(m.month)}${m.partial ? " (partial)" : ""}: ${m.opened} opened` },
      { month: m.month, count: -m.closed, color: m.partial ? flowColor.partial : flowColor.closed, title: `${fmtMonth(m.month)}${m.partial ? " (partial)" : ""}: ${m.closed} ${closedLabel}` },
    ]);
    replace(chart,
      h("p", { class: "chart-micro-label" }, "Community or internal"),
      Plot.plot({
        ...shared, height: 120, marginBottom: 6,
        ariaLabel: `${sdk}: open ${kind === "issue" ? "issues" : "PRs"} by author`,
        x: { ...shared.x, axis: null },
        y: { domain: [0, Math.max(1, ...levels.map((d) => d.count))], grid: true, ticks: 3, label: null },
        color: { domain: groups, range: groups.map((g) => groupColor[g]) },
        marks: [
          Plot.ruleY([0], { stroke: ink.rule }),
          Plot.lineY(levels, { x: "month", y: "count", stroke: "group", strokeWidth: 2 }),
          Plot.dot(levels, { x: "month", y: "count", fill: "group", r: 2, title: "title" }),
        ],
      }),
      h("p", { class: "chart-micro-label chart-micro-label-spaced" }, `↑ Opened / ↓ ${closedLabel}`),
      Plot.plot({
        ...shared, height: 114, marginBottom: 25,
        ariaLabel: `${sdk}: monthly ${kind === "issue" ? "issue" : "PR"} openings and closures`,
        x: { ...shared.x, ticks: [activity[0].month, activity[Math.floor(activity.length / 2)].month, latest.month],
          tickFormat: (d: Date) => fmtMonth(d).replace(/ 20/, " ’") },
        y: { grid: true, ticks: 4, tickFormat: (d: number) => String(Math.abs(d)), label: null },
        color: { type: "identity" },
        marks: [
          Plot.barY(bars, { x: "month", y: "count", fill: "color", title: "title" }),
          Plot.ruleY([0], { stroke: ink.soft }),
        ],
      }),
    );
  });
  return h("figure", { class: "panel monthly-card" },
    h("figcaption", { class: "panel-head pr-card-head" }, h("h4", {}, sdk),
      h("span", { class: "mono-badge" }, `${latest.staff + latest.community} open`)),
    chart,
  );
}

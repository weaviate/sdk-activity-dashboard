/** Monthly open work and arrivals by author group, with one card per SDK and item kind. */
import * as Plot from "@observablehq/plot";
import { onResize, type Context } from "../context";
import { h, legend, replace, section } from "../dom";
import { monthlyOpenWork } from "../metrics";
import { fmtMonth, groupLabel, ink, monthlyColor, monthlyPartialColor, plotStyle } from "../theme";
import type { Kind } from "../types";

const groups = ["staff", "community"] as const;
const kindLabel = { issue: "Issues", pr: "PRs" } as const;
type Activity = ReturnType<typeof monthlyOpenWork>;

export function backlog(ctx: Context): HTMLElement {
  const root = section(
    "backlog", "02", "Repository activity", "Monthly open work and arrivals",
    "Lines show how many items each group had open at month end. Bars count new items opened each month, with community above Weaviate staff on the same scale within each card. Grey bars count arrivals in the partial month through the snapshot date.",
  );

  for (const kind of ["issue", "pr"] as const) {
    const colors = monthlyColor[kind];
    root.append(h("section", { id: `monthly-${kind}`, class: "monthly-section", "aria-label": kindLabel[kind] },
      h("div", { class: "legend-strip" },
        legend([
          { label: groupLabel.staff, color: colors.staff, marker: "line" },
          { label: groupLabel.community, color: colors.community, marker: "dashed" },
        ], "Open"),
        legend([
          { label: groupLabel.community, color: colors.community },
          { label: groupLabel.staff, color: colors.staff },
          { label: `${fmtMonth(ctx.asOf)} (partial)`, color: monthlyPartialColor },
        ], "Opened"),
      ),
      h("div", { class: "sdk-card-grid" }, ...ctx.sdks.map((sdk) => {
        const activity = monthlyOpenWork(ctx.rowsBySdk.get(sdk.id) ?? [], kind, ctx.asOf);
        return monthlyCard(sdk.label, kind, activity);
      })),
    ));
  }
  return root;
}

function monthlyCard(sdk: string, kind: Kind, activity: Activity) {
  const colors = monthlyColor[kind];
  const latest = activity[activity.length - 1];
  const maxArrivals = Math.max(1, ...activity.flatMap((m) => [m.openedByGroup.community, m.openedByGroup.staff]));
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
    replace(chart,
      h("p", { class: "chart-micro-label" }, "Open items by author group"),
      Plot.plot({
        ...shared, height: 120, marginBottom: 6,
        ariaLabel: `${sdk}: open ${kind === "issue" ? "issues" : "PRs"} by author`,
        x: { ...shared.x, axis: null },
        y: { domain: [0, Math.max(1, ...levels.map((d) => d.count))], grid: true, ticks: 3, label: null },
        color: { domain: groups, range: groups.map((g) => colors[g]) },
        marks: [
          Plot.ruleY([0], { stroke: ink.rule }),
          ...groups.map((group) => Plot.lineY(activity, {
            x: "month", y: group, stroke: colors[group], strokeWidth: 2,
            strokeDasharray: group === "community" ? "4 3" : undefined,
          })),
          Plot.dot(levels, { x: "month", y: "count", fill: "group", r: 2, title: "title" }),
        ],
      }),
      ...(["community", "staff"] as const).flatMap((group) => {
        const heading = group === "community" ? "Opened by community" : "Opened by Weaviate staff";
        const showMonths = group === "staff";
        const marginBottom = showMonths ? 36 : 4;
        const describe = (m: Activity[number]) => `${fmtMonth(m.month)}${m.partial ? " (partial)" : ""}: ${m.openedByGroup[group]} opened by ${groupLabel[group]}`;
        return [
          h("p", { class: "chart-micro-label chart-micro-label-spaced" }, heading),
          Plot.plot({
            ...shared, height: 66 + marginBottom, marginBottom,
            ariaLabel: `${sdk}: ${kindLabel[kind]} ${heading.toLowerCase()}`,
            x: showMonths ? { ...shared.x, ticks: [activity[0].month, activity[Math.floor(activity.length / 2)].month, latest.month],
              tickFormat: (d: Date) => fmtMonth(d).replace(/ 20/, " ’") + (latest.partial && +d === +latest.month ? "\n(partial)" : "") } : { ...shared.x, axis: null },
            y: { domain: [0, maxArrivals], grid: true, ticks: [0, maxArrivals], label: null },
            color: { type: "identity" },
            marks: [
              Plot.barY(activity, {
                x: "month", y: (m: Activity[number]) => m.openedByGroup[group],
                fill: (m: Activity[number]) => m.partial ? monthlyPartialColor : colors[group],
                title: describe, ariaLabel: describe,
              }),
              Plot.ruleY([0], { stroke: ink.rule }),
            ],
          }),
        ];
      }),
    );
  });
  return h("figure", { class: "panel monthly-card" },
    h("figcaption", { class: "panel-head pr-card-head" }, h("h3", {}, `${kindLabel[kind]} - ${sdk}`),
      h("span", { class: "mono-badge" }, `${latest.staff + latest.community} open`)),
    chart,
  );
}

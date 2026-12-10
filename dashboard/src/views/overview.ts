/** Repository activity and the issues and PRs still open at each week end. */
import * as Plot from "@observablehq/plot";
import * as d3 from "d3";
import type { Context } from "../context";
import { h, legend } from "../dom";
import { repoOverview } from "../metrics";
import { flowColor, fmtDate, ink, plotStyle } from "../theme";
import type { Sdk } from "../types";

const languageLogos = import.meta.glob<string>("../assets/languages/*.svg", { eager: true, import: "default" });
type Summary = ReturnType<typeof repoOverview>;
const openKinds = [{ label: "Issues", color: "var(--c-good)" }, { label: "PRs", color: "var(--violet)" }];

export function overview(ctx: Context): HTMLElement {
  const repos = ctx.sdks.map((sdk) => ({ sdk, summary: repoOverview(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf) }));
  const totalScale = Math.max(1, ...repos.flatMap(({ summary }) => [summary.last13.opened, summary.last13.closed]));
  const openScale = Math.max(1, ...repos.flatMap(({ summary }) => summary.weeks.map((w) => w.openIssues + w.openPrs)));
  return h(
    "section", { id: "overview", class: "section overview" },
    h("header", { class: "section-head" }, h("p", { class: "eyebrow" }, "At a glance"), h("h2", {}, "State of the repos")),
    h("div", { class: "cards" }, ...repos.map(({ sdk, summary }) => card(sdk, summary, totalScale, openScale))),
  );
}

function card(sdk: Sdk, s: Summary, totalScale: number, openScale: number): HTMLElement {
  const logo = languageLogos[`../assets/languages/${sdk.id}.svg`];
  return h(
    "article", { class: "card" },
    h("h3", {}, h("a", { class: "repo", href: `https://github.com/${sdk.repo}`, target: "_blank", rel: "noopener" },
      logo ? h("img", { src: logo, alt: sdk.label, class: "language-logo" }) : sdk.label,
      sdk.repo.split("/")[1],
    )),
    h("div", {}, h("p", { class: "big" }, s.openIssues + s.openPrs),
      h("p", { class: "label" }, `Open now · ${s.openIssues} issues + ${s.openPrs} PRs`)),
    h("figure", { class: "repo-chart" }, h("figcaption", {}, "Opened vs. closed"), flowTable(s, totalScale)),
    h("figure", { class: "repo-chart" }, h("figcaption", {}, "Issues and PRs still open each Sunday"),
      legend(openKinds), openChart(s.weeks, openScale)),
  );
}

function flowTable(s: Summary, scale: number) {
  const bar = (value: number, color: string) => h("td", {}, h("b", {}, value),
    h("i", { style: `width:${100 * value / scale}%;background:${color}` }));
  return h("table", { class: "flow-windows", "aria-label": "Activity in the last 13 and 4 complete weeks" },
    h("thead", {}, h("tr", {}, h("td", {}), h("th", { scope: "col" }, "13 weeks"), h("th", { scope: "col" }, "4 weeks"))),
    h("tbody", {}, h("tr", {}, h("th", { scope: "row" }, "Opened"), bar(s.last13.opened, flowColor.opened), bar(s.last4.opened, flowColor.opened)),
      h("tr", {}, h("th", { scope: "row" }, "Closed/merged"), bar(s.last13.closed, flowColor.closed), bar(s.last4.closed, flowColor.closed))));
}

function openChart(weeks: Summary["weeks"], scale: number) {
  const segments = weeks.flatMap((w) => {
    const title = `${fmtDate(w.weekEnd)}: ${w.openIssues} issues + ${w.openPrs} PRs = ${w.openIssues + w.openPrs} open`;
    return [{ week: w.weekEnd, kind: "Issues", count: w.openIssues, title }, { week: w.weekEnd, kind: "PRs", count: w.openPrs, title }];
  });
  return Plot.plot({
    width: 220, height: 82, marginLeft: 24, marginRight: 20, marginBottom: 20, marginTop: 8,
    style: plotStyle, ariaLabel: "Open issues and PRs at the end of each of the last 13 complete weeks",
    color: { domain: openKinds.map((k) => k.label), range: openKinds.map((k) => k.color) },
    x: { type: "band", ticks: [weeks[0].weekEnd, weeks[6].weekEnd, weeks[12].weekEnd], tickFormat: d3.utcFormat("%b %-d"), label: null, tickSize: 0 },
    y: { domain: [0, scale], ticks: [0, scale], label: null, tickSize: 0 },
    marks: [Plot.ruleY([0, scale], { stroke: ink.grid }),
      Plot.barY(segments, { x: "week", y: "count", fill: "kind", title: "title" })],
  });
}

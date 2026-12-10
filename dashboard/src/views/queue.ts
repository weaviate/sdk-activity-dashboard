/** Recent first-response trends and the current open queue by SDK. */
import * as d3 from "d3";
import * as Plot from "@observablehq/plot";
import { onResize, type Context } from "../context";
import { figure, h, legend, replace, section } from "../dom";
import { ISSUE_WAIT_WEEKS, MIN_RATE_N, RESPONSE_TARGET_DAYS, composition, firstReplyTrend, weeklyRepoActivity, type Composition } from "../metrics";
import { fmtDate, fmtPct, ink, plotStyle, statusColor, statusLabel } from "../theme";

const queueOrder = ["noFirstReply", "teamFollowUp", "waitingOnContributor", "teamWip"] as const;
const OPEN_HISTORY_WEEKS = 26;
const shortDate = d3.utcFormat("%b %-d");
const ageGroups = [
  { label: `Waiting ≤ ${RESPONSE_TARGET_DAYS} days`, color: "var(--c-team)" },
  { label: `Waiting > ${RESPONSE_TARGET_DAYS} days`, color: "var(--c-followup)" },
];
type Trend = ReturnType<typeof firstReplyTrend>;

export function queue(ctx: Context): HTMLElement {
  const root = section("queue", "Queue & turnaround", "Open work and first replies");
  const repos = ctx.sdks.map((sdk) => {
    const rows = ctx.rowsBySdk.get(sdk.id) ?? [];
    return { label: sdk.label, trend: firstReplyTrend(rows, ctx.asOf), mix: composition(rows, ctx.asOf),
      activity: weeklyRepoActivity(rows, ctx.asOf, OPEN_HISTORY_WEEKS) };
  });
  const maxWaiting = Math.max(1, ...repos.flatMap(({ trend }) => trend.weeks.map((w) => w.total)));
  root.append(
    h("div", { class: "split" },
      figure("All open issues and non-draft PRs by SDK", `As of ${fmtDate(ctx.asOf)} · team and external authors`,
        legend(queueOrder.map((key) => ({ label: statusLabel[key], color: statusColor[key] }))), queueBars(repos),
        h("footer", { class: "note queue-footnote" },
          h("strong", {}, statusLabel.teamFollowUp), ": someone outside the SDK team replied after the team. ",
          h("strong", {}, statusLabel.waitingOnContributor), ": the SDK team replied last. ",
          "Both labels ignore bots and describe reply order, not who owns the next step.")),
      openCountHistory(repos)),
    h("div", { class: "split" },
      figure("External issues still waiting for a first team response", `At each Sunday close · last ${ISSUE_WAIT_WEEKS} complete weeks`,
        legend(ageGroups), h("div", { class: "reply-weeks" }, ...repos.map(({ label, trend }) => waitingPanel(label, trend, maxWaiting)))),
      figure(`Did new arrivals get a reply within ${RESPONSE_TARGET_DAYS} days?`,
        "External issues and PRs in two four-week windows. Each arrival has had a full week to receive a reply.", rateComparison(repos))),
  );
  return root;
}

function openCountHistory(repos: { label: string; activity: ReturnType<typeof weeklyRepoActivity> }[]) {
  const colors = ["var(--c-opened)", "var(--c-closed)", "var(--c-good)", "var(--violet)", "var(--muted)"];
  const points = repos.flatMap(({ label, activity }) => activity.map((w) => ({
    sdk: label, date: w.weekEnd, total: w.openIssues + w.openPrs,
    title: `${label}, ${fmtDate(w.weekEnd)}: ${w.openIssues + w.openPrs} open (${w.openIssues} issues + ${w.openPrs} PRs)`,
  })));
  const body = h("div", { class: "chart" });
  onResize(body, (width) => replace(body, Plot.plot({
    width, height: 216, marginLeft: 32, marginRight: 22, style: plotStyle,
    ariaLabel: "Weekly count of open issues and PRs by SDK",
    x: { type: "utc", label: null, ticks: width < 400 ? 3 : 6, tickFormat: shortDate },
    y: { zero: true, grid: true, label: "Open items", ticks: 5 },
    color: { domain: repos.map((r) => r.label), range: colors },
    marks: [Plot.lineY(points, { x: "date", y: "total", stroke: "sdk" }),
      Plot.dot(points, { x: "date", y: "total", fill: "sdk", r: 2, title: "title" })],
  })));
  return figure("Open issues and PRs over time", `At each Sunday close · last ${OPEN_HISTORY_WEEKS} complete weeks · excludes current draft PRs`,
    legend(repos.map(({ label }, i) => ({ label, color: colors[i % colors.length] }))), body);
}

function waitingPanel(label: string, trend: Trend, scale: number) {
  const { weeks } = trend;
  const before = weeks[weeks.length - 5];
  const last = weeks[weeks.length - 1];
  const delta = last.total - before.total;
  const values = weeks.flatMap((w) => {
    const title = `${fmtDate(w.weekEnd)}: ${w.total} waiting, ${w.overdue} over ${RESPONSE_TARGET_DAYS} days`;
    return [{ week: w.weekEnd, low: 0, high: w.withinTarget, age: ageGroups[0].label, title },
      { week: w.weekEnd, low: w.withinTarget, high: w.total, age: ageGroups[1].label, title }];
  });
  const plot = Plot.plot({ width: 225, height: 110, marginLeft: 23, marginRight: 18, marginBottom: 20, style: plotStyle,
    ariaLabel: `${label}: external issues waiting for a first response at week end`,
    x: { type: "band", ticks: [weeks[0].weekEnd, weeks[Math.floor(weeks.length / 2)].weekEnd, last.weekEnd], tickFormat: shortDate, tickSize: 0, label: null },
    y: { domain: [0, scale], ticks: [0, scale], tickSize: 0, label: null },
    color: { domain: ageGroups.map((g) => g.label), range: ageGroups.map((g) => g.color) },
    marks: [Plot.ruleY([0, scale], { stroke: ink.grid }), Plot.barY(values, { x: "week", y1: "low", y2: "high", fill: "age", title: "title" })],
  });
  return h("div", { class: "reply-week" }, h("h4", {}, label), plot,
    h("p", {}, h("strong", {}, `${before.total} → ${last.total}`), ` waiting (${delta > 0 ? "+" : ""}${delta} in 4 weeks)`),
    h("p", { class: "note" }, `${trend.arrived} arrivals · ${trend.replied} first responses · ${trend.closedUnanswered} closed without one`));
}

function rateComparison(repos: { label: string; trend: Trend }[]) {
  if (!repos.length) return h("p", {}, "No repositories");
  const heading = (label: string, c: Trend["latest"]) => h("th", { scope: "col" }, label,
    h("small", {}, `${shortDate(c.from)} – ${shortDate(d3.utcDay.offset(c.until, -1))}`));
  const cell = (c: Trend["latest"]) => {
    if (!c.eligible) return h("td", {}, "No eligible items");
    const fraction = `${c.answered}/${c.eligible}`;
    if (c.eligible < MIN_RATE_N) return h("td", {}, fraction);
    const pct = fmtPct(c.answered / c.eligible);
    return h("td", {}, h("b", {}, pct), ` (${fraction})`, h("div", { class: "reply-rate-track" }, h("i", { style: `width:${pct}` })));
  };
  return h("table", { class: "reply-rates" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "SDK"),
    heading("Previous", repos[0].trend.previous), heading("Latest", repos[0].trend.latest))),
    h("tbody", {}, ...repos.map(({ label, trend }) => h("tr", {}, h("th", { scope: "row" }, label), cell(trend.previous), cell(trend.latest)))));
}

function queueBars(rows: { label: string; mix: Composition }[]): HTMLElement {
  const total = (mix: Composition) => d3.sum(queueOrder, (key) => mix[key]);
  const scale = Math.max(1, ...rows.map(({ mix }) => total(mix)));
  return h("div", { class: "hbars" }, ...rows.map(({ label, mix }) => {
    const description = queueOrder.map((key) => `${mix[key]} ${statusLabel[key].toLowerCase()}`).join(", ");
    return h("div", { class: "hbar-row" }, h("span", { class: "hbar-label" }, label),
      h("div", { class: "hbar-track" },
        h("div", { class: "hbar", style: `width:${100 * total(mix) / scale}%`, role: "img", "aria-label": `${label}: ${description}` },
          ...queueOrder.map((key) => mix[key] ? h("span", { style: `flex:${mix[key]};background:${statusColor[key]}`, title: `${statusLabel[key]}: ${mix[key]}` },
            mix[key] / scale >= 0.05 ? String(mix[key]) : "") : null)),
        h("span", { class: "hbar-total" }, total(mix))));
  }));
}

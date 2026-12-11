/** Section 04: Recent first-response trends and the current open queue by SDK. */
import * as d3 from "d3";
import * as Plot from "@observablehq/plot";
import type { Context } from "../context";
import { figure, h, legend, section } from "../dom";
import {
  ISSUE_WAIT_WEEKS,
  MIN_RATE_N,
  RESPONSE_TARGET_DAYS,
  composition,
  firstReplyTrend,
  responseCohorts,
  type ResponseCohort,
  type Composition,
} from "../metrics";
import {
  fmtDate,
  fmtQuarter,
  ink,
  plotStyle,
  replyRateBands,
  sdkFallbackPalette,
  sdkPalette,
  statusColor,
  statusLabel,
} from "../theme";

const queueOrder = ["noFirstReply", "teamFollowUp", "waitingOnContributor", "teamWip"] as const;
const shortDate = d3.utcFormat("%b %-d");
const ageGroups = [
  { label: `Waiting ≤ ${RESPONSE_TARGET_DAYS} days`, color: statusColor.teamWip },
  { label: `Waiting > ${RESPONSE_TARGET_DAYS} days`, color: statusColor.teamFollowUp },
];

type Trend = ReturnType<typeof firstReplyTrend>;

export function queue(ctx: Context): HTMLElement {
  const root = section(
    "queue",
    "04",
    "Queue & turnaround",
    "Open work and first replies",
    "Who replied last on open items, how long issues have waited, and how often new arrivals get a maintainer response within 7 days.",
  );

  const repos = ctx.sdks.map((sdk, i) => {
    const rows = ctx.rowsBySdk.get(sdk.id) ?? [];
    return {
      id: sdk.id,
      label: sdk.label,
      color: sdkPalette[sdk.id] ?? sdkFallbackPalette[i % sdkFallbackPalette.length],
      trend: firstReplyTrend(rows, ctx.asOf),
      mix: composition(rows, ctx.asOf),
      cohorts: responseCohorts(rows, ctx.asOf),
    };
  });

  const maxWaiting = Math.max(1, ...repos.flatMap(({ trend }) => trend.weeks.map((w) => w.total)));

  const queueBreakdownPanel = figure(
    "All open issues and non-draft PRs by SDK",
    `As of ${fmtDate(ctx.asOf)} · all authors`,
    legend(queueOrder.map((key) => ({ label: statusLabel[key], color: statusColor[key], marker: "dot" }))),
    queueBars(repos),
    h(
      "footer",
      { class: "callout-footnote" },
      h(
        "p",
        {},
        h("strong", {}, statusLabel.teamFollowUp),
        ": someone outside the maintainer roster replied after a maintainer. ",
        h("strong", {}, statusLabel.waitingOnContributor),
        ": a maintainer replied last. Both labels ignore bots and describe reply order, not who owns the next step.",
      ),
    ),
  );

  const waitingPanelFull = h(
    "figure",
    { class: "panel" },
    h(
      "figcaption",
      { class: "panel-head panel-head-split" },
      h(
        "div",
        {},
        h("h3", {}, "External issues still waiting for a first maintainer response"),
        h("p", { class: "note" }, `At each Sunday close · last ${ISSUE_WAIT_WEEKS} complete weeks · shared y-scale across SDKs`),
      ),
      legend(ageGroups),
    ),
    h(
      "div",
      { class: "reply-weeks-strip" },
      ...repos.map(({ label, color, trend }) => waitingCard(label, color, trend, maxWaiting)),
    ),
  );

  const ratePanelFull = figure(
    `Did new arrivals get a reply within ${RESPONSE_TARGET_DAYS} days?`,
    `Issues and PRs opened outside the maintainer roster, by arrival quarter. Each cell shows answered / eligible after a full week. Darker blue means a higher reply rate. Fewer than ${MIN_RATE_N} eligible arrivals: counts only. A dash means no eligible arrivals.`,
    legend([...replyRateBands], "7-day reply rate"),
    quarterlyRates(repos),
  );

  root.append(
    h("div", { class: "queue-panels" },
      queueBreakdownPanel,
      waitingPanelFull,
      ratePanelFull,
    ),
  );
  return root;
}

function waitingCard(label: string, color: string, trend: Trend, scale: number) {
  const { weeks } = trend;
  const before = weeks[weeks.length - 5];
  const last = weeks[weeks.length - 1];
  const delta = last.total - before.total;
  let deltaClass = "is-neutral";
  if (delta < 0) deltaClass = "is-good";
  if (delta > 0) deltaClass = "is-alert";
  const deltaText = delta === 0 ? "0" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`;

  const values = weeks.flatMap((w) => {
    const title = `${fmtDate(w.weekEnd)}: ${w.total} waiting (${w.overdue} over ${RESPONSE_TARGET_DAYS} days)`;
    return [
      { week: w.weekEnd, low: 0, high: w.withinTarget, age: ageGroups[0].label, title },
      { week: w.weekEnd, low: w.withinTarget, high: w.total, age: ageGroups[1].label, title },
    ];
  });

  const plot = Plot.plot({
    width: 240,
    height: 118,
    marginLeft: 24,
    marginRight: 16,
    marginBottom: 22,
    marginTop: 8,
    style: plotStyle,
    ariaLabel: `${label}: external issues waiting for a first response at week end`,
    x: {
      type: "band",
      padding: 0.14,
      ticks: [weeks[0].weekEnd, weeks[Math.floor(weeks.length / 2)].weekEnd, last.weekEnd],
      tickFormat: shortDate,
      tickSize: 0,
      label: null,
    },
    y: {
      domain: [0, scale],
      ticks: [0, scale],
      tickSize: 0,
      label: null,
    },
    color: {
      domain: ageGroups.map((g) => g.label),
      range: ageGroups.map((g) => g.color),
    },
    marks: [
      Plot.ruleY([scale], { stroke: ink.grid, strokeDasharray: "2,2" }),
      Plot.ruleY([0], { stroke: ink.rule }),
      Plot.barY(values, { x: "week", y1: "low", y2: "high", fill: "age", rx: 1, title: "title" }),
    ],
  });

  return h(
    "div",
    { class: "reply-week-col" },
    h(
      "div",
      { class: "reply-week-head" },
      h("h4", { class: "sdk-title-dot" }, h("span", { class: "sdk-dot", style: `--c:${color}`, "aria-hidden": "true" }), label),
      h(
        "span",
        { class: `delta-pill ${deltaClass}`, title: "4-week change in waiting issues" },
        `${deltaText} in 4 wk`,
      ),
    ),
    plot,
    h(
      "p",
      { class: "reply-week-meta" },
      h("span", {}, `${trend.arrived} arrived · ${trend.replied} replied`),
      h("span", {}, `${trend.closedUnanswered} closed without reply`),
    ),
  );
}

function quarterlyRates(repos: { label: string; cohorts: ResponseCohort[] }[]) {
  if (!repos.length) return h("p", {}, "No repositories");
  const cell = ({ responded, eligible }: ResponseCohort) => {
    if (!eligible) return h("td", { class: "rate-empty", "aria-label": "No eligible items", title: "No eligible items" }, "–");
    const fraction = `${responded}/${eligible}`;
    if (eligible < MIN_RATE_N) return h("td", {}, fraction);

    const percent = Math.round(100 * responded / eligible);
    const band = replyRateBands[Math.min(Math.floor(percent / 20), replyRateBands.length - 1)];
    return h("td", { class: "rate-measured", style: `background-color:${band.color};color:${band.text}` },
      fraction, h("small", { class: "quarter-rate" }, `${percent}%`));
  };
  return h("div", { class: "table-wrap" },
    h("table", { class: "reply-rates", "aria-label": "First maintainer response within 7 days by arrival quarter" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "SDK"), ...repos[0].cohorts.map((c) =>
        h("th", { scope: "col" }, fmtQuarter(c.quarter), c.partial ? h("small", { class: "th-sub" }, "Partial") : null)))),
      h("tbody", {}, ...repos.map(({ label, cohorts }) =>
        h("tr", {}, h("th", { scope: "row", class: "sdk-row-th" }, label), ...cohorts.map(cell)))),
    ));
}

function queueBars(rows: { label: string; mix: Composition }[]): HTMLElement {
  const total = (mix: Composition) => d3.sum(queueOrder, (key) => mix[key]);
  const scale = Math.max(1, ...rows.map(({ mix }) => total(mix)));

  return h(
    "div",
    { class: "hbars" },
    ...rows.map(({ label, mix }) => {
      const sum = total(mix);
      const description = queueOrder.map((key) => `${mix[key]} ${statusLabel[key].toLowerCase()}`).join(", ");
      return h(
        "div",
        { class: "hbar-row" },
        h("span", { class: "hbar-label" }, label),
        h(
          "div",
          { class: "hbar-track" },
          h(
            "div",
            {
              class: "hbar",
              style: `width:${(100 * sum) / scale}%`,
              role: "img",
              "aria-label": `${label}: ${description}`,
            },
            ...queueOrder.map((key) =>
              mix[key]
                ? h(
                    "span",
                    {
                      style: `flex:${mix[key]};background:${statusColor[key]}`,
                      title: `${statusLabel[key]}: ${mix[key]}`,
                    },
                    mix[key] / scale >= 0.055 ? String(mix[key]) : "",
                  )
                : null,
            ),
          ),
          h("span", { class: "hbar-total" }, sum),
        ),
      );
    }),
  );
}

/** Section 02: Recent first-response trends and the current open queue by SDK. */
import * as d3 from "d3";
import * as Plot from "@observablehq/plot";
import { onResize, type Context } from "../context";
import { figure, h, legend, replace, section } from "../dom";
import {
  ISSUE_WAIT_WEEKS,
  MIN_RATE_N,
  RESPONSE_TARGET_DAYS,
  composition,
  firstReplyTrend,
  weeklyRepoActivity,
  type Composition,
} from "../metrics";
import {
  fmtDate,
  fmtPct,
  ink,
  plotStyle,
  sdkFallbackPalette,
  sdkPalette,
  statusColor,
  statusLabel,
} from "../theme";

const queueOrder = ["noFirstReply", "teamFollowUp", "waitingOnContributor", "teamWip"] as const;
const OPEN_HISTORY_WEEKS = 26;
const shortDate = d3.utcFormat("%b %-d");
const ageGroups = [
  { label: `Waiting ≤ ${RESPONSE_TARGET_DAYS} days`, color: statusColor.teamWip },
  { label: `Waiting > ${RESPONSE_TARGET_DAYS} days`, color: statusColor.teamFollowUp },
];

type Trend = ReturnType<typeof firstReplyTrend>;

export function queue(ctx: Context): HTMLElement {
  const root = section(
    "queue",
    "02",
    "Queue & turnaround",
    "Open work and first replies",
    "How open issues and non-draft PRs split by waiting state, how total open volume moved over 26 weeks, and how reliably new arrivals receive a first reply within 7 days.",
  );

  const repos = ctx.sdks.map((sdk, i) => {
    const rows = ctx.rowsBySdk.get(sdk.id) ?? [];
    return {
      id: sdk.id,
      label: sdk.label,
      color: sdkPalette[sdk.id] ?? sdkFallbackPalette[i % sdkFallbackPalette.length],
      trend: firstReplyTrend(rows, ctx.asOf),
      mix: composition(rows, ctx.asOf),
      activity: weeklyRepoActivity(rows, ctx.asOf, OPEN_HISTORY_WEEKS),
    };
  });

  const maxWaiting = Math.max(1, ...repos.flatMap(({ trend }) => trend.weeks.map((w) => w.total)));

  // Row 1: Queue breakdown + 26-week open history (balanced 2-column split)
  const queueBreakdownPanel = figure(
    "All open issues and non-draft PRs by SDK",
    `As of ${fmtDate(ctx.asOf)} · team and external authors`,
    legend(queueOrder.map((key) => ({ label: statusLabel[key], color: statusColor[key], marker: "dot" }))),
    queueBars(repos),
    h(
      "footer",
      { class: "callout-footnote" },
      h(
        "p",
        {},
        h("strong", {}, statusLabel.teamFollowUp),
        ": someone outside the SDK team replied after the team. ",
        h("strong", {}, statusLabel.waitingOnContributor),
        ": the SDK team replied last. Both labels ignore bots and describe reply order, not who owns the next step.",
      ),
    ),
  );

  // Row 2: Full-width 5-column aligned waiting strip (eliminates height mismatch & orphan slot)
  const waitingPanelFull = h(
    "figure",
    { class: "panel panel-wide" },
    h(
      "figcaption",
      { class: "panel-head panel-head-split" },
      h(
        "div",
        {},
        h("h3", {}, "External issues still waiting for a first team response"),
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

  // Row 3: Full-width 7-day reply scorecard (clean, balanced, zero dead space)
  const ratePanelFull = figure(
    `Did new arrivals get a reply within ${RESPONSE_TARGET_DAYS} days?`,
    "External issues and PRs in two adjacent four-week windows. Each arrival has had a full week to receive a reply.",
    rateComparison(repos),
  );

  root.append(
    h("div", { class: "split-2" }, queueBreakdownPanel, openCountHistory(repos)),
    waitingPanelFull,
    ratePanelFull,
  );
  return root;
}

function openCountHistory(
  repos: { label: string; color: string; activity: ReturnType<typeof weeklyRepoActivity> }[],
) {
  const points = repos.flatMap(({ label, activity }) =>
    activity.map((w) => ({
      sdk: label,
      date: w.weekEnd,
      total: w.openIssues + w.openPrs,
      title: `${label} · ${fmtDate(w.weekEnd)}\n${w.openIssues + w.openPrs} open (${w.openIssues} issues + ${w.openPrs} PRs)`,
    })),
  );

  const lastPoints = repos
    .map(({ label, color, activity }) => {
      const last = activity[activity.length - 1];
      return {
        sdk: label,
        color,
        date: last.weekEnd,
        total: last.openIssues + last.openPrs,
      };
    })
    .filter((d) => d.date);

  const maxY = Math.max(10, ...points.map((p) => p.total));
  const yCeiling = Math.ceil(maxY / 10) * 10;

  const body = h("div", { class: "chart" });
  onResize(body, (width) => {
    const height = 248;
    const marginTop = 10;
    const marginBottom = 26;
    const marginLeft = 34;
    const showEndLabels = width >= 380;
    const marginRight = showEndLabels ? 104 : 18;
    const plotHeight = height - marginTop - marginBottom;

    // De-overlap direct end labels in pixel space so Go & C# stay crisp and distinct.
    const yScale = d3.scaleLinear().domain([0, yCeiling]).range([plotHeight, 0]);
    const positioned = lastPoints
      .map((d) => ({ ...d, py: yScale(d.total) }))
      .sort((a, b) => a.py - b.py);
    const minGap = 15;
    for (let i = 1; i < positioned.length; i++) {
      if (positioned[i].py - positioned[i - 1].py < minGap) {
        positioned[i].py = positioned[i - 1].py + minGap;
      }
    }
    // Keep within bottom plot bound by nudging upward if needed.
    for (let i = positioned.length - 1; i >= 0; i--) {
      if (positioned[i].py > plotHeight - 4) {
        positioned[i].py = plotHeight - 4;
      }
      if (i > 0 && positioned[i].py - positioned[i - 1].py < minGap) {
        positioned[i - 1].py = positioned[i].py - minGap;
      }
    }
    const endLabels = positioned.map((d) => ({
      ...d,
      labelY: yScale.invert(d.py),
      text: `${d.sdk} · ${d.total}`,
    }));

    replace(
      body,
      Plot.plot({
        width,
        height,
        marginTop,
        marginRight,
        marginBottom,
        marginLeft,
        style: plotStyle,
        ariaLabel: "Weekly count of open issues and PRs by SDK",
        x: {
          type: "utc",
          label: null,
          ticks: width < 440 ? 4 : 6,
          tickFormat: shortDate,
          tickSize: 0,
        },
        y: {
          domain: [0, yCeiling],
          grid: true,
          label: null,
          ticks: 5,
          tickSize: 0,
        },
        color: {
          domain: repos.map((r) => r.label),
          range: repos.map((r) => r.color),
        },
        marks: [
          Plot.ruleY([0], { stroke: ink.rule }),
          Plot.lineY(points, {
            x: "date",
            y: "total",
            stroke: "sdk",
            strokeWidth: 2.25,
            curve: "monotone-x",
          }),
          Plot.dot(points, {
            x: "date",
            y: "total",
            fill: "sdk",
            stroke: "#ffffff",
            strokeWidth: 1,
            r: 2.4,
          }),
          Plot.dot(lastPoints, {
            x: "date",
            y: "total",
            fill: "sdk",
            stroke: "#ffffff",
            strokeWidth: 1.5,
            r: 4,
          }),
          ...(showEndLabels
            ? [
                Plot.text(endLabels, {
                  x: "date",
                  y: "labelY",
                  text: "text",
                  fill: "sdk",
                  textAnchor: "start",
                  dx: 9,
                  fontSize: 11,
                  fontWeight: 600,
                }),
              ]
            : []),
          Plot.tip(
            points,
            Plot.pointer({
              x: "date",
              y: "total",
              title: "title",
            }),
          ),
        ],
      }),
    );
  });

  return figure(
    "Open issues and PRs over time",
    `At each Sunday close · last ${OPEN_HISTORY_WEEKS} complete weeks · excludes current draft PRs`,
    legend(repos.map(({ label, color }) => ({ label, color, marker: "line" }))),
    h("p", { class: "chart-micro-label" }, "Open items"),
    body,
  );
}

function waitingCard(label: string, color: string, trend: Trend, scale: number) {
  const { weeks } = trend;
  const before = weeks[weeks.length - 5];
  const last = weeks[weeks.length - 1];
  const delta = last.total - before.total;
  const deltaClass = delta < 0 ? "is-good" : delta > 0 ? "is-alert" : "is-neutral";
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
      { class: "reply-week-stat" },
      h("strong", {}, `${before.total} → ${last.total}`),
      " waiting",
    ),
    h(
      "p",
      { class: "reply-week-meta" },
      h("span", {}, `${trend.arrived} arrived · ${trend.replied} replied`),
      h("span", {}, `${trend.closedUnanswered} closed without reply`),
    ),
  );
}

function rateComparison(repos: { label: string; color: string; trend: Trend }[]) {
  if (!repos.length) return h("p", {}, "No repositories");

  const heading = (label: string, c: Trend["latest"]) =>
    h(
      "th",
      { scope: "col" },
      h("span", { class: "th-main" }, label),
      h("small", { class: "th-sub" }, `${shortDate(c.from)} – ${shortDate(d3.utcDay.offset(c.until, -1))}`),
    );

  const cell = (c: Trend["latest"]) => {
    if (!c.eligible) return h("td", { class: "rate-empty" }, "No eligible items");
    const fraction = `${c.answered}/${c.eligible}`;
    if (c.eligible < MIN_RATE_N) {
      return h(
        "td",
        { class: "rate-low-n-cell" },
        h(
          "div",
          { class: "rate-low-n" },
          h("span", { class: "mono-val" }, fraction),
          h("span", { class: "low-n-tag" }, "low n"),
        ),
      );
    }
    const rate = c.answered / c.eligible;
    const pct = fmtPct(rate);
    const barColor = rate >= 0.65 ? "#1f8e5b" : rate >= 0.4 ? "#2563a8" : "#df7b24";
    return h(
      "td",
      { class: "rate-cell" },
      h(
        "div",
        { class: "rate-cell-top" },
        h("strong", { class: "rate-pct" }, pct),
        h("span", { class: "rate-frac" }, fraction),
      ),
      h("div", { class: "reply-rate-track" }, h("i", { style: `width:${pct};background:${barColor}` })),
    );
  };

  const shiftCell = (prev: Trend["previous"], latest: Trend["latest"]) => {
    if (prev.eligible < MIN_RATE_N || latest.eligible < MIN_RATE_N) {
      return h("td", { class: "rate-shift" }, h("span", { class: "delta-pill is-neutral" }, "—"));
    }
    const diffPts = Math.round(((latest.answered / latest.eligible) - (prev.answered / prev.eligible)) * 100);
    const cls = diffPts > 0 ? "is-good" : diffPts < 0 ? "is-alert" : "is-neutral";
    const text = diffPts === 0 ? "0 pts" : `${diffPts > 0 ? "+" : "−"}${Math.abs(diffPts)} pts`;
    return h("td", { class: "rate-shift" }, h("span", { class: `delta-pill ${cls}` }, text));
  };

  return h(
    "div",
    { class: "table-wrap" },
    h(
      "table",
      { class: "reply-rates" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          h("th", { scope: "col" }, "SDK"),
          heading("Previous window", repos[0].trend.previous),
          heading("Latest window", repos[0].trend.latest),
          h("th", { scope: "col", class: "th-right" }, "4-wk shift"),
        ),
      ),
      h(
        "tbody",
        {},
        ...repos.map(({ label, color, trend }) =>
          h(
            "tr",
            {},
            h(
              "th",
              { scope: "row", class: "sdk-row-th" },
              h("span", { class: "sdk-dot", style: `--c:${color}`, "aria-hidden": "true" }),
              label,
            ),
            cell(trend.previous),
            cell(trend.latest),
            shiftCell(trend.previous, trend.latest),
          ),
        ),
      ),
    ),
  );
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

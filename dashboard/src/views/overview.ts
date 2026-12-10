/**
 * One card per SDK answering "does this SDK need attention?" before any chart.
 */
import * as Plot from "@observablehq/plot";
import type { Context } from "../context";
import { h } from "../dom";
import {
  composition,
  diagnose,
  monthlyFlow,
  responseCohorts,
  waitingItems,
  WAITING_ON_TEAM,
  MIN_RATE_N,
  RESPONSE_TARGET_DAYS,
  type Diagnosis,
} from "../metrics";
import { fmtDays, fmtPct, ink, statusColor } from "../theme";

const trendLabel: Record<Diagnosis["trend"], string> = {
  growing: "Backlog growing",
  shrinking: "Backlog shrinking",
  steady: "Backlog steady",
  "low-volume": "Too little activity to call",
};

export function overview(ctx: Context): HTMLElement {
  const grid = h("div", { class: "cards" });
  for (const sdk of ctx.sdks) {
    grid.append(card(ctx, sdk.id));
  }
  return h(
    "section",
    { id: "overview", class: "section overview" },
    h(
      "header",
      { class: "section-head" },
      h("p", { class: "eyebrow" }, "At a glance"),
      h("h2", {}, "Which SDKs need attention?"),
      h(
        "p",
        { class: "lede" },
        "Backlog counts issues from anyone plus pull requests from outside the SDK team. ",
        "Trends compare the last six complete months with the twelve before; the current month is never used to call a trend. ",
        "“No 1st reply” counts open issues and PRs from outside the team that no SDK team member has answered yet.",
      ),
    ),
    grid,
  );
}

function card(ctx: Context, sdkId: string): HTMLElement {
  const sdk = ctx.sdkById.get(sdkId)!;
  const rows = ctx.rowsBySdk.get(sdkId) ?? [];
  const flow = monthlyFlow(rows, ctx.asOf, 18);
  const diagnosis = diagnose(monthlyFlow(rows, ctx.asOf, 24));
  const mix = composition(rows, ctx.asOf);
  const waiting = waitingItems(rows, ctx.asOf, WAITING_ON_TEAM);
  const oldest = waiting[0];

  // Pool the last two complete quarters so small SDKs still have a usable n.
  const cohorts = responseCohorts(rows, ctx.asOf, 3).slice(0, 2);
  const eligible = cohorts.reduce((s, c) => s + c.eligible, 0);
  const responded = cohorts.reduce((s, c) => s + c.responded, 0);
  const responseText = rateText(responded, eligible);

  const spark = Plot.plot({
    width: 220,
    height: 54,
    margin: 2,
    marginBottom: 4,
    axis: null,
    style: { background: "transparent", overflow: "visible" },
    y: { domain: [0, Math.max(5, ...flow.map((m) => m.backlog))] },
    marks: [
      Plot.areaY(flow, { x: "month", y: "backlog", fill: "url(#spark-fill)", curve: "monotone-x" }),
      Plot.lineY(flow, { x: "month", y: "backlog", stroke: ink.text, strokeWidth: 1.5, curve: "monotone-x" }),
      Plot.dot(flow.slice(-1), { x: "month", y: "backlog", r: 3, fill: ink.text }),
    ],
  });

  const total = mix.waitingOnTeam + mix.waitingOnContributor + mix.teamWip;
  const bar = h(
    "div",
    {
      class: "mixbar",
      role: "img",
      "aria-label": `${mix.noFirstReply} with no first reply, ${mix.teamFollowUp} awaiting team follow-up, ${mix.waitingOnContributor} on contributors, ${mix.teamWip} team work in progress`,
    },
    ...(
      [
        ["noFirstReply", mix.noFirstReply],
        ["teamFollowUp", mix.teamFollowUp],
        ["waitingOnContributor", mix.waitingOnContributor],
        ["teamWip", mix.teamWip],
      ] as const
    ).map(([key, n]) =>
      n ? h("span", { style: `flex:${n};background:${statusColor[key]}`, title: `${n}` }) : null,
    ),
  );

  return h(
    "article",
    { class: `card trend-${diagnosis.trend}` },
    h(
      "header",
      {},
      h("h3", {}, sdk.label),
      h("a", { class: "repo", href: `https://github.com/${sdk.repo}`, target: "_blank", rel: "noopener" }, sdk.repo.split("/")[1]),
    ),
    h(
      "div",
      { class: "card-hero" },
      h("div", {}, h("p", { class: "big" }, diagnosis.backlogNow), h("p", { class: "label" }, "open in backlog")),
      h("div", { class: "spark" }, sparkDefs(), spark, h("p", { class: "label" }, "last 18 months")),
    ),
    h("p", { class: "verdict" }, h("strong", {}, trendLabel[diagnosis.trend]), " · ", diagnosis.summary),
    h(
      "dl",
      { class: "kpis" },
      kpi(String(mix.noFirstReply), "no 1st reply from the team", mix.noFirstReply > 0 ? "alert" : ""),
      kpi(String(mix.noFirstReplyOverTarget), `of those, over ${RESPONSE_TARGET_DAYS} days`, mix.noFirstReplyOverTarget > 0 ? "alert" : ""),
      kpi(oldest ? fmtDays(oldest.waitDays) : "—", "longest current wait"),
      kpi(responseText, `external items answered within ${RESPONSE_TARGET_DAYS} days (last 2 quarters, n=${eligible})`),
    ),
    total
      ? h(
          "div",
          { class: "mix" },
          bar,
          h(
            "p",
            { class: "label" },
            `Of ${total} open, non-draft items: `,
            h("b", { style: `color:${statusColor.noFirstReply}` }, `${mix.waitingOnTeam} wait on team`),
            ", ",
            h("b", { style: `color:${statusColor.waitingOnContributor}` }, `${mix.waitingOnContributor} on contributor`),
            ", ",
            h("b", { style: `color:${statusColor.teamWip}` }, `${mix.teamWip} team WIP`),
            mix.drafts ? ` (${mix.drafts} drafts excluded)` : "",
          ),
        )
      : null,
  );
}

/** Show a percentage only when n is large enough; otherwise show raw counts. */
function rateText(responded: number, eligible: number): string {
  if (eligible === 0) return "—";
  if (eligible < MIN_RATE_N) return `${responded} of ${eligible}`;
  return fmtPct(responded / eligible);
}

function kpi(value: string, label: string, tone = ""): HTMLElement {
  return h("div", { class: `kpi ${tone}` }, h("dt", {}, value), h("dd", {}, label));
}

/** Gradient used by the sparkline area; brand gradient #3AB54A → #0069B4, faded. Stops follow the theme. */
function sparkDefs(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.position = "absolute";
  svg.innerHTML = `<defs><linearGradient id="spark-fill" x1="0" x2="0" y1="0" y2="1">
    <stop offset="0" stop-color="var(--c-good)" stop-opacity="0.45"/>
    <stop offset="1" stop-color="var(--c-spark-end)" stop-opacity="0"/></linearGradient></defs>`;
  return svg;
}

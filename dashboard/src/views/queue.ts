/**
 * Queue and turnaround: how the open queue splits between team work and
 * contributors waiting on the team, and how fast outsiders get a first reply.
 * Everything here is an aggregate; no chart lists individual items.
 */
import * as d3 from "d3";
import * as Plot from "@observablehq/plot";
import type { Context } from "../context";
import { onResize } from "../context";
import { figure, h, legend, replace, section } from "../dom";
import {
  MIN_RATE_N,
  RESPONSE_TARGET_DAYS,
  composition,
  firstResponseSummary,
  responseCohorts,
  type Composition,
  type FirstResponseSummary,
  type ResponseCohort,
} from "../metrics";
import { fmtDays, fmtPct, fmtQuarter, ink, markColor, plotStyle, statusColor, statusLabel } from "../theme";

const QUARTERS = 8;
/** Window for the turnaround distribution; long enough for small SDKs to have a few items. */
export const TURNAROUND_DAYS = 180;

const QUEUE_ORDER = ["noFirstReply", "teamFollowUp", "waitingOnContributor", "teamWip"] as const;

export function queue(ctx: Context): HTMLElement {
  const root = section(
    "queue",
    "Queue & turnaround",
    "Who is the open queue waiting on, and how fast do outsiders hear back?",
    "Left: every open, non-draft item, split by whose move it is. Right: time to the first SDK-team reply for issues and PRs " +
      `from outside the team that became ready in the last ${TURNAROUND_DAYS} days, with the still-unanswered tail shown separately ` +
      "so a fast median cannot hide neglect.",
  );

  const mixes = ctx.sdks.map((sdk) => ({ label: sdk.label, mix: composition(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf) }));
  const summaries = ctx.sdks.map((sdk) => ({
    label: sdk.label,
    summary: firstResponseSummary(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf, TURNAROUND_DAYS),
  }));
  const cohorts = ctx.sdks.flatMap((sdk) =>
    responseCohorts(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf, QUARTERS).map((c) => ({ ...c, sdk: sdk.label })),
  );

  const turnaroundBody = h("div", { class: "turnaround" });
  const rateBody = h("div", { class: "chart" });
  root.append(
    h(
      "div",
      { class: "split split-queue" },
      figure(
        "Team WIP vs waiting contributors",
        "Open now, any age. Bars share one scale, so length compares queue size across SDKs.",
        legend(QUEUE_ORDER.map((key) => ({ label: statusLabel[key], color: statusColor[key] }))),
        queueBars(mixes),
      ),
      figure(
        `First reply to outsiders, last ${TURNAROUND_DAYS} days`,
        "Dots are answered items; the box spans the middle half and the bar marks the median. " +
          "The right column counts items still open with no team reply.",
        legend([
          { label: `Within ${RESPONSE_TARGET_DAYS} days`, color: "var(--c-good)", marker: "dot" },
          { label: "Within 30 days", color: "var(--c-followup)", marker: "dot" },
          { label: "Later", color: "var(--c-bad)", marker: "dot" },
        ]),
        turnaroundBody,
      ),
    ),
    figure(
      `Answered within ${RESPONSE_TARGET_DAYS} days, by quarter`,
      "Share of outside issues and PRs answered in time, by quarter opened. Whiskers are 95% intervals; quarters with fewer than " +
        `${MIN_RATE_N} items show raw counts. The current quarter (hollow) leaves out items younger than a week.`,
      legend([
        { label: `Rate (n ≥ ${MIN_RATE_N})`, color: ink.text, marker: "dot" },
        { label: "In progress", color: ink.text, marker: "hollow" },
      ]),
      rateBody,
    ),
  );

  onResize(turnaroundBody, (width) => replace(turnaroundBody, ...turnaroundRows(summaries, width)));
  onResize(rateBody, (width) => replace(rateBody, rateChart(cohorts, ctx.sdks.map((s) => s.label), width)));
  return root;
}

// ---------------------------------------------------------------- queue anatomy

function queueBars(rows: { label: string; mix: Composition }[]): HTMLElement {
  const counts = (mix: Composition) => ({
    noFirstReply: mix.noFirstReply,
    teamFollowUp: mix.teamFollowUp,
    waitingOnContributor: mix.waitingOnContributor,
    teamWip: mix.teamWip,
  });
  const total = (mix: Composition) => d3.sum(Object.values(counts(mix)));
  const scale = Math.max(10, ...rows.map((r) => total(r.mix)));

  return h(
    "div",
    { class: "hbars" },
    ...rows.map(({ label, mix }) => {
      const parts = counts(mix);
      const description = QUEUE_ORDER.map((key) => `${parts[key]} ${statusLabel[key].toLowerCase()}`).join(", ");
      return h(
        "div",
        { class: "hbar-row" },
        h("span", { class: "hbar-label" }, label),
        h(
          "div",
          { class: "hbar-track" },
          h(
            "div",
            { class: "hbar", style: `width:${(total(mix) / scale) * 100}%`, role: "img", "aria-label": `${label}: ${description}` },
            ...QUEUE_ORDER.map((key) =>
              parts[key]
                ? h(
                    "span",
                    { style: `flex:${parts[key]};background:${statusColor[key]}`, title: `${statusLabel[key]}: ${parts[key]}` },
                    parts[key] / scale >= 0.05 ? String(parts[key]) : "",
                  )
                : null,
            ),
          ),
          h("span", { class: "hbar-total" }, total(mix)),
        ),
        h(
          "p",
          { class: "hbar-note" },
          h("b", { class: mix.noFirstReplyOverTarget ? "alert" : "" }, `${mix.noFirstReplyOverTarget} of ${mix.noFirstReply}`),
          ` with no first reply have waited over ${RESPONSE_TARGET_DAYS} days`,
          mix.drafts ? ` · ${mix.drafts} draft${mix.drafts === 1 ? "" : "s"} excluded` : "",
        ),
      );
    }),
  );
}

// ---------------------------------------------------------------- turnaround

const MIN_DAYS = 1 / 48;
const MAX_DAYS = 365;
const TICKS: [number, string][] = [
  [1 / 24, "1h"],
  [1, "1d"],
  [RESPONSE_TARGET_DAYS, "1 wk"],
  [30, "1 mo"],
  [MAX_DAYS, "1 yr"],
];

function turnaroundRows(rows: { label: string; summary: FirstResponseSummary }[], width: number): HTMLElement[] {
  const stripWidth = Math.max(160, width - 96 - 190 - 24);
  return rows.map(({ label, summary }, i) =>
      h(
        "div",
        { class: "ta-row" },
        h("div", { class: "ta-label" }, h("b", {}, label), h("span", {}, `n=${summary.opened}`)),
        h("div", { class: "ta-strip" }, strip(summary, stripWidth, i === rows.length - 1)),
        unansweredCell(summary),
      ),
  );
}

function strip(s: FirstResponseSummary, width: number, withAxis: boolean) {
  const days = s.respondedDays.map((d) => Math.min(Math.max(d, MIN_DAYS), MAX_DAYS));
  const enough = days.length >= MIN_RATE_N;
  const q = enough ? { p25: d3.quantile(days, 0.25)!, p50: d3.quantile(days, 0.5)!, p75: d3.quantile(days, 0.75)! } : null;

  return Plot.plot({
    width,
    height: withAxis ? 74 : 52,
    marginLeft: 6,
    marginRight: 6,
    marginTop: 14,
    marginBottom: withAxis ? 24 : 2,
    style: plotStyle,
    x: { type: "log", domain: [MIN_DAYS, MAX_DAYS], axis: null },
    y: { domain: [-3, 3], axis: null },
    marks: [
      Plot.rectX([0], { x1: MIN_DAYS, x2: RESPONSE_TARGET_DAYS, y1: -3, y2: 3, fill: markColor.target, fillOpacity: 0.07 }),
      Plot.ruleX(TICKS, { x: ([d]: [number, string]) => d, stroke: ink.grid }),
      Plot.ruleX([RESPONSE_TARGET_DAYS], { stroke: markColor.target, strokeDasharray: "3,3", strokeOpacity: 0.7 }),
      // A deterministic spread keeps dense strips readable without implying a second variable.
      Plot.dot(days, {
        x: (d: number) => d,
        y: (_: number, i: number) => ((i % 5) - 2) * 0.55,
        r: 2.4,
        fill: responseTone,
        fillOpacity: 0.55,
      }),
      q
        ? Plot.rectX([q], { x1: "p25", x2: "p75", y1: -1.6, y2: 1.6, fill: ink.text, fillOpacity: 0.12, stroke: ink.text, rx: 3 })
        : null,
      q ? Plot.ruleX([q], { x: "p50", y1: -2.2, y2: 2.2, stroke: ink.text, strokeWidth: 2.5 }) : null,
      q
        ? Plot.text([q], { x: "p50", y: 3, dy: -4, text: (v: typeof q) => `median ${fmtShort(v.p50)}`, fill: ink.text, fontWeight: 600, fontSize: 11 })
        : Plot.text([`${days.length} answered; too few for a median`], { frameAnchor: "right", dx: -4, fill: ink.muted, fontSize: 11 }),
      withAxis
        ? Plot.text(TICKS, { x: ([d]: [number, string]) => d, text: ([, t]: [number, string]) => t, frameAnchor: "bottom", dy: 16, fill: ink.muted })
        : null,
    ],
  });
}

/** Dot colour by response time: within target, within a month, or later. */
function responseTone(days: number): string {
  if (days <= RESPONSE_TARGET_DAYS) return "var(--c-good)";
  if (days <= 30) return "var(--c-followup)";
  return "var(--c-bad)";
}

function unansweredCell(s: FirstResponseSummary): HTMLElement {
  const share = s.opened ? s.unansweredOpen / s.opened : 0;
  let tone = "warn";
  if (s.unansweredOpen === 0) tone = "ok";
  else if (share >= 0.3) tone = "bad";
  const oldest = s.oldestUnansweredDays === null ? "" : ` · oldest ${fmtDays(s.oldestUnansweredDays)}`;
  return h(
    "div",
    {
      class: `ta-open ${tone}`,
      title:
        `${s.unansweredOpen} of ${s.opened} still open with no team reply` +
        (s.closedUnanswered ? `; ${s.closedUnanswered} more were closed before any team reply` : ""),
    },
    h("div", { class: "ta-open-track" }, h("span", { style: `width:${s.unansweredOpen ? Math.max(4, share * 100) : 0}%` })),
    h("p", {}, h("b", {}, `${s.unansweredOpen}/${s.opened}`), ` no reply yet${oldest}`),
  );
}

/** Compact duration for chart labels: hours below a day, then days, weeks, months. */
function fmtShort(days: number): string {
  if (days < 1) return `${Math.max(1, Math.round(days * 24))}h`;
  if (days < 14) return `${days.toFixed(1)}d`;
  if (days < 60) return `${Math.round(days / 7)} wk`;
  return `${Math.round(days / 30.4)} mo`;
}

// ---------------------------------------------------------------- quarterly rate

type LabelledCohort = ResponseCohort & { sdk: string };

function rateChart(cohorts: LabelledCohort[], sdks: string[], width: number) {
  const solid = cohorts.filter((c) => c.eligible >= MIN_RATE_N);
  const thin = cohorts.filter((c) => c.eligible > 0 && c.eligible < MIN_RATE_N);
  const columns = width >= 900;
  return Plot.plot({
    width,
    height: columns ? 190 : sdks.length * 92 + 30,
    marginLeft: columns ? 40 : 86,
    marginRight: 40,
    marginBottom: 30,
    style: plotStyle,
    ...(columns
      ? { fx: { domain: sdks, label: null, padding: 0.08, axis: "top" as const } }
      : { fy: { domain: sdks, label: null, padding: 0.18, axis: "left" as const } }),
    x: { type: "band", tickFormat: (d: Date) => (columns ? fmtQuarter(d).replace(/^Q(\d) /, "Q$1\n") : fmtQuarter(d)), label: null, padding: 0.3 },
    y: { domain: [0, 1], ticks: [0, 0.5, 1], tickFormat: fmtPct, grid: true, label: null, axis: columns ? "left" : "right" },
    marks: [
      Plot.frame({ stroke: ink.grid }),
      Plot.ruleY([0.5], { stroke: ink.grid, strokeDasharray: "2,3" }),
      Plot.ruleX(solid, {
        x: "quarter",
        [columns ? "fx" : "fy"]: "sdk",
        y1: (c: LabelledCohort) => c.interval!.low,
        y2: (c: LabelledCohort) => c.interval!.high,
        stroke: ink.muted,
        strokeWidth: 2,
        strokeOpacity: 0.6,
      }),
      Plot.dot(solid, {
        x: "quarter",
        [columns ? "fx" : "fy"]: "sdk",
        y: (c: LabelledCohort) => c.interval!.rate,
        r: 4,
        fill: (c: LabelledCohort) => (c.partial ? ink.bg : ink.text),
        stroke: ink.text,
        strokeWidth: 1.5,
      }),
      Plot.text(thin, {
        x: "quarter",
        [columns ? "fx" : "fy"]: "sdk",
        y: 0.5,
        text: (c: LabelledCohort) => `${c.responded}/${c.eligible}`,
        fill: ink.muted,
        fontSize: 10,
      }),
      Plot.tip(
        cohorts.filter((c) => c.eligible > 0),
        Plot.pointer({
          x: "quarter",
          [columns ? "fx" : "fy"]: "sdk",
          y: (c: LabelledCohort) => (c.eligible >= MIN_RATE_N ? c.interval!.rate : 0.5),
          title: (c: LabelledCohort) =>
            `${c.sdk}, ${fmtQuarter(c.quarter)}${c.partial ? " (in progress)" : ""}\n` +
            `${c.responded} of ${c.eligible} answered within ${RESPONSE_TARGET_DAYS} days` +
            (c.interval && c.eligible >= MIN_RATE_N
              ? `\n${fmtPct(c.interval.rate)} (95% CI ${fmtPct(c.interval.low)}–${fmtPct(c.interval.high)})`
              : ""),
        }),
      ),
    ],
  });
}

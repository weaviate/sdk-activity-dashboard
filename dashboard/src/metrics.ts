/**
 * Pure metric functions over the published snapshot.
 *
 * Every function takes `asOf` (the snapshot fetch time) instead of reading the
 * clock, so a snapshot renders identically whenever it is viewed.
 */
import * as d3 from "d3";
import type { Item, Kind, Status } from "./types";

export const DAY = 86_400_000;

/** Minimum events in a window before the dashboard names a trend. */
export const MIN_TREND_EVENTS = 8;
/** Minimum cohort size before a rate is shown as a percentage. */
export const MIN_RATE_N = 5;
export const RESPONSE_TARGET_DAYS = 7;

export interface Row extends Item {
  createdAt: Date;
  startAt: Date;
  closedAt: Date | null;
  firstResponseAt: Date | null;
  waitingSinceAt: Date | null;
  lastActivityAt: Date | null;
}

const toDate = (s: string | null | undefined) => (s ? new Date(s) : null);

export function prepare(items: Item[]): Row[] {
  return items.map((item) => ({
    ...item,
    createdAt: new Date(item.created),
    startAt: new Date(item.start),
    closedAt: toDate(item.closed),
    firstResponseAt: toDate(item.firstResponse),
    waitingSinceAt: toDate(item.waitingSince),
    lastActivityAt: toDate(item.lastActivity),
  }));
}

export const isExternal = (row: Row) => row.group !== "team";

/**
 * Work the SDK team must eventually act on: every issue, plus PRs from outside
 * the team. Team PRs are the team's own output, so they count as WIP instead.
 */
export const inBacklog = (row: Row) =>
  (row.kind === "issue" || isExternal(row)) && row.status !== "draft";

const isOpenAt = (row: Row, t: Date) =>
  row.createdAt < t && (row.closedAt === null || row.closedAt >= t);

export const daysBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / DAY;

// ---------------------------------------------------------------- flow

export interface MonthFlow {
  month: Date;
  opened: number;
  closed: number;
  /** Backlog size at month end, or at `asOf` for the current month. */
  backlog: number;
  /** True for the current, incomplete month. */
  partial: boolean;
}

export function monthWindow(asOf: Date, months: number): Date[] {
  const end = d3.utcMonth.offset(d3.utcMonth.floor(asOf), 1);
  return d3.utcMonths(d3.utcMonth.offset(end, -months), end);
}

export function monthlyFlow(rows: Row[], asOf: Date, months = 24): MonthFlow[] {
  const backlog = rows.filter(inBacklog);
  return monthWindow(asOf, months).map((month) => {
    const next = d3.utcMonth.offset(month, 1);
    const partial = next > asOf;
    const end = partial ? asOf : next;
    const inMonth = (d: Date | null) => d !== null && d >= month && d < next;
    return {
      month,
      opened: backlog.filter((r) => inMonth(r.createdAt)).length,
      closed: backlog.filter((r) => inMonth(r.closedAt)).length,
      backlog: backlog.filter((r) => isOpenAt(r, end)).length,
      partial,
    };
  });
}

function countByAuthorGroup(rows: Row[]) {
  const community = rows.filter((r) => r.group === "community").length;
  return { staff: rows.length - community, community };
}

/** Monthly open work and arrivals by author group for one item kind, excluding bots and current drafts.
 * Completed months end just before the next UTC month; the partial month includes events at asOf.
 */
export function monthlyOpenWork(rows: Row[], kind: Kind, asOf: Date, months = 24) {
  const items = rows.filter((r) => r.kind === kind && r.status !== "draft");
  return monthWindow(asOf, months).map((month) => {
    const next = d3.utcMonth.offset(month, 1);
    const partial = next > asOf;
    const inMonth = (d: Date | null) => d !== null && d >= month && d < next && d <= asOf;
    const open = items.filter((r) => partial
      ? r.createdAt <= asOf && (!r.closedAt || r.closedAt > asOf)
      : isOpenAt(r, next));
    const opened = items.filter((r) => inMonth(r.createdAt));
    return {
      month, partial, ...countByAuthorGroup(open),
      opened: opened.length, openedByGroup: countByAuthorGroup(opened),
      closed: items.filter((r) => inMonth(r.closedAt)).length,
    };
  });
}

/** Activity in complete UTC weeks, including team PRs and excluding currently open drafts. */
export function weeklyRepoActivity(rows: Row[], asOf: Date, weekCount: number) {
  const end = d3.utcMonday.floor(asOf);
  const start = d3.utcMonday.offset(end, -weekCount);
  const items = rows.filter((r) => r.status !== "draft");
  return d3.utcMondays(start, end).map((week) => {
    const next = d3.utcMonday.offset(week, 1);
    const inWeek = (date: Date | null) => date !== null && date >= week && date < next;
    return {
      weekEnd: d3.utcDay.offset(next, -1),
      openIssues: items.filter((r) => r.kind === "issue" && isOpenAt(r, next)).length,
      openPrs: items.filter((r) => r.kind === "pr" && isOpenAt(r, next)).length,
      opened: items.filter((r) => inWeek(r.createdAt)).length,
      closed: items.filter((r) => inWeek(r.closedAt)).length,
    };
  });
}

/** Repository-wide activity for the overview; unlike backlog, it includes team PRs. */
export function repoOverview(rows: Row[], asOf: Date) {
  const weeks = weeklyRepoActivity(rows, asOf, 13);
  const open = rows.filter((r) => r.state === "open" && r.status !== "draft");
  const totals = (window: typeof weeks) => ({
    opened: d3.sum(window, (w) => w.opened),
    closed: d3.sum(window, (w) => w.closed),
  });
  return {
    openIssues: open.filter((r) => r.kind === "issue").length,
    openPrs: open.filter((r) => r.kind === "pr").length,
    weeks,
    last13: totals(weeks),
    last4: totals(weeks.slice(-4)),
  };
}

// ---------------------------------------------------------------- diagnosis

export type Trend = "growing" | "shrinking" | "steady" | "low-volume";
export type RateShift = "up" | "down" | "flat";

export interface Diagnosis {
  trend: Trend;
  backlogNow: number;
  backlogChange: number;
  /** Months in the recent window where more items arrived than were closed. */
  netPositiveMonths: number;
  sustained: boolean;
  arrivals: { recent: number; expected: number; shift: RateShift };
  completions: { recent: number; expected: number; shift: RateShift };
  summary: string;
}

const RECENT_MONTHS = 6;
const BASELINE_MONTHS = 12;

/**
 * Flag a count as shifted only when it falls outside a 2-sigma Poisson band
 * around what the baseline rate predicts, so small SDKs are not called on noise.
 */
function rateShift(recent: number, expected: number): RateShift {
  const band = 2 * Math.sqrt(Math.max(expected, 1));
  if (recent - expected > band) return "up";
  if (expected - recent > band) return "down";
  return "flat";
}

/**
 * Compare the last six complete months with the twelve before them. The
 * current month is excluded because it is incomplete.
 */
export function diagnose(flow: MonthFlow[]): Diagnosis {
  const complete = flow.filter((m) => !m.partial);
  const recent = complete.slice(-RECENT_MONTHS);
  const baseline = complete.slice(-RECENT_MONTHS - BASELINE_MONTHS, -RECENT_MONTHS);
  const sum = (ms: MonthFlow[], key: "opened" | "closed") => d3.sum(ms, (m) => m[key]);
  const scale = RECENT_MONTHS / Math.max(baseline.length, 1);

  const arrivals = { recent: sum(recent, "opened"), expected: sum(baseline, "opened") * scale };
  const completions = { recent: sum(recent, "closed"), expected: sum(baseline, "closed") * scale };
  const before = complete.at(-RECENT_MONTHS - 1)?.backlog ?? complete[0]?.backlog ?? 0;
  const backlogNow = flow.at(-1)?.backlog ?? 0;
  const lastComplete = complete.at(-1)?.backlog ?? backlogNow;
  const backlogChange = lastComplete - before;
  const netPositiveMonths = recent.filter((m) => m.opened > m.closed).length;
  const threshold = Math.max(3, 0.15 * before);

  let trend: Trend = "steady";
  if (arrivals.recent + completions.recent < MIN_TREND_EVENTS) trend = "low-volume";
  else if (backlogChange >= threshold) trend = "growing";
  else if (backlogChange <= -threshold) trend = "shrinking";

  const diagnosis: Diagnosis = {
    trend,
    backlogNow,
    backlogChange,
    netPositiveMonths,
    sustained: netPositiveMonths >= 4,
    arrivals: { ...arrivals, shift: rateShift(arrivals.recent, arrivals.expected) },
    completions: { ...completions, shift: rateShift(completions.recent, completions.expected) },
    summary: "",
  };
  diagnosis.summary = summarize(diagnosis);
  return diagnosis;
}

/** Name whether demand, completion, or both explain the change, versus the prior year's pace. */
function driver(d: Diagnosis): string {
  const pct = (r: { recent: number; expected: number }) =>
    `${r.recent} vs ${Math.round(r.expected)} expected`;
  const a = d.arrivals;
  const c = d.completions;
  if (a.shift === "flat" && c.shift === "flat") return "arrivals and closures both within normal variation";
  if (a.shift === "up" && c.shift !== "up") return `rising demand (${pct(a)} arrivals)`;
  if (c.shift === "down" && a.shift !== "down") return `slower completion (${pct(c)} closures)`;
  if (a.shift === "up" && c.shift === "up") return `demand and closures both rose (${pct(a)} arrivals, ${pct(c)} closures)`;
  if (a.shift === "down" && c.shift === "down") return `activity fell on both sides (${pct(a)} arrivals, ${pct(c)} closures)`;
  if (c.shift === "up") return `faster completion (${pct(c)} closures)`;
  return `falling demand (${pct(a)} arrivals)`;
}

function summarize(d: Diagnosis): string {
  if (d.trend === "low-volume") {
    return `Only ${d.arrivals.recent + d.completions.recent} items moved in 6 months; too few to call a trend.`;
  }
  const because = `; ${driver(d)}`;
  const signed = d.backlogChange > 0 ? `+${d.backlogChange}` : `${d.backlogChange}`;
  if (d.trend === "growing") {
    const shape = d.sustained
      ? `inflow beat closures in ${d.netPositiveMonths} of 6 months, so this looks structural`
      : `only ${d.netPositiveMonths} of 6 months had net inflow, so this may be a temporary spike`;
    return `Backlog ${signed} in 6 months${because}. ${capitalize(shape)}.`;
  }
  if (d.trend === "shrinking") return `Backlog ${signed} in 6 months${because}.`;
  return `Backlog roughly stable (${signed} in 6 months)${because}.`;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------- response

export interface Interval {
  rate: number;
  low: number;
  high: number;
}

/** Wilson score interval; stays inside [0, 1] and is honest for small n. */
export function wilson(successes: number, n: number, z = 1.96): Interval | null {
  if (n === 0) return null;
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return { rate: p, low: Math.max(0, centre - margin), high: Math.min(1, centre + margin) };
}

export interface ResponseCohort {
  quarter: Date;
  eligible: number;
  responded: number;
  /** True when the quarter is still in progress. */
  partial: boolean;
  interval: Interval | null;
}

/**
 * Share of external items that got an SDK-team response within the target.
 *
 * Items younger than the target are left out because they can still succeed.
 * Items their author closed before the target without a team reply are left
 * out because nothing was waiting.
 */
export function responseCohorts(rows: Row[], asOf: Date, quarters = 8): ResponseCohort[] {
  const end = d3.utcMonth.offset(d3.utcMonth.floor(asOf), 0);
  const currentQuarter = d3.utcMonth.every(3)!.floor(end);
  const starts = d3.range(quarters).map((i) => d3.utcMonth.offset(currentQuarter, -3 * (quarters - 1 - i)));
  const scored = scoredForResponse(rows, asOf);

  return starts.map((quarter) => {
    const next = d3.utcMonth.offset(quarter, 3);
    const cohort = scored.filter((r) => r.startAt >= quarter && r.startAt < next);
    const responded = cohort.filter(answeredInTime).length;
    return {
      quarter,
      eligible: cohort.length,
      responded,
      partial: next > asOf,
      interval: wilson(responded, cohort.length),
    };
  });
}

/**
 * External items that can be judged against the response target: old enough to
 * have missed it, and not withdrawn by their author before it passed unanswered.
 */
function scoredForResponse(rows: Row[], asOf: Date): Row[] {
  const target = RESPONSE_TARGET_DAYS * DAY;
  const cutoff = new Date(asOf.getTime() - target);
  return rows
    .filter((r) => isExternal(r) && r.status !== "draft" && r.startAt <= cutoff)
    .filter((r) => {
      const withdrawn = !r.firstResponseAt && r.closedAt && r.closedAt.getTime() - r.startAt.getTime() <= target;
      return !withdrawn;
    });
}

const answeredInTime = (r: Row) =>
  r.firstResponseAt !== null && r.firstResponseAt.getTime() - r.startAt.getTime() <= RESPONSE_TARGET_DAYS * DAY;

export const ISSUE_WAIT_WEEKS = 26;

/** Track external issues waiting for a first reply; score external issues and PRs in the separate arrival cohorts. */
export function firstReplyTrend(rows: Row[], asOf: Date) {
  const end = d3.utcMonday.floor(asOf);
  const start = d3.utcMonday.offset(end, -4);
  const externalIssues = rows.filter((r) => r.kind === "issue" && isExternal(r));
  const weeks = d3.utcMondays(d3.utcMonday.offset(end, -ISSUE_WAIT_WEEKS), end).map((week) => {
    const boundary = d3.utcMonday.offset(week, 1);
    const waiting = externalIssues.filter((r) => r.startAt < boundary &&
      (!r.firstResponseAt || r.firstResponseAt >= boundary) && (!r.closedAt || r.closedAt >= boundary));
    const overdue = waiting.filter((r) => daysBetween(r.startAt, boundary) > RESPONSE_TARGET_DAYS).length;
    return { weekEnd: d3.utcDay.offset(boundary, -1), total: waiting.length, overdue, withinTarget: waiting.length - overdue };
  });
  const inWindow = (date: Date | null): date is Date => date !== null && date >= start && date < end;
  const arrived = externalIssues.filter((r) => inWindow(r.startAt)).length;
  const replied = externalIssues.filter((r) => inWindow(r.firstResponseAt) && (!r.closedAt || r.firstResponseAt <= r.closedAt)).length;
  const closedUnanswered = externalIssues.filter((r) => inWindow(r.closedAt) && (!r.firstResponseAt || r.closedAt < r.firstResponseAt)).length;

  // Every arrival in the most recent complete cohort must have had the full response window.
  const eligibleEnd = d3.utcMonday.floor(d3.utcDay.offset(asOf, -RESPONSE_TARGET_DAYS));
  const scored = scoredForResponse(rows, asOf);
  const cohort = (until: Date) => {
    const from = d3.utcMonday.offset(until, -4);
    const eligible = scored.filter((r) => r.startAt >= from && r.startAt < until);
    return { from, until, eligible: eligible.length, answered: eligible.filter(answeredInTime).length };
  };
  return { weeks, arrived, replied, closedUnanswered, previous: cohort(d3.utcMonday.offset(eligibleEnd, -4)), latest: cohort(eligibleEnd) };
}

export interface FirstResponseSummary {
  /** External, non-draft items that became ready in the window. */
  opened: number;
  /** Days from ready to first team response, for items that got one. Sorted ascending. */
  respondedDays: number[];
  /** Still open with no team response: the right-censored tail a median of `respondedDays` hides. */
  unansweredOpen: number;
  oldestUnansweredDays: number | null;
  /** Closed by someone other than the team before any team response. */
  closedUnanswered: number;
  /** Answered within the target, using the same eligibility rules as `responseCohorts`. */
  withinTarget: { responded: number; eligible: number; interval: Interval | null };
}

/** First-response turnaround for external items that became ready in the last `windowDays`. */
export function firstResponseSummary(rows: Row[], asOf: Date, windowDays: number): FirstResponseSummary {
  const since = new Date(asOf.getTime() - windowDays * DAY);
  const recent = rows.filter((r) => isExternal(r) && r.status !== "draft" && r.startAt >= since);
  const unanswered = recent.filter((r) => r.state === "open" && !r.firstResponseAt);
  const scored = scoredForResponse(recent, asOf);
  const responded = scored.filter(answeredInTime).length;
  return {
    opened: recent.length,
    respondedDays: recent
      .filter((r) => r.firstResponseAt)
      .map((r) => daysBetween(r.startAt, r.firstResponseAt!))
      .sort(d3.ascending),
    unansweredOpen: unanswered.length,
    oldestUnansweredDays: unanswered.length ? d3.max(unanswered, (r) => daysBetween(r.startAt, asOf))! : null,
    closedUnanswered: recent.filter((r) => r.state !== "open" && !r.firstResponseAt).length,
    withinTarget: { responded, eligible: scored.length, interval: wilson(responded, scored.length) },
  };
}

// ---------------------------------------------------------------- waiting

export const WAITING_ON_TEAM: Status[] = ["unanswered", "awaiting-team"];

export interface Waiting extends Row {
  waitDays: number;
}

export function waitingItems(rows: Row[], asOf: Date, statuses: Status[]): Waiting[] {
  return rows
    .filter((r) => r.state === "open" && r.status && statuses.includes(r.status) && r.waitingSinceAt)
    .map((r) => ({ ...r, waitDays: daysBetween(r.waitingSinceAt!, asOf) }))
    .sort((a, b) => b.waitDays - a.waitDays);
}

export interface Composition {
  teamWip: number;
  drafts: number;
  waitingOnTeam: number;
  waitingOnContributor: number;
  /** External items with no team response at all; a subset of `waitingOnTeam`. */
  noFirstReply: number;
  /** `noFirstReply` items that have already waited past the response target. */
  noFirstReplyOverTarget: number;
  /** External items where the contributor replied after the team; the rest of `waitingOnTeam`. */
  teamFollowUp: number;
}

export function composition(rows: Row[], asOf: Date): Composition {
  const open = rows.filter((r) => r.state === "open");
  const withStatus = (statuses: Status[]) => open.filter((r) => r.status && statuses.includes(r.status));
  const unanswered = withStatus(["unanswered"]);
  return {
    teamWip: withStatus(["team-wip"]).length,
    drafts: withStatus(["draft"]).length,
    waitingOnTeam: withStatus(WAITING_ON_TEAM).length,
    waitingOnContributor: withStatus(["awaiting-author"]).length,
    noFirstReply: unanswered.length,
    noFirstReplyOverTarget: unanswered.filter((r) => daysBetween(r.waitingSinceAt!, asOf) > RESPONSE_TARGET_DAYS).length,
    teamFollowUp: withStatus(["awaiting-team"]).length,
  };
}

// ---------------------------------------------------------------- external PRs

export type Outcome = "merged" | "closed" | "open";

export interface PrFate extends Row {
  outcome: Outcome;
  /** Days to merge or close, or current age for open PRs. */
  days: number;
}

export function externalPrFates(rows: Row[], asOf: Date, months = 24): PrFate[] {
  const since = d3.utcMonth.offset(asOf, -months);
  return rows
    .filter((r) => r.kind === "pr" && isExternal(r) && r.createdAt >= since)
    .map((r) => ({
      ...r,
      outcome: (r.state === "open" ? "open" : r.state) as Outcome,
      days: Math.max(daysBetween(r.startAt, r.closedAt ?? asOf), 1 / 24),
    }));
}

/** Outcomes by UTC quarter opened; mergeRate is null until at least one PR is decided. */
export function quarterlyPrOutcomes(rows: Row[], asOf: Date) {
  const quarter = d3.utcMonth.every(3)!;
  const current = quarter.floor(asOf);
  const quarters = d3.utcMonths(d3.utcMonth.offset(current, -21), d3.utcMonth.offset(current, 3), 3);
  const cohorts = quarters.map((start) => ({ start, merged: 0, closed: 0, open: 0, total: 0 }));
  const byStart = new Map(cohorts.map((c) => [+c.start, c]));
  for (const row of rows) {
    if (row.kind !== "pr" || !isExternal(row) || row.createdAt > asOf) continue;
    const cohort = byStart.get(+quarter.floor(row.createdAt));
    if (cohort) {
      cohort[row.state]++;
      cohort.total++;
    }
  }
  return cohorts.map((c) => {
    const decided = c.merged + c.closed;
    return { ...c, decided, mergeRate: decided ? c.merged / decided : null };
  });
}

export interface PrOutcomeSummary {
  total: number;
  merged: number;
  closed: number;
  open: number;
  /** Merged share of decided (merged or closed) PRs, with a Wilson 95% interval. */
  mergeRate: Interval | null;
  /** Median days from ready-for-review to merge; null below `MIN_RATE_N` merges. */
  medianMergeDays: number | null;
  /** The same median for the SDK team's own PRs, as a reference for review speed. */
  teamMedianMergeDays: number | null;
}

export function prOutcomeSummary(rows: Row[], asOf: Date, months: number): PrOutcomeSummary {
  const fates = externalPrFates(rows, asOf, months);
  const count = (o: Outcome) => fates.filter((f) => f.outcome === o).length;
  const merged = count("merged");
  const closed = count("closed");
  const since = d3.utcMonth.offset(asOf, -months);
  const teamMerged = rows
    .filter((r) => r.kind === "pr" && r.group === "team" && r.state === "merged" && r.createdAt >= since)
    .map((r) => daysBetween(r.startAt, r.closedAt!));
  return {
    total: fates.length,
    merged,
    closed,
    open: count("open"),
    mergeRate: wilson(merged, merged + closed),
    medianMergeDays: medianIfEnough(fates.filter((f) => f.outcome === "merged").map((f) => f.days)),
    teamMedianMergeDays: medianIfEnough(teamMerged),
  };
}

const medianIfEnough = (days: number[]) => (days.length >= MIN_RATE_N ? d3.median(days)! : null);

export type Posture = "low-volume" | "review-constrained" | "often-declined" | "healthy";

/** Minimum external PRs in the window before the dashboard names a contribution posture. */
export const MIN_POSTURE_PRS = 8;
/** Share of the window's external PRs still undecided at which review capacity is the constraint. */
export const UNDECIDED_SHARE_LIMIT = 0.3;

/**
 * Name the contribution-policy situation from PR outcomes alone. "Often
 * declined" requires the whole 95% interval below one half, so a handful of
 * closures on a small SDK cannot trigger it.
 */
export function posture(s: PrOutcomeSummary): Posture {
  if (s.total < MIN_POSTURE_PRS) return "low-volume";
  if (s.open / s.total >= UNDECIDED_SHARE_LIMIT) return "review-constrained";
  if (s.mergeRate && s.mergeRate.high < 0.5) return "often-declined";
  return "healthy";
}

export function itemUrl(repo: string, row: Pick<Item, "kind" | "number">): string {
  return `https://github.com/${repo}/${row.kind === "pr" ? "pull" : "issues"}/${row.number}`;
}

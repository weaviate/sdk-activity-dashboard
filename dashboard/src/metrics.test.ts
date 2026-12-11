import { describe, expect, it } from "vitest";
import { diagnose, firstReplyTrend, monthlyFlow, monthlyOpenWork, posture, prepare, quarterlyPrOutcomes, repoOverview, responseCohorts, wilson, type PrOutcomeSummary } from "./metrics";
import type { Item } from "./types";

const asOf = new Date("2026-12-10T12:00:00Z");

function issue(created: string, closed: string | null, extra: Partial<Item> = {}): Item {
  return {
    sdk: "x",
    kind: "issue",
    number: 1,
    group: "community",
    created,
    start: created,
    closed,
    state: closed ? "closed" : "open",
    firstResponse: null,
    ...(closed ? {} : { status: "unanswered", waitingSince: created }),
    ...extra,
  };
}

describe("monthlyFlow", () => {
  it("marks the current month partial and measures its backlog at asOf", () => {
    const rows = prepare([issue("2026-12-02T00:00Z", null), issue("2026-11-02T00:00Z", "2026-12-05T00:00Z")]);
    const flow = monthlyFlow(rows, asOf, 2);
    expect(flow.map((m) => m.partial)).toEqual([false, true]);
    expect(flow[0]).toMatchObject({ opened: 1, closed: 0, backlog: 1 });
    expect(flow[1]).toMatchObject({ opened: 1, closed: 1, backlog: 1 });
  });

  it("excludes team PRs from the backlog", () => {
    const pr = issue("2026-11-02T00:00Z", null, { kind: "pr", group: "team", status: "team-wip" });
    expect(monthlyFlow(prepare([pr]), asOf, 1)[0].backlog).toBe(0);
  });
});

describe("monthlyOpenWork", () => {
  it("counts both staff groups once, includes maintainer PRs, and assigns boundary events to the right month", () => {
    const rows = prepare([
      issue("2026-10-01T00:00Z", "2026-12-01T00:00Z", { kind: "pr", state: "merged", group: "team" }),
      issue("2026-11-01T00:00Z", null, { kind: "pr", group: "org" }),
      issue("2026-11-02T00:00Z", "2026-11-05T00:00Z", { kind: "pr", state: "merged", group: "team" }),
      issue("2026-12-10T12:00Z", null, { kind: "pr" }),
      issue("2026-12-10T12:01Z", null, { kind: "pr" }),
      issue("2026-11-01T00:00Z", null, { kind: "pr", status: "draft" }),
      issue("2026-11-01T00:00Z", null),
    ]);
    expect(monthlyOpenWork(rows, "pr", asOf, 2)).toMatchObject([
      { opened: 2, openedByGroup: { staff: 2, community: 0 }, closed: 1, staff: 2, community: 0, partial: false },
      { opened: 1, openedByGroup: { staff: 0, community: 1 }, closed: 1, staff: 1, community: 1, partial: true },
    ]);
  });
});

describe("repoOverview", () => {
  it("counts issue and PR events in complete weeks and splits outstanding items by kind", () => {
    const rows = prepare([
      issue("2026-08-31T00:00Z", "2026-09-07T00:00Z", { kind: "pr", group: "team", state: "merged" }),
      issue("2026-08-01T00:00Z", "2026-11-09T00:00Z"), // carried in; closes at the start of the four-week window
      issue("2026-09-07T00:00Z", null),
      issue("2026-12-01T00:00Z", null, { kind: "pr", group: "team", status: "team-wip" }),
      issue("2026-12-01T00:00Z", null, { kind: "pr", status: "draft" }),
      issue("2026-12-06T23:59Z", null), // last minute of the flow window
      issue("2026-12-07T00:00Z", null), // open now, outside the flow window
    ]);
    const summary = repoOverview(rows, asOf);
    expect(summary.weeks).toHaveLength(13);
    expect(summary.weeks[0]).toMatchObject({ weekEnd: new Date("2026-09-13T00:00Z"), openIssues: 2, openPrs: 0 });
    expect(summary.weeks[8].openIssues).toBe(2);
    expect(summary.weeks[9].openIssues).toBe(1);
    expect(summary.weeks[12]).toMatchObject({ openIssues: 2, openPrs: 1 });
    expect(summary).toMatchObject({ openIssues: 3, openPrs: 1,
      last13: { opened: 3, closed: 2 }, last4: { opened: 2, closed: 1 } });
  });
});

describe("diagnose", () => {
  it("refuses to call a trend on a handful of events", () => {
    const rows = prepare([issue("2026-08-01T00:00Z", null), issue("2026-09-01T00:00Z", null)]);
    expect(diagnose(monthlyFlow(rows, asOf)).trend).toBe("low-volume");
  });

  it("calls sustained growth structural and attributes it to rising arrivals", () => {
    const items: Item[] = [];
    // Baseline year: one in, one out each month.
    for (let m = 0; m < 12; m++) {
      const month = String(m + 1).padStart(2, "0");
      items.push(issue(`2025-${month}-03T00:00Z`, `2025-${month}-20T00:00Z`));
    }
    // Recent six months: five in, one out each month.
    for (let m = 6; m < 12; m++) {
      const month = String(m).padStart(2, "0");
      for (let k = 0; k < 5; k++) items.push(issue(`2026-${month}-0${k + 1}T00:00Z`, k === 0 ? `2026-${month}-25T00:00Z` : null));
    }
    const d = diagnose(monthlyFlow(prepare(items), asOf));
    expect(d.trend).toBe("growing");
    expect(d.sustained).toBe(true);
    expect(d.arrivals.shift).toBe("up");
    expect(d.completions.shift).toBe("flat");
    expect(d.summary).toContain("structural");
  });
});

describe("firstReplyTrend", () => {
  it("reconciles waiting items with arrivals, replies and unanswered closures at UTC week boundaries", () => {
    const rows = prepare([
      issue("2026-09-01T00:00Z", null, { firstResponse: "2026-11-09T00:00Z" }),
      issue("2026-10-01T00:00Z", "2026-11-10T00:00Z"),
      issue("2026-11-30T00:00Z", null), // exactly seven days old at the final cutoff
      issue("2026-12-07T00:00Z", null), // next week
      issue("2026-12-01T00:00Z", null, { kind: "pr" }), // an external PR is not part of the issue queue
      issue("2026-12-01T00:00Z", null, { group: "team" }),
    ]);
    const trend = firstReplyTrend(rows, asOf);
    expect(trend.weeks).toHaveLength(26);
    expect(trend.weeks[0].weekEnd).toEqual(new Date("2026-06-14T00:00Z"));
    expect(trend.weeks.at(-5)).toMatchObject({ total: 2, overdue: 2 });
    expect(trend.weeks.at(-1)).toMatchObject({ total: 1, overdue: 0, withinTarget: 1 });
    expect(trend).toMatchObject({ arrived: 1, replied: 1, closedUnanswered: 1 });
  });

  it("scores two complete, fully aged arrival windows rather than the four most recent weeks", () => {
    const rows = prepare([
      issue("2026-11-01T23:59Z", null),
      issue("2026-11-02T00:00Z", null, { kind: "pr", firstResponse: "2026-11-09T00:00Z" }),
      issue("2026-11-29T23:59Z", null),
      issue("2026-11-08T00:00Z", "2026-11-09T00:00Z"), // withdrawn
      issue("2026-11-30T00:00Z", null), // excluded with the rest of its week
    ]);
    const { previous, latest } = firstReplyTrend(rows, asOf);
    expect(previous).toMatchObject({ answered: 0, eligible: 1 });
    expect(latest).toMatchObject({ answered: 1, eligible: 2, until: new Date("2026-11-30T00:00Z") });
  });
});

describe("responseCohorts", () => {
  it("skips items still inside the response window and items withdrawn before it", () => {
    const rows = prepare([
      issue("2026-12-08T00:00Z", null), // too young to judge
      issue("2026-10-01T00:00Z", "2026-10-02T00:00Z"), // withdrawn without needing a reply
      issue("2026-10-01T00:00Z", null, { firstResponse: "2026-10-03T00:00Z" }),
      issue("2026-10-05T00:00Z", null, { firstResponse: "2026-11-30T00:00Z" }),
    ]);
    const q4 = responseCohorts(rows, asOf, 1)[0];
    expect(q4).toMatchObject({ eligible: 2, responded: 1, partial: true });
  });
});

describe("quarterlyPrOutcomes", () => {
  it("groups external PR outcomes by opening quarter and retains empty quarters", () => {
    const rows = prepare([
      issue("2025-01-01T00:00Z", "2026-02-02T00:00Z", { kind: "pr", state: "merged" }),
      issue("2025-03-31T23:59Z", null, { kind: "pr" }),
      issue("2025-01-03T00:00Z", "2025-06-01T00:00Z", { kind: "pr" }),
      issue("2025-04-01T00:00Z", "2025-04-02T00:00Z", { kind: "pr" }),
      issue("2025-07-01T00:00Z", null, { kind: "pr" }),
      issue("2025-01-01T00:00Z", null, { kind: "pr", group: "team" }),
      issue("2025-01-01T00:00Z", null),
    ]);
    const quarters = quarterlyPrOutcomes(rows, asOf);
    expect(quarters).toHaveLength(8);
    expect(quarters[0]).toEqual({ start: new Date("2025-01-01T00:00Z"), merged: 1, closed: 1, open: 1, total: 3, decided: 2, mergeRate: 0.5 });
    expect(quarters[1]).toMatchObject({ merged: 0, closed: 1, open: 0, total: 1, decided: 1, mergeRate: 0 });
    expect(quarters[2]).toMatchObject({ total: 1, open: 1, decided: 0, mergeRate: null });
    expect(quarters[7]).toMatchObject({ start: new Date("2026-10-01T00:00Z"), total: 0, mergeRate: null });
  });
});

describe("posture", () => {
  const summary = (merged: number, closed: number, open: number): PrOutcomeSummary => ({
    total: merged + closed + open,
    merged,
    closed,
    open,
    mergeRate: wilson(merged, merged + closed),
    medianMergeDays: null,
    teamMedianMergeDays: null,
  });

  it("does not call a small SDK often-declined on a few closures", () => {
    expect(posture(summary(1, 5, 0))).toBe("low-volume");
    expect(posture(summary(3, 6, 0))).toBe("healthy");
  });

  it("calls review capacity the constraint before judging merge rate", () => {
    expect(posture(summary(2, 10, 6))).toBe("review-constrained");
    expect(posture(summary(2, 18, 2))).toBe("often-declined");
  });
});

describe("wilson", () => {
  it("keeps the interval wide for tiny samples", () => {
    const i = wilson(2, 2)!;
    expect(i.rate).toBe(1);
    expect(i.low).toBeLessThan(0.4);
    expect(i.high).toBe(1);
  });
});

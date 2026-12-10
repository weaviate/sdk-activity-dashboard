/** Definitions and caveats, so readers can judge how far to trust each number. */
import type { Context } from "../context";
import { h, section } from "../dom";
import { MIN_RATE_N, MIN_TREND_EVENTS, RESPONSE_TARGET_DAYS } from "../metrics";
import { fmtInt } from "../theme";

export function method(ctx: Context): HTMLElement {
  const root = section("method", "Method", "How to read these numbers", "");
  root.querySelector(".lede")?.remove();
  const bots = ctx.sdks.reduce((sum, s) => sum + s.botItemsExcluded, 0);
  const defs: [string, string][] = [
    [
      "Author groups",
      "SDK team = logins on the internal staff roster. Other Weaviate staff = organisation members not on the roster (for example, core database engineers). Community = everyone else. Bots are removed entirely " +
        `(${fmtInt(bots)} items in this snapshot).`,
    ],
    [
      "Backlog",
      "All open issues plus open, non-draft pull requests from outside the SDK team. The team's own PRs are work in progress, not backlog.",
    ],
    [
      "Growing vs temporary",
      "A trend is called only when the backlog moved by at least 15% (or 3 items) over the last six complete months and at least " +
        `${MIN_TREND_EVENTS} items moved. It is labelled structural when inflow beat closures in four or more of those six months. ` +
        "Arrival and closure rates are compared with the prior twelve months using a ±2σ Poisson band, so small SDKs are not called on noise.",
    ],
    [
      "Waiting on the team",
      "An open external item with no comment, review, or close by an SDK team member yet, or where a non-team human posted after the team's last reply. Bot comments never count as a response. Pull requests start waiting when marked ready for review.",
    ],
    [
      `Answered within ${RESPONSE_TARGET_DAYS} days`,
      "Measured on items opened in each quarter. Items still younger than the target are left out, as are items the author withdrew before the target without a reply. " +
        `Percentages appear only when at least ${MIN_RATE_N} items qualify; whiskers are Wilson 95% intervals.`,
    ],
    [
      "No 1st reply",
      "An open, non-draft issue or PR from outside the SDK team that no team member has commented on, reviewed, or closed. " +
        "Team follow-up is the rest of \"waiting on the team\": the team replied once, then the contributor replied last.",
    ],
    [
      "First-reply turnaround",
      "Items from outside the team that became ready in the last 180 days. The distribution covers answered items only, so the " +
        "count of items still open with no reply sits beside it; the median alone would hide them.",
    ],
    [
      "PR outcomes and posture",
      "External PRs opened in the last 12 months. Merge rate uses decided PRs only (merged or closed) with a Wilson 95% interval. " +
        "Posture is named only with at least 8 PRs: review-constrained when 30% or more are undecided, often declined when the whole interval is below 50%. " +
        "First-time PRs are an author's first external PR to that repository in the fetched history.",
    ],
    [
      "Privacy",
      "This page and its data file contain no GitHub logins. Participation figures are counts produced at build time. The page shows aggregates only; the bundled snapshot still carries open-item titles (with @mentions masked) because it is shared with SDK Pulse.",
    ],
    [
      "Limits",
      "The fetch reads up to the first 15 and last 5 comments and reviews per item, which covers the first response and the latest turn for nearly all items. Timestamps are UTC.",
    ],
  ];
  root.append(h("dl", { class: "defs" }, ...defs.flatMap(([term, body]) => [h("dt", {}, term), h("dd", {}, body)])));
  return root;
}

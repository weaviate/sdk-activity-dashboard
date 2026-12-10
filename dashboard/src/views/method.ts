/** Section 05: Definitions and caveats, styled as a scannable editorial reference grid. */
import type { Context } from "../context";
import { h, section } from "../dom";
import { MIN_RATE_N, RESPONSE_TARGET_DAYS } from "../metrics";
import { fmtInt } from "../theme";

export function method(ctx: Context): HTMLElement {
  const root = section(
    "method",
    "05",
    "Method & caveats",
    "How to read these numbers",
    "Definitions, inclusion rules, and snapshot boundaries behind every metric on this page.",
  );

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
      "State of the repos",
      "Open now counts issues and PRs, including team PRs. The bars count openings and closures (including merges) over the last 13 complete Monday–Sunday weeks (UTC) and the last 4 of those weeks. Each column uses its own scale, shared across repos. Bots and currently open drafts are excluded. " +
        "Each weekly bar stacks the issues and PRs still open at the end of Sunday, based on creation and closure dates.",
    ],
    [
      "Waiting on the team",
      "An open external item with no comment, review, or close by an SDK team member yet, or where a non-team human posted after the team's last reply. Bot comments never count as a response. Pull requests start waiting when marked ready for review.",
    ],
    [
      `Answered within ${RESPONSE_TARGET_DAYS} days`,
      "The comparison groups external issues and PRs by when they became ready. It uses two adjacent four-week windows ending at least seven days before the snapshot, excluding items closed without a reply within the target. " +
        `Below ${MIN_RATE_N} eligible arrivals, the chart shows counts rather than a percentage.`,
    ],
    [
      "No 1st reply",
      "An open, non-draft issue or PR from outside the SDK team that no team member has commented on, reviewed, or closed. " +
        "Team follow-up is the rest of \"waiting on the team\": the team replied once, then the contributor replied last.",
    ],
    [
      "Weekly first-response queue",
      "This chart counts only issues opened outside the SDK team, not PRs. Each Sunday close is estimated from issue creation, first response and closure times. Issues leave on the first recorded team response (including a team closure) or on closure without one. The snapshot does not preserve every reopening. The four-way queue breakdown is shown only for the snapshot date.",
    ],
    [
      "External PR outcomes",
      "The 12-month merge rate uses decided PRs only (merged or closed without merging), with a Wilson 95% interval. The quarterly chart instead shows outcomes as a share of all external PRs opened that quarter, including those still open.",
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

  root.append(
    h(
      "div",
      { class: "panel method-panel" },
      h(
        "dl",
        { class: "defs-grid" },
        ...defs.map(([term, body], i) =>
          h(
            "div",
            { class: "def-item" },
            h(
              "dt",
              {},
              h("span", { class: "def-num" }, String(i + 1).padStart(2, "0")),
              term,
            ),
            h("dd", {}, body),
          ),
        ),
      ),
    ),
  );
  return root;
}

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
      "Weaviate staff includes anyone on the maintainer roster or identified by GitHub as an organisation member or owner. Community covers all remaining authors. The monthly charts count each item once, regardless of overlapping roles. Bots are excluded " +
        `(${fmtInt(bots)} items in this snapshot).`,
    ],
    [
      "Monthly open work",
      "Each point counts issues or PRs still open at month end, or at the snapshot date for the partial month. The two bar charts count items by creation month and author group, even if the item has since closed or merged. Currently open drafts are excluded throughout. Historical counts use creation and closure dates and may miss reopenings.",
    ],
    [
      "State of the repos",
      "Open now counts issues and PRs, including team PRs. The bars count openings and closures (including merges) over the last 13 complete Monday–Sunday weeks (UTC) and the last 4 of those weeks. Each column uses its own scale, shared across repos. Bots and currently open drafts are excluded. " +
        "Each weekly bar stacks the issues and PRs still open at the end of Sunday, based on creation and closure dates.",
    ],
    [
      "Maintainer responses",
      "For response and contribution metrics, external means the author is not on the maintainer roster, not necessarily outside Weaviate. A response is a recorded comment, review, or closure by a maintainer other than the author; bots do not count.",
    ],
    [
      `Answered within ${RESPONSE_TARGET_DAYS} days`,
      "Items are grouped by the UTC quarter when the issue opened or the PR became ready. The current quarter is partial. The denominator excludes arrivals younger than seven days and items closed without a response within seven days. " +
        `Below ${MIN_RATE_N} eligible arrivals, the chart shows counts rather than a percentage.`,
    ],
    [
      "No 1st reply",
      "An open external issue or non-draft PR with no maintainer response. Maintainer follow-up means a maintainer responded and someone outside the roster spoke afterward.",
    ],
    [
      "Weekly first-response queue",
      "This chart counts only issues opened outside the maintainer roster, not PRs. Each Sunday close is estimated from issue creation, first response and closure times. Issues leave on the first recorded maintainer response (including closure by a maintainer) or on closure without one. The snapshot does not preserve every reopening. The four-way queue breakdown is shown only for the snapshot date.",
    ],
    [
      "External PR outcomes",
      "Both merge rates divide merged PRs by decided PRs (merged or closed unmerged). The 12-month chart includes a Wilson 95% interval. The quarterly charts group PRs by when they opened. Still-open PRs count toward volume but not the rate, so newer cohorts can change as decisions arrive.",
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

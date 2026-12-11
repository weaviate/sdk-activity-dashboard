/**
 * Signed editorial copy. Dates and figures describe the reviewed snapshot, not the live charts.
 * Each note leads with `claim` and an optional key `figure`; `paragraphs` give the supporting detail.
 */
export const teamReadout = {
  author: "JP Hwang",
  published: "2026-12-11",
  dataThrough: "2026-12-10",
  notes: [
    {
      title: "State of the repos",
      chart: "overview",
      claim: "Python remains our busiest SDK.",
      figure: "137 of 317",
      figureLabel: "13-week openings in Python; 180 across the other four SDKs",
      paragraphs: [
        "Over the last 13 complete weeks, Python saw 137 issues and PRs opened and 150 closed or merged, while others maintained steady activity alongside it.",
        "Part of this activity comes from rising community participation. This is encouraging to see, but also creates new logistical pressure for the team. The charts below break this down further:",
      ],
    },
    {
      title: "Monthly open work and arrivals",
      chart: "monthly-pr",
      claim: "Community Py & TS PRs climbed steeply in 2026H2.",
      figure: "31 → 90",
      figureLabel: "Python community PRs: H1 (6 mo) vs Jul–Nov (5 mo)",
      paragraphs: [
        'Look at "Opened by community" in the "PRs - Python" and "PRs - TypeScript" cards. In Python, community PRs jumped from 31 across 2026H1 to 90 across 2026H2, with December not included. TypeScript went from 1 community PR in 2026H1 to 31 in 2026H2, pushing its open community PR count from 1 in July to 25.',
        "This looks consistent with the broader industry trend. We appreciate the enthusiasm, but reviewing that volume takes real maintainer bandwidth, and the next section points to a second, trickier problem.",
      ],
    },
    {
      title: "How often do we merge external contributions?",
      chart: "pr-history",
      claim: "Python's merge rate on decided external PRs has stepped down every quarter since Q4 2025.",
      figure: "83% → 46%",
      figureLabel: "Python external PR merge rate of decided, Q4 '25 to Q4 '26 (in progress)",
      paragraphs: [
        'In "External PR outcomes by quarter opened", Python has the largest sample size. Its merge rate of decided PRs fell from 83% in Q4 2025 (5 of 6) through 73% in Q1 2026 (8 of 11), 58% in Q2 (11 of 19), and 57% in Q3 (25 of 44), to 46% so far in Q4 (13 of 28, with 19 PRs still open).',
        "It is risky to over-generalise from this alone because the earlier quarters had small counts and Q4 is still open. Even so, the slide may signal lower average PR quality than we saw before. These trends are leading us to reconsider our contribution policy and guidelines.",
      ],
    },
    {
      title: "Open work and first replies",
      chart: "queue",
      claim: "Many external issues and PRs are waiting on us.",
      figure: "61",
      figureLabel: "external items with no first reply across all 5 SDKs (46 PRs, 15 issues)",
      paragraphs: [
        'We can do better on our side, too. At the snapshot date, 61 open external items had received no first maintainer reply, mostly in TypeScript (27) and Python (25). On "External issues still waiting for a first maintainer response", Go cleared its queue to 0 and TypeScript dropped from 14 to 5, while Python sits at 7 and Java rose to 5. We want those waiting queues to keep shrinking even as contributions grow.',
        'At the same time, "Did new arrivals get a reply within 7 days?" indicates difficulties to be timely as volume climbs. In Python, eligible arrivals rose from 11–17 per quarter through Q1 2026 to 53 in Q3 and 52 so far in Q4, while our 7-day reply rate sat at 33%–42% across Q2–Q4. TypeScript is at 33% (6 of 18) and Java at 11% (1 of 9) so far in Q4.',
      ],
    },
    {
      title: "Remedial actions",
      claim: "We are rethinking how to channel maintainer and community effort without sacrificing quality or respect.",
      paragraphs: [
        "These are challenging times for open-source projects and their communities alike. AI coding tools have massively empowered contributors, and as maintainers we need a better way to direct both our effort and the community's so we remain respectful of every contribution while keeping these SDKs well managed and high quality.",
        "Proposed Q1 trial (for team review):",
      ],
      sections: [
        {
          heading: "1. Encourage issues, gate PRs (through Q1)",
          items: [
            {
              label: "Issues",
              text: "Ask contributors to open an issue first (bugs with repro, features, API changes, speculative fixes). We triage within 7 days as community contribution welcome, maintainer-owned, or needs-info.",
            },
            {
              label: "PRs",
              text: "Accepted only for community contribution welcome issues (with preference to the OP), minimal failing test PRs, or trivial docs/typo fixes.",
            },
            {
              label: "Enforcement",
              text: "Close non-matching PRs with a saved reply pointing to issue creation (manual first, automate later). For PRs linked to an unlabelled issue, comment and assess if it is the author's first PR during the trial; otherwise close.",
            },
          ],
        },
        {
          heading: "2. Add AGENTS.md across all 5 SDKs",
          items: [
            {
              label: "Stop rule",
              text: "Lead with the rule above (mirrored or linked from CONTRIBUTING.md and the PR template) so external agents open issues instead of unsolicited PRs.",
            },
            {
              label: "Boundaries & setup",
              text: "List maintainer-owned core subsystems (baseline: batching, gRPC, OIDC, connection lifecycle; each SDK owner confirms additions), required bug-report fields, and exact test/lint commands.",
            },
          ],
        },
      ],
    },
  ],
};

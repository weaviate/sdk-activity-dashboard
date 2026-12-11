/** Signed editorial copy. Dates and figures describe the reviewed snapshot, not the live charts. */
export const teamReadout = {
  author: "JP Hwang",
  published: "2026-12-11",
  dataThrough: "2026-12-10",
  notes: [
    {
      title: "State of the repos",
      chart: "overview",
      paragraphs: [
        "Python remains our busiest SDK: 137 issues and PRs opened in the last 13 complete weeks. The change that stands out most to us, though, is how many more PRs the community is bringing to the Python and TypeScript clients.",
      ],
    },
    {
      title: "Monthly open work and arrivals",
      chart: "monthly-pr",
      paragraphs: [
        'Look at “Opened by community” in the “PRs - Python” and “PRs - TypeScript” cards. From February through June, the community opened 30 Python PRs. From July through November, it opened 90. TypeScript went from no community PRs to 31 over the same two five-month periods. We’ve left December out of that comparison because it’s still in progress.',
        'We’re glad people are taking the time to improve these clients. The increase also asks more of reviewers: someone needs to understand each proposal, see how it fits the SDK, and give its author a useful answer. Coding agents may be making it easier to propose changes, but we don’t track which tools contributors use.',
      ],
    },
    {
      title: "How often do we merge external contributions?",
      chart: "pr-history",
      paragraphs: [
        'Python gives us the most data here. Of the external PRs opened in Q4 2025 that had reached a decision by the snapshot date, we merged 5 of 6. For Q3 2026, it was 25 of 44. For Q4 2026 so far, it’s 13 of 28, with another 19 still open. Here, external means outside the SDK maintainer roster, so it includes some Weaviate staff as well as community contributors.',
        'That decline deserves a closer look, but merge rate isn’t a measure of quality. We’ve seen contributors independently submit fixes for the same issue. Even when both fixes are sound, we generally need only one. That’s a frustrating way for someone to find out their work won’t land.',
      ],
    },
    {
      title: "Open work and first replies",
      chart: "queue",
      paragraphs: [
        'We can do better on our side, too. At the snapshot date, 25 external issues and PRs in Python and 27 in TypeScript had received no first maintainer response. We want those queues to shrink. The seven-day reply chart gives us a way to check whether new contributors are hearing from us sooner, rather than judging progress only by how many old items we close.',
      ],
    },
    {
      title: "What we’ll do next",
      paragraphs: [
        'We’re reconsidering our contribution guidelines, particularly how someone can tell before writing a fix whether the team wants the change and whether another contributor is already working on it. Clearer guidance won’t replace a timely maintainer reply. We owe contributors both.',
      ],
    },
  ],
};

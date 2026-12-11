# SDK Pulse

The Meridian dashboard summarizes open work, response times, external contributions, and backlog trends across five Weaviate client SDKs. The header shows cross-SDK totals; the charts below break them down by SDK. [`../docs/dashboard-goals.md`](../docs/dashboard-goals.md) defines the goals and boundaries.

## View it

From `dashboard/`:

```bash
npm ci
npm run build      # writes dist/index.html
open dist/index.html
```

`dist/index.html` is a single self-contained file that opens from disk. For design review, open the [chart palette proposal](../docs/chart-palette.html) to compare swatches and their recommended uses. The design decisions cover [card accents](../docs/adr/0001-no-decorative-card-accents.md) and [click cues and chart tooltips](../docs/adr/0002-do-not-imply-a-click-where-none-exists.md).

## Team readout

JP Hwang's December 11, 2026 notes appear as signed yellow notes directly below the charts they discuss; the label on each note's tape names the section above it. The closing note, with next actions, follows the queue section. The link under the dashboard title jumps to the first note. Links beneath each signature take you to the previous or next note in the readout.

The [signed readout](src/readouts/2026-12-11.ts) records its publication date, the data cutoff, and the figures the author reviewed. The charts refresh weekly; the notes do not. Each note leads with a one-line `claim` and an optional key `figure`, followed by its supporting paragraphs. To add the next readout, create a dated file in the same directory, point [the view](src/views/teamReadout.ts) to it, and use existing chart IDs for chart-specific notes. A note without a chart becomes the closing note.

## Publish to GitHub Pages

In **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**. The [Pages workflow](../.github/workflows/pages.yml) runs on `main`:

- Every Monday at 06:17 UTC.
- On pushes that change `dashboard/`, `data/staff.json`, or the workflow itself.
- On demand from **Actions → Publish dashboard to GitHub Pages → Run workflow**.

Each run fetches all five SDKs with the built-in `GITHUB_TOKEN`, builds a fresh snapshot, and publishes `dashboard/dist/` as the site root. If the fetch, validation, tests, or build fail, the previous site stays live. The workflow does not commit the snapshot or upload raw data. The checked-in snapshot is for offline builds.

GitHub disables scheduled workflows in public repositories after 60 days without repository activity. If the dashboard stops refreshing, check the workflow in **Actions** and re-enable it if needed.

## Identify a dashboard build

The footer pairs the checked-out Git revision with the snapshot's `asOf` time, for example `v0.1.0 · Data as of 2026-12-11 00:17 UTC`. `asOf` is the earliest fetch time across the five SDKs, not the time the page was built. A weekly refresh changes the timestamp without requiring a new tag.

Vite embeds `git describe --tags --match 'v[0-9]*' --always` at build time. On a tagged commit it shows the tag. Between tags, `v0.1.0-3-gabc1234` means three commits since `v0.1.0`, at commit `abc1234`. With no reachable version tag it shows the short commit hash; without Git metadata it shows `unversioned`. Pages checks out the full history so the same command works locally and in CI.

Tag milestone commits with an annotated `vX.Y.Z` tag. Push the tag with `main` so the deploy can see it; a tag-only push does not trigger deployment.

## Refresh the data

The pipeline is SDK Pulse's, with one added field (`participation[].firstTimePrs`). It needs [uv](https://docs.astral.sh/uv/) and a GitHub token.

```bash
uv run pipeline/fetch.py   # GitHub GraphQL -> data/raw/*.json (git-ignored; contains logins)
uv run pipeline/build.py   # all five raw files + ../data/staff.json -> data/snapshot.json (login-free)
npm run build
```

## Sections

1. **State of the repos:** open issues and PRs (including team PRs), opened and closed/merged counts for the last 13 and 4 complete weeks on separate scales shared across SDKs, and a weekly bar chart stacking the issues and PRs still open at each week end.
2. **Monthly open work:** the cards show 24 months per SDK, with green charts for issues, purple charts for PRs, and a legend above each set. Solid lines count open items from Weaviate staff; dashed lines count open items from the community. Two aligned bar charts count items opened each month, with community above staff. Both use the same count scale within a card. The last tick labels the partial month; its grey bars show actual arrivals through the snapshot date. Maintainer-authored PRs count; currently open drafts do not.
3. **Contribution policy:** external PR outcomes (merged, closed, still open) beside the merge rate of decided PRs with a 95% interval. Five side-by-side cards group external PRs by opening quarter on common scales. The cards wrap on smaller screens. The upper bars split arrivals into decided and still-open PRs. The lower points show merged / decided for the same opening quarter. A quarter with no decisions has no point; a quarter with decisions but no merges has a point at 0%.
4. **Queue & turnaround:**
   - *All open issues and non-draft PRs by SDK:* current queue by reply status.
   - *External issues waiting for a first response:* 26 week-end counts split by wait age, with four-week arrivals, first responses, and closures without a response.
   - *Replies within 7 days:* shows answered and eligible arrivals for eight quarters, including the partial current quarter. Only arrivals at least seven days old qualify. Darker blue means a higher seven-day reply rate. Fewer than five eligible arrivals show unshaded counts; a dash means none were eligible. For replies and contributions, external means outside the maintainer roster, not outside Weaviate.
5. **Method:** definitions and thresholds.

## Tests

```bash
uv run python -m pytest   # attribution, waiting status, first-time PR counts, snapshot validation
npm test           # trend calls, response cohorts, intervals, posture thresholds
```

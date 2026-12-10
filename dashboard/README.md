# SDK Pulse

The Meridian dashboard summarizes open work, response times, external contributions, and backlog trends across five Weaviate client SDKs. The header shows cross-SDK totals; the charts below break them down by SDK. [`../docs/dashboard-goals.md`](../docs/dashboard-goals.md) defines the goals and boundaries.

## View it

From `dashboard/`:

```bash
npm ci
npm run build      # writes dist/index.html
open dist/index.html
```

`dist/index.html` is a single self-contained file that opens from disk.

## Publish to GitHub Pages

In **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**. When a push to `main` changes `dashboard/` or the [Pages workflow](../.github/workflows/pages.yml), the workflow builds from the committed snapshot and publishes `dashboard/dist/` as the site root. There is no need to commit `dist/index.html` or copy it to `docs/`.

## Refresh the data

The pipeline is SDK Pulse's, with one added field (`participation[].firstTimePrs`). It needs [uv](https://docs.astral.sh/uv/) and a GitHub token.

```bash
uv run pipeline/fetch.py   # GitHub GraphQL -> data/raw/*.json (git-ignored; contains logins)
uv run pipeline/build.py   # raw + ../../data/staff.json -> data/snapshot.json (login-free)
npm run build
```

## Sections

1. **State of the repos:** open issues and PRs (including team PRs), opened and closed/merged counts for the last 13 and 4 complete weeks on separate scales shared across SDKs, and a weekly bar chart stacking the issues and PRs still open at each week end.
2. **Queue & turnaround:**
   - *All open issues and non-draft PRs by SDK:* current queue by reply status, alongside each SDK's total open count at the last 26 Sunday closes.
   - *External issues waiting for a first response:* 26 week-end counts split by wait age, with four-week arrivals, first responses, and closures without a response.
   - *Replies within 7 days:* compares two four-week arrival cohorts after both have had a full response window. Small cohorts show counts.
3. **Contribution policy:** external PR outcomes (merged, closed, still open) beside the merge rate of decided PRs with a 95% interval. Five side-by-side cards group external PRs by opening quarter on common scales. The cards wrap on smaller screens. A short count chart sits above a 100% stacked outcome chart on the same quarter axis; quarters with no PRs have no percentage bar.
4. **Backlog health:** SDK Pulse's monthly backlog and flow small multiples.
5. **Method:** definitions and thresholds.

## Tests

```bash
uv run pytest      # attribution, waiting status, first-time PR counts, login-free snapshot
npm test           # trend calls, response cohorts, intervals, posture thresholds
```

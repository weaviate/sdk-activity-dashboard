"""Fetch issues and pull requests for one or more SDK repositories into data/raw/.

The raw files keep GitHub logins because build.py needs them for attribution.
They are git-ignored and must never be published; only build.py output is.

Usage:
    uv run pipeline/fetch.py                 # all SDK repositories
    uv run pipeline/fetch.py --repo weaviate/java-client
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

from config import RAW_DIR, SDKS

GRAPHQL_URL = "https://api.github.com/graphql"
PAGE_SIZE = 40

ACTOR = "author { __typename login }"
COMMON_FIELDS = f"""
  number title url state createdAt closedAt updatedAt authorAssociation
  {ACTOR}
  labels(first: 20) {{ nodes {{ name }} }}
  firstComments: comments(first: 15) {{ totalCount nodes {{ createdAt {ACTOR} }} }}
  lastComments: comments(last: 5) {{ nodes {{ createdAt {ACTOR} }} }}
  closedEvents: timelineItems(itemTypes: [CLOSED_EVENT], last: 1) {{
    nodes {{ ... on ClosedEvent {{ createdAt actor {{ __typename login }} }} }}
  }}
"""

ISSUES_QUERY = f"""
query($owner: String!, $name: String!, $cursor: String) {{
  rateLimit {{ cost remaining resetAt }}
  repository(owner: $owner, name: $name) {{
    issues(first: {PAGE_SIZE}, after: $cursor, orderBy: {{field: CREATED_AT, direction: ASC}}) {{
      totalCount
      pageInfo {{ hasNextPage endCursor }}
      nodes {{ {COMMON_FIELDS} stateReason }}
    }}
  }}
}}
"""

PULLS_QUERY = f"""
query($owner: String!, $name: String!, $cursor: String) {{
  rateLimit {{ cost remaining resetAt }}
  repository(owner: $owner, name: $name) {{
    pullRequests(first: {PAGE_SIZE}, after: $cursor, orderBy: {{field: CREATED_AT, direction: ASC}}) {{
      totalCount
      pageInfo {{ hasNextPage endCursor }}
      nodes {{
        {COMMON_FIELDS}
        isDraft mergedAt
        firstReviews: reviews(first: 15) {{ nodes {{ submittedAt {ACTOR} }} }}
        lastReviews: reviews(last: 5) {{ nodes {{ submittedAt {ACTOR} }} }}
        readyEvents: timelineItems(itemTypes: [READY_FOR_REVIEW_EVENT], last: 1) {{
          nodes {{ ... on ReadyForReviewEvent {{ createdAt }} }}
        }}
      }}
    }}
  }}
}}
"""


def github_token() -> str:
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if token:
        return token
    try:
        return subprocess.run(
            ["gh", "auth", "token"], check=True, capture_output=True, text=True
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        sys.exit("Set GITHUB_TOKEN or log in with `gh auth login`.")


def graphql(token: str, query: str, variables: dict) -> dict:
    body = json.dumps({"query": query, "variables": variables}).encode()
    for attempt in range(5):
        request = urllib.request.Request(
            GRAPHQL_URL,
            data=body,
            headers={"Authorization": f"bearer {token}", "Content-Type": "application/json"},
        )
        try:
            # GRAPHQL_URL is a fixed https constant, so no other scheme can reach urlopen.
            with urllib.request.urlopen(request, timeout=90) as response:  # noqa: S310
                payload = json.load(response)
        except (urllib.error.URLError, TimeoutError) as error:
            # GitHub returns 502/504 for heavy nested pages; back off and retry.
            wait = 2**attempt * 3
            print(f"  retrying after {error!r} in {wait}s", file=sys.stderr)
            time.sleep(wait)
            continue
        if payload.get("errors"):
            raise RuntimeError(payload["errors"])
        return payload["data"]
    raise RuntimeError("GitHub GraphQL request failed after retries")


def fetch_connection(token: str, repo: str, query: str, field: str) -> list[dict]:
    owner, name = repo.split("/")
    nodes: list[dict] = []
    cursor = None
    while True:
        data = graphql(token, query, {"owner": owner, "name": name, "cursor": cursor})
        connection = data["repository"][field]
        nodes.extend(connection["nodes"])
        print(
            f"  {repo} {field}: {len(nodes)}/{connection['totalCount']}"
            f" (rate limit remaining {data['rateLimit']['remaining']})",
            file=sys.stderr,
        )
        if not connection["pageInfo"]["hasNextPage"]:
            return nodes
        cursor = connection["pageInfo"]["endCursor"]


def fetch_repo(token: str, repo: str) -> Path:
    fetched_at = datetime.now(UTC).isoformat(timespec="seconds")
    issues = fetch_connection(token, repo, ISSUES_QUERY, "issues")
    pulls = fetch_connection(token, repo, PULLS_QUERY, "pullRequests")
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    out = RAW_DIR / f"{repo.replace('/', '__')}.json"
    out.write_text(
        json.dumps({"repo": repo, "fetchedAt": fetched_at, "issues": issues, "pulls": pulls})
    )
    print(f"{repo}: {len(issues)} issues, {len(pulls)} PRs -> {out}", file=sys.stderr)
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch SDK issues and pull requests.")
    parser.add_argument("--repo", action="append", help="owner/name; repeatable")
    args = parser.parse_args()
    repos = args.repo or [sdk["repo"] for sdk in SDKS]
    token = github_token()
    for repo in repos:
        fetch_repo(token, repo)


if __name__ == "__main__":
    main()

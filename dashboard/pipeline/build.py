"""Turn raw GitHub data into the published, login-free dashboard snapshot.

Reads data/raw/*.json (written by fetch.py) and the staff roster, then writes
data/snapshot.json. The snapshot holds one record per issue or pull
request with derived fields (author group, response times, waiting status)
plus aggregate contributor counts. It never contains GitHub logins.

Usage:
    uv run pipeline/build.py
"""

from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Literal

from config import EXTRA_BOT_LOGINS, RAW_DIR, SDKS, SNAPSHOT_PATH, STAFF_PATH

Group = Literal["team", "org", "community", "bot"]

# Repository-level associations that mark a Weaviate organisation member who is
# not on the SDK staff roster (for example, core database engineers).
ORG_ASSOCIATIONS = {"MEMBER", "OWNER"}

# GitHub @mentions in titles are logins; replace them before publishing.
MENTION = re.compile(r"(?<![\w.])@[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})")

# Snapshot keys that would indicate identity data leaking into the published file.
FORBIDDEN_KEYS = {"login", "author", "actor", "user"}


@dataclass(frozen=True)
class Activity:
    """One human or bot action on an item: a comment, review, or close."""

    at: str
    login: str | None
    is_bot: bool


def is_bot(actor: dict | None) -> bool:
    if not actor:
        return False
    login = actor["login"].lower()
    return actor.get("__typename") == "Bot" or login.endswith("[bot]") or login in EXTRA_BOT_LOGINS


def author_group(node: dict, staff: set[str]) -> Group:
    """Attribute an item to an author group; staff.json decides who is internal."""
    author = node.get("author")
    if is_bot(author):
        return "bot"
    if author and author["login"].lower() in staff:
        return "team"
    if node.get("authorAssociation") in ORG_ASSOCIATIONS:
        return "org"
    return "community"


def activities(node: dict) -> list[Activity]:
    """Collect comments, reviews, and the closing event, deduplicated and sorted."""
    raw: list[tuple[str, dict | None]] = []
    for key in ("firstComments", "lastComments"):
        raw += [(c["createdAt"], c.get("author")) for c in node[key]["nodes"]]
    for key in ("firstReviews", "lastReviews"):
        raw += [
            (r["submittedAt"], r.get("author"))
            for r in node.get(key, {}).get("nodes", [])
            if r.get("submittedAt")
        ]
    raw += [(e["createdAt"], e.get("actor")) for e in node["closedEvents"]["nodes"] if e]

    seen: dict[tuple[str, str | None], Activity] = {}
    for at, actor in raw:
        login = actor["login"].lower() if actor else None
        seen[(at, login)] = Activity(at=at, login=login, is_bot=is_bot(actor))
    return sorted(seen.values(), key=lambda a: a.at)


def review_start(node: dict) -> str:
    """When an item became ready for attention: PRs wait from their last ready-for-review event."""
    ready = [e["createdAt"] for e in node.get("readyEvents", {}).get("nodes", []) if e]
    return max([node["createdAt"], *ready])


def waiting_status(
    node: dict, group: Group, history: list[Activity], staff: set[str], start: str
) -> tuple[str, str | None]:
    """Classify who an open item is waiting on, and since when.

    Returns (status, waiting_since). Statuses:
      draft        - unfinished PR; excluded from waiting metrics
      team-wip     - authored by the SDK team
      unanswered   - external item with no SDK team response yet
      awaiting-team - team responded, but an external human spoke after
      awaiting-author - the team spoke last; the ball is with the contributor
    """
    if node.get("isDraft"):
        return "draft", None
    if group == "team":
        return "team-wip", None

    author = (node.get("author") or {}).get("login", "").lower()
    humans = [a for a in history if not a.is_bot and a.at >= start]
    team_times = [a.at for a in humans if a.login in staff and a.login != author]
    if not team_times:
        return "unanswered", start
    last_team = max(team_times)
    external_after = [a.at for a in humans if a.at > last_team and a.login not in staff]
    if external_after:
        return "awaiting-team", min(external_after)
    return "awaiting-author", last_team


def first_team_response(
    node: dict, history: list[Activity], staff: set[str], start: str
) -> str | None:
    author = (node.get("author") or {}).get("login", "").lower()
    for activity in history:
        if activity.at >= start and activity.login in staff and activity.login != author:
            return activity.at
    return None


def last_human_activity(node: dict, history: list[Activity]) -> str:
    times = [a.at for a in history if not a.is_bot]
    return max([node["createdAt"], *times])


def minute(ts: str | None) -> str | None:
    """Trim an ISO timestamp to minute precision to keep the snapshot compact."""
    return ts[:16] + "Z" if ts else None


def build_item(sdk_id: str, kind: str, node: dict, staff: set[str]) -> dict[str, Any] | None:
    group = author_group(node, staff)
    if group == "bot":
        return None

    history = activities(node)
    start = review_start(node) if kind == "pr" else node["createdAt"]
    is_open = node["state"] == "OPEN"
    item: dict[str, Any] = {
        "sdk": sdk_id,
        "kind": kind,
        "number": node["number"],
        "group": group,
        "created": minute(node["createdAt"]),
        "start": minute(start),
        # A reopened item keeps its old closedAt, so only trust it when closed now.
        "closed": None if is_open else minute(node["closedAt"]),
        "state": "open" if is_open else ("merged" if node.get("mergedAt") else "closed"),
        "firstResponse": minute(first_team_response(node, history, staff, start)),
    }
    if kind == "issue" and not is_open:
        item["notPlanned"] = node.get("stateReason") == "NOT_PLANNED"
    if is_open:
        status, since = waiting_status(node, group, history, staff, start)
        item |= {
            "title": MENTION.sub("@…", node["title"]),
            "labels": [label["name"] for label in node["labels"]["nodes"]],
            "comments": node["firstComments"]["totalCount"],
            "status": status,
            "waitingSince": minute(since),
            "lastActivity": minute(last_human_activity(node, history)),
        }
    return item


def contributor_counts(sdk_id: str, pulls: list[dict], staff: set[str]) -> list[dict[str, Any]]:
    """Distinct external PR authors per year, split into first-time and returning.

    Aggregated here because logins must not reach the published snapshot.
    """
    first_year: dict[str, int] = {}
    authors_by_year: dict[tuple[str, int], set[str]] = defaultdict(set)
    for node in sorted(pulls, key=lambda n: n["createdAt"]):
        group = author_group(node, staff)
        if group not in ("community", "org") or not node.get("author"):
            continue
        login = node["author"]["login"].lower()
        year = int(node["createdAt"][:4])
        first_year.setdefault(login, year)
        authors_by_year[(group, year)].add(login)

    rows = []
    for (group, year), logins in sorted(authors_by_year.items()):
        first_timers = sum(1 for login in logins if first_year[login] == year)
        rows.append(
            {
                "sdk": sdk_id,
                "group": group,
                "year": year,
                "authors": len(logins),
                "firstTime": first_timers,
            }
        )
    return rows


def participation(sdk_id: str, pulls: list[dict], staff: set[str], as_of: str) -> dict[str, Any]:
    """How broad external PR authorship was in the 12 months before `as_of`.

    Reports only counts and shares, so the published snapshot stays login-free.
    """
    since = datetime.fromisoformat(as_of) - timedelta(days=365)
    prs_by_author: Counter[str] = Counter()
    merged_by_author: Counter[str] = Counter()
    seen_authors: set[str] = set()
    first_time_prs = 0
    for node in sorted(pulls, key=lambda n: n["createdAt"]):
        if author_group(node, staff) not in ("community", "org") or not node.get("author"):
            continue
        login = node["author"]["login"].lower()
        is_first = login not in seen_authors
        seen_authors.add(login)
        if datetime.fromisoformat(node["createdAt"]) < since:
            continue
        first_time_prs += is_first
        prs_by_author[login] += 1
        if node.get("mergedAt"):
            merged_by_author[login] += 1

    total = sum(prs_by_author.values())
    top3 = sum(count for _, count in prs_by_author.most_common(3))
    return {
        "sdk": sdk_id,
        "prs": total,
        "authors": len(prs_by_author),
        "top3Prs": top3,
        "firstTimePrs": first_time_prs,
        "authorsWithMerge": len(merged_by_author),
        "repeatMergedAuthors": sum(1 for count in merged_by_author.values() if count > 1),
    }


def build_snapshot(raw_by_sdk: dict[str, dict], staff: set[str]) -> dict[str, Any]:
    items: list[dict] = []
    contributors: list[dict] = []
    participation_rows: list[dict] = []
    sdks: list[dict] = []
    for sdk in SDKS:
        raw = raw_by_sdk.get(sdk["id"])
        if raw is None:
            continue
        bot_items = 0
        for kind, key in (("issue", "issues"), ("pr", "pulls")):
            for node in raw[key]:
                item = build_item(sdk["id"], kind, node, staff)
                if item is None:
                    bot_items += 1
                else:
                    items.append(item)
        contributors += contributor_counts(sdk["id"], raw["pulls"], staff)
        participation_rows.append(participation(sdk["id"], raw["pulls"], staff, raw["fetchedAt"]))
        sdks.append(sdk | {"fetchedAt": raw["fetchedAt"], "botItemsExcluded": bot_items})

    fetched = [s["fetchedAt"] for s in sdks]
    return {
        "schemaVersion": 1,
        "asOf": min(fetched) if fetched else None,
        "builtAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "sdks": sdks,
        "items": items,
        "contributors": contributors,
        "participation": participation_rows,
    }


def read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text())
    except (OSError, json.JSONDecodeError) as error:
        raise SystemExit(f"cannot read {path}: {error}") from error


def assert_publishable(value: Any) -> None:
    """Fail the build if any identity-bearing key reaches the snapshot."""
    if isinstance(value, dict):
        leaked = FORBIDDEN_KEYS & {key.lower() for key in value}
        if leaked:
            raise ValueError(f"snapshot contains identity fields: {sorted(leaked)}")
        for child in value.values():
            assert_publishable(child)
    elif isinstance(value, list):
        for child in value:
            assert_publishable(child)


def load_raw() -> dict[str, dict]:
    by_repo = {sdk["repo"]: sdk["id"] for sdk in SDKS}
    raw_by_sdk = {}
    for path in sorted(RAW_DIR.glob("*.json")):
        raw = read_json(path)
        if raw["repo"] in by_repo:
            raw_by_sdk[by_repo[raw["repo"]]] = raw
    return raw_by_sdk


def load_staff(path: Path = STAFF_PATH) -> set[str]:
    return {login.lower() for login in read_json(path)}


def main() -> None:
    raw_by_sdk = load_raw()
    missing = [s["repo"] for s in SDKS if s["id"] not in raw_by_sdk]
    if missing:
        raise SystemExit(f"no raw data for {', '.join(missing)}; run fetch.py first")
    snapshot = build_snapshot(raw_by_sdk, load_staff())
    assert_publishable(snapshot)
    SNAPSHOT_PATH.parent.mkdir(parents=True, exist_ok=True)
    SNAPSHOT_PATH.write_text(json.dumps(snapshot, separators=(",", ":")))
    print(
        f"wrote {SNAPSHOT_PATH} ({len(snapshot['items'])} items,"
        f" {SNAPSHOT_PATH.stat().st_size // 1024} KiB)"
    )


if __name__ == "__main__":
    main()

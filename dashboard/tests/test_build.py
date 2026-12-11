"""Behaviour of the snapshot builder that dashboard conclusions depend on."""

import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from build import assert_publishable, build_snapshot
from config import SDKS

STAFF = {"teammate"}


def user(login: str) -> dict:
    return {"__typename": "User", "login": login}


def comment(at: str, login: str, typename: str = "User") -> dict:
    return {"createdAt": at, "author": {"__typename": typename, "login": login}}


def pull(number: int, author: dict, association: str = "NONE", **overrides) -> dict:
    node = {
        "number": number,
        "title": f"PR {number} cc @someone",
        "url": "",
        "state": "OPEN",
        "createdAt": "2026-11-01T00:00:00Z",
        "closedAt": None,
        "updatedAt": "",
        "authorAssociation": association,
        "author": author,
        "labels": {"nodes": []},
        "firstComments": {"totalCount": 0, "nodes": []},
        "lastComments": {"nodes": []},
        "closedEvents": {"nodes": []},
        "isDraft": False,
        "mergedAt": None,
        "firstReviews": {"nodes": []},
        "lastReviews": {"nodes": []},
        "readyEvents": {"nodes": []},
    }
    return node | overrides


def build(pulls: list[dict]) -> dict:
    raw = {"repo": "weaviate/csharp-client", "fetchedAt": "2026-12-10T00:00:00+00:00"}
    return build_snapshot({"csharp": raw | {"issues": [], "pulls": pulls}}, STAFF)


def by_number(snapshot: dict) -> dict[int, dict]:
    return {item["number"]: item for item in snapshot["items"]}


def test_groups_authors_and_drops_bots():
    snapshot = build(
        [
            pull(1, user("Teammate"), "MEMBER"),
            pull(2, user("core-engineer"), "MEMBER"),
            pull(3, user("stranger")),
            pull(4, {"__typename": "Bot", "login": "dependabot"}),
        ]
    )
    groups = {n: item["group"] for n, item in by_number(snapshot).items()}
    assert groups == {1: "team", 2: "org", 3: "community"}
    assert snapshot["sdks"][0]["botItemsExcluded"] == 1


def test_waiting_status_ignores_bots_and_tracks_whose_turn_it_is():
    bot_only = pull(
        1,
        user("stranger"),
        firstComments={"totalCount": 1, "nodes": [comment("2026-11-02T00:00:00Z", "ci", "Bot")]},
    )
    team_replied = pull(
        2,
        user("stranger"),
        firstComments={"totalCount": 1, "nodes": [comment("2026-11-03T00:00:00Z", "teammate")]},
    )
    author_followed_up = pull(
        3,
        user("stranger"),
        firstComments={
            "totalCount": 2,
            "nodes": [
                comment("2026-11-03T00:00:00Z", "teammate"),
                comment("2026-11-05T00:00:00Z", "stranger"),
            ],
        },
    )
    draft = pull(4, user("stranger"), isDraft=True)
    items = by_number(build([bot_only, team_replied, author_followed_up, draft]))

    assert (items[1]["status"], items[1]["waitingSince"]) == ("unanswered", "2026-11-01T00:00Z")
    assert items[1]["firstResponse"] is None
    assert items[2]["status"] == "awaiting-author"
    assert items[2]["firstResponse"] == "2026-11-03T00:00Z"
    assert (items[3]["status"], items[3]["waitingSince"]) == ("awaiting-team", "2026-11-05T00:00Z")
    assert items[4]["status"] == "draft"


def test_ready_for_review_restarts_the_waiting_clock():
    node = pull(1, user("stranger"), readyEvents={"nodes": [{"createdAt": "2026-11-20T00:00:00Z"}]})
    item = by_number(build([node]))[1]
    assert item["waitingSince"] == "2026-11-20T00:00Z"


def test_participation_counts_only_an_authors_first_ever_pr_as_first_time():
    returning = [
        pull(1, user("regular"), createdAt="2025-01-01T00:00:00Z"),
        pull(2, user("regular"), createdAt="2026-11-01T00:00:00Z"),
    ]
    newcomer = [
        pull(3, user("newcomer"), createdAt="2026-11-02T00:00:00Z"),
        pull(4, user("newcomer"), createdAt="2026-11-03T00:00:00Z"),
    ]
    row = build([*returning, *newcomer])["participation"][0]
    assert (row["prs"], row["authors"], row["firstTimePrs"]) == (3, 2, 1)


def test_snapshot_contains_no_logins():
    snapshot = build([pull(1, user("stranger")), pull(2, user("teammate"), "MEMBER")])
    text = json.dumps(snapshot)
    assert "stranger" not in text and "teammate" not in text
    assert "@someone" not in text
    with pytest.raises(ValueError):
        assert_publishable({"items": [{"login": "x"}]})


def test_cli_builds_from_checkout_and_preserves_snapshot_if_an_sdk_is_missing(tmp_path):
    checkout = tmp_path / "checkout"
    dashboard = checkout / "dashboard"
    shutil.copytree(Path(__file__).resolve().parents[1] / "pipeline", dashboard / "pipeline")
    (checkout / "data").mkdir()
    (checkout / "data/staff.json").write_text('["teammate"]')
    raw_dir = dashboard / "data/raw"
    raw_dir.mkdir(parents=True)
    for sdk in SDKS:
        raw = {"repo": sdk["repo"], "fetchedAt": "2026-12-10T00:00:00Z", "issues": [], "pulls": []}
        (raw_dir / f"{sdk['id']}.json").write_text(json.dumps(raw))

    command = [sys.executable, "pipeline/build.py"]
    subprocess.run(command, cwd=dashboard, check=True)
    snapshot = dashboard / "data/snapshot.json"
    complete = snapshot.read_bytes()
    assert {sdk["id"] for sdk in json.loads(complete)["sdks"]} == {sdk["id"] for sdk in SDKS}

    (raw_dir / "go.json").unlink()
    failed = subprocess.run(command, cwd=dashboard, capture_output=True, text=True, check=False)
    assert failed.returncode != 0
    assert "weaviate/weaviate-go-client" in failed.stderr
    assert snapshot.read_bytes() == complete

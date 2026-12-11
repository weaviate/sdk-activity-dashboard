"""Shared paths and settings for the data pipeline."""

from pathlib import Path

DASHBOARD_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = DASHBOARD_DIR.parent

RAW_DIR = DASHBOARD_DIR / "data" / "raw"
SNAPSHOT_PATH = DASHBOARD_DIR / "data" / "snapshot.json"
STAFF_PATH = REPO_ROOT / "data" / "staff.json"

SDKS = [
    {"id": "python", "label": "Python", "repo": "weaviate/weaviate-python-client"},
    {"id": "typescript", "label": "TypeScript", "repo": "weaviate/typescript-client"},
    {"id": "go", "label": "Go", "repo": "weaviate/weaviate-go-client"},
    {"id": "java", "label": "Java", "repo": "weaviate/java-client"},
    {"id": "csharp", "label": "C#", "repo": "weaviate/csharp-client"},
]

# Automation accounts that GitHub reports as ordinary users. Accounts whose
# GraphQL type is "Bot" or whose login ends in "[bot]" are detected automatically.
EXTRA_BOT_LOGINS = {
    "dependabot",
    "renovate",
    "github-actions",
    "weaviate-git-bot",
    "weaviate-bot",
    "codecov",
    "sonarcloud",
    "copilot",
}

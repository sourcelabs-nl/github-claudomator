#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
CONFIG_FILE="$PROJECT_ROOT/config.yaml"

# Parse config.yaml (requires yq or fall back to grep)
if command -v yq &>/dev/null; then
  REPO=$(yq '.target.repo' "$CONFIG_FILE")
  PROJECT_NUMBER=$(yq '.target.project_number' "$CONFIG_FILE")
  READY_COLUMN=$(yq '.target.ready_column' "$CONFIG_FILE")
else
  REPO=$(grep 'repo:' "$CONFIG_FILE" | head -1 | awk '{print $2}' | tr -d '"')
  PROJECT_NUMBER=$(grep 'project_number:' "$CONFIG_FILE" | awk '{print $2}')
  READY_COLUMN=$(grep 'ready_column:' "$CONFIG_FILE" | awk '{print $2}' | tr -d '"')
fi

OWNER="${REPO%%/*}"
REPO_NAME="${REPO##*/}"
WORK_DIR="$PROJECT_ROOT/work/$REPO_NAME"

# Clone or update target repo
if [ ! -d "$WORK_DIR" ]; then
  mkdir -p "$PROJECT_ROOT/work"
  gh repo clone "$REPO" "$WORK_DIR" 2>&1 >&2
else
  git -C "$WORK_DIR" fetch --all 2>&1 >&2
  git -C "$WORK_DIR" pull 2>&1 >&2
fi

# Fetch tickets from the Ready column using GraphQL
QUERY='
query($owner: String!, $projectNumber: Int!) {
  organization(login: $owner) {
    projectV2(number: $projectNumber) {
      items(first: 100) {
        nodes {
          fieldValueByName(name: "Status") {
            ... on ProjectV2ItemFieldSingleSelectValue {
              name
            }
          }
          content {
            ... on Issue {
              number
              title
              body
              comments(first: 50) {
                nodes {
                  body
                }
              }
            }
          }
        }
      }
    }
  }
}
'

RESULT=$(gh api graphql \
  -f query="$QUERY" \
  -F owner="$OWNER" \
  -F projectNumber="$PROJECT_NUMBER")

# Filter to Ready column items and format as JSON array
echo "$RESULT" | jq --arg col "$READY_COLUMN" '
  [.data.organization.projectV2.items.nodes[]
   | select(.fieldValueByName.name == $col)
   | select(.content.number != null)
   | {
       number: .content.number,
       title: .content.title,
       body: (.content.body // ""),
       comments: [.content.comments.nodes[].body]
     }
  ]'

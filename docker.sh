#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

usage() {
  echo "Usage: ./docker.sh [setup|build]"
  echo ""
  echo "  setup  — Extract credentials for Docker deployment"
  echo "  build  — Build the Claude isolation image"
}

cmd_setup() {
  exec "$SCRIPT_DIR/docker/docker-setup.sh"
}

cmd_build() {
  docker build -f "$SCRIPT_DIR/docker/Dockerfile.claude" -t automation-claude:latest "$SCRIPT_DIR"
}

# If no argument, show interactive menu
if [ $# -eq 0 ]; then
  echo "Select an action:"
  echo "  1) setup  — Extract credentials for Docker deployment"
  echo "  2) build  — Build the Claude isolation image"
  echo ""
  printf "> "
  read -r choice
  case "$choice" in
    1|setup) cmd_setup ;;
    2|build) cmd_build ;;
    *) echo "Invalid choice: $choice"; exit 1 ;;
  esac
else
  case "$1" in
    setup) cmd_setup ;;
    build) cmd_build ;;
    -h|--help) usage ;;
    *) echo "Unknown command: $1"; usage; exit 1 ;;
  esac
fi

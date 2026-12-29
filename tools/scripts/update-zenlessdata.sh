#!/usr/bin/env bash
# Shared across Linux worktrees. Run with a 10-minute timeout (see AGENTS.md).
set -euo pipefail

url=https://git.mero.moe/dimbreath/ZenlessData.git
dump="$HOME/Code/ZenlessData"
export GIT_TERMINAL_PROMPT=0

# Lock outside the clone so simultaneous first runs also serialize.
mkdir -p "$HOME/Code"
exec 9>"$dump.lock"
flock 9

if [[ ! -e "$dump" ]]; then
  git clone --quiet --depth 1 "$url" "$dump"
fi

cd "$dump"
if [[ ! -d .git || $(git config --get remote.origin.url) != "$url" ]]; then
  echo "Unexpected checkout at $dump. Leaving it untouched." >&2
  exit 1
fi

changes=$(git status --porcelain)
if [[ -n "$changes" ]]; then
  echo "Local changes in $dump. Leaving them untouched." >&2
  exit 1
fi

# Report the installed revision even if the server is unreachable.
echo "$dump"
trap 'git log -1 --format="%H %s"' EXIT

# Keep the shallow boundary so fast-forward checks work even after skipped builds.
git fetch --quiet --no-tags origin
if ! git merge-base --is-ancestor HEAD origin/HEAD; then
  echo "The installed dump cannot fast-forward to upstream HEAD." >&2
  exit 1
fi
git merge --quiet --ff-only origin/HEAD

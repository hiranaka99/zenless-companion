#!/usr/bin/env bash
# Run from the repository root. No network access or GitHub credentials needed.
set -euo pipefail

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GITHUB_OUTPUT="$tmp/output" GITHUB_REPOSITORY=owner/repo GITHUB_REF_TYPE=tag
export GITHUB_SHA=abc123 TAG
TAG=v$(jq -r .version apps/zzz-frontend/package.json)

# Replace the two GitHub API calls with fixtures.
gh() {
  case "$2" in
    "repos/owner/repo/actions/workflows/ci.yml/runs?event=push&branch=master&head_sha=abc123")
      echo "$runs" ;;
    "repos/owner/repo/actions/runs/42/artifacts?per_page=100")
      echo "$artifacts" ;;
    "repos/owner/repo/actions/runs/42")
      echo "{\"run_attempt\":${latest_attempt:-1},\"status\":\"completed\",\"conclusion\":\"success\"}" ;;
    *) return 1 ;;
  esac
}
export -f gh
export runs artifacts
runs='{"workflow_runs":[{"id":42,"run_attempt":1,"event":"push","head_branch":"master",
  "head_repository":{"full_name":"owner/repo"},"head_sha":"abc123",
  "status":"completed","conclusion":"success"}]}'
artifacts=$(jq -n '{artifacts: [("site-", "windows-x64-") |
  {name: (. + env.TAG), id: (if . == "site-" then 10 else 11 end),
   expired: false, digest: ("sha256:" + ("a" * 64))}]}')

script=.github/scripts/release-artifacts.sh
bash "$script"
diff -u <(printf 'site=10\nexecutable=11\nrun=42\n') "$GITHUB_OUTPUT"
reject() {
  if bash "$script" > "$tmp/log" 2>&1; then
    echo "Unexpected success for $1"
    exit 1
  fi
}
latest_attempt=2 reject rerun
GITHUB_REF_TYPE=branch reject branch
TAG=v0.0.0 reject version
for change in '.event="pull_request"' '.head_branch="other"' '.head_sha="def456"' \
  '.head_repository.full_name="fork/repo"' '.status="in_progress"' '.conclusion="failure"'; do
  runs=$(jq ".workflow_runs[0] |= ($change)" <<< "$runs") reject "$change"
done
for change in 'del(.artifacts[1])' '.artifacts[0].expired=true' '.artifacts[1].digest="invalid"' \
  '.artifacts[0].name="site-ci"' '.artifacts += [.artifacts[0]]'; do
  artifacts=$(jq "$change" <<< "$artifacts") reject "$change"
done

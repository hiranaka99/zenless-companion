#!/usr/bin/env bash
# Resolve both immutable artifact IDs together before granting publication rights.
set -euo pipefail

version=$(jq -er .version apps/zzz-frontend/package.json)
if [[ $GITHUB_REF_TYPE != tag || $TAG != "v$version" || ! $TAG =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "::error::Select the release tag for version $version."
  exit 1
fi

actions="repos/$GITHUB_REPOSITORY/actions"
runs_url="$actions/workflows/ci.yml/runs?event=push&branch=master&head_sha=$GITHUB_SHA"
selection=$(gh api "$runs_url" | jq -er '
  .workflow_runs[0] |
  select(.event == "push" and .head_branch == "master" and
         .head_repository.full_name == env.GITHUB_REPOSITORY and
         .head_sha == env.GITHUB_SHA and .status == "completed" and
         .conclusion == "success") | "\(.id) \(.run_attempt)"') || {
  echo "::error::No successful master CI run for $GITHUB_SHA."
  exit 1
}

read -r run attempt <<< "$selection"
gh api "$actions/runs/$run/artifacts?per_page=100" | jq -er '
  def artifact($name):
    [.artifacts[] | select(.name == $name and .expired == false and
        (.digest | test("^sha256:[0-9a-f]{64}$")))] |
    if length == 1 then .[0].id else error("Missing or invalid " + $name + ". Rerun all CI jobs on the tagged commit.") end;
  "site=\(artifact("site-" + env.TAG))",
  "executable=\(artifact("windows-x64-" + env.TAG))"
' >> "$GITHUB_OUTPUT"
# A concurrent rerun could have replaced the artifacts during lookup.
gh api "$actions/runs/$run" | jq -e --arg attempt "$attempt" '
  (.run_attempt | tostring) == $attempt and .status == "completed" and .conclusion == "success"
' > /dev/null
echo "run=$run" >> "$GITHUB_OUTPUT"

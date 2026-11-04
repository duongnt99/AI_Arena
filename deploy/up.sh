#!/usr/bin/env bash
# Wrapper for docker compose with production env file.
# Usage: ./deploy/up.sh ps | logs app -f | restart app
#
# Any `up` that starts the app service is forced to --scale app=4.
# Do not run `docker compose ... up -d --force-recreate app` without that scale:
# Compose has no deploy.replicas, so the service falls back to 1 container.
set -euo pipefail
cd "$(dirname "$0")/.."

args=("$@")
subcommand=""
for arg in "${args[@]}"; do
  if [[ "$arg" != -* ]]; then
    subcommand="$arg"
    break
  fi
done

if [[ "$subcommand" == "up" ]]; then
  services=()
  seen_up=0
  scale_value=""
  expect_scale_value=0
  for arg in "${args[@]}"; do
    if [[ "$expect_scale_value" -eq 1 ]]; then
      scale_value="$arg"
      expect_scale_value=0
      continue
    fi
    if [[ "$arg" == "--scale" ]]; then
      expect_scale_value=1
      continue
    fi
    if [[ "$arg" == --scale=* ]]; then
      scale_value="${arg#--scale=}"
      continue
    fi
    if [[ "$seen_up" -eq 1 && "$arg" != -* ]]; then
      services+=("$arg")
    fi
    if [[ "$arg" == "up" ]]; then
      seen_up=1
    fi
  done

  targets_app=0
  if [[ "${#services[@]}" -eq 0 ]]; then
    targets_app=1
  fi
  for service in "${services[@]}"; do
    if [[ "$service" == "app" ]]; then
      targets_app=1
    fi
  done

  if [[ "$targets_app" -eq 1 ]]; then
    if [[ -n "$scale_value" && "$scale_value" != "app=4" ]]; then
      echo "ERROR: production app scale must stay 4 (got --scale ${scale_value})." >&2
      echo "Use: FORCE_RECREATE=1 bash deploy/scale-app.sh" >&2
      exit 1
    fi
    if [[ -z "$scale_value" ]]; then
      injected=()
      for arg in "${args[@]}"; do
        injected+=("$arg")
        if [[ "$arg" == "up" ]]; then
          injected+=("--scale" "app=4")
        fi
      done
      args=("${injected[@]}")
      echo "Injecting --scale app=4 so app is not scaled down to 1 replica." >&2
    fi
  fi
fi

exec docker compose --env-file .env.production -f deploy/compose.production.yml "${args[@]}"

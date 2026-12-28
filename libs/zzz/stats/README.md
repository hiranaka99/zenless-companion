# zzz-stats

## Checking generated data

Run `nx run zzz-stats:gen-file` to refresh the stats and data indexes.

## Generating template maps

Run `nx generate @zenless-companion/zzz/stats:gen-map <char|wengine> <name>` to generate a single template.

Run `nx generate @zenless-companion/zzz/stats:gen-all-maps` to generate all missing templates.

Nx finds these generators through the `@zenless-companion/zzz/stats` path in `tsconfig.base.json`. No code imports it, but it has to stay.

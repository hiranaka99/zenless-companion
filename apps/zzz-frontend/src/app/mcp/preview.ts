import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import type { Comparison, Loadouts } from './loadouts'
import type { SquadOptions } from './squads'

export type BuildPreview = {
  report: Comparison
  created: number
  expires: number
  slot: number
  stale: boolean
}

// Keep reports in the paired tab. Never put gear, a database ID or a pairing
// credential in the link. Only the matching live browser session can serve it.
const previews = new Map<
  string,
  {
    session: string
    client: string
    db: ZzzDatabase
    inputs: string
    preview: BuildPreview
  }
>()
const duration = 15 * 60 * 1000
// A checked comparison is private to the calling client until it explicitly
// publishes a link. Never accept its ID on the preview socket.
const checks = new Map<
  string,
  {
    db: ZzzDatabase
    client: string
    session: string
    inputs: string
    report: Comparison
    expires: number
    primary: string
  }
>()

export function primaryKey(options: SquadOptions, loadouts: Loadouts) {
  return JSON.stringify([
    options.enemyState,
    options.squads.map(({ alternatives: _, ...row }) => row),
    loadouts,
  ])
}

export function rememberCheck(
  db: ZzzDatabase,
  session: string,
  client: string,
  inputs: string,
  report: Comparison,
  primary: string
) {
  if (!db.isActive() || previewInputs(db) !== inputs)
    throw new Error('Equipment or setups changed. Recalculate this plan.')
  const id = crypto.randomUUID()
  if (checks.size >= 12) checks.delete(checks.keys().next().value!)
  checks.set(id, {
    db,
    session,
    client,
    inputs,
    report,
    primary,
    expires: Date.now() + duration,
  })
  setTimeout(() => checks.delete(id), duration)
  return id
}

export function checkedReport(
  db: ZzzDatabase,
  session: string,
  client: string,
  key: { id: string } | { primary: string }
) {
  const valid = (
    item: NonNullable<ReturnType<typeof checks.get>> | undefined
  ) =>
    item &&
    item.db === db &&
    item.session === session &&
    item.client === client &&
    item.expires > Date.now()
  if ('id' in key) {
    const item = checks.get(key.id)
    if (!item || !valid(item) || item.inputs !== previewInputs(db))
      throw new Error(
        'Comparison expired or inputs changed. Run compare_squads again.'
      )
    return item.report
  }
  // Older clients often repeat only the primary rows for preview_build.
  // Restore alternatives only for exactly the same setup and allocation.
  const inputs = previewInputs(db)
  return [...checks.values()]
    .reverse()
    .find(
      (item) =>
        valid(item) &&
        item.primary === key.primary &&
        item.inputs === inputs &&
        item.report.plan?.squads.some((s) => s.alternatives.length)
    )?.report
}

export function previewInputs(db: ZzzDatabase) {
  return JSON.stringify([
    db.chars.values,
    db.discs.values,
    db.wengines.values,
    db.teams.entries,
    db.namedSquads.entries,
    db.charMeta.entries,
  ])
}
export function publishPreview(
  db: ZzzDatabase,
  session: string,
  inputs: string,
  report: Comparison,
  client = session
) {
  if (!db.isActive() || previewInputs(db) !== inputs)
    throw new Error('Equipment or setups changed. Recalculate this plan.')

  const created = Date.now()
  const expires = created + duration
  const preview = {
    report: {
      ...report,
      impacts: report.impacts.map((impact) => ({
        ...impact,
        changes: impact.changes.map((change) => ({
          ...change,
          spareAlternatives: undefined,
        })),
      })),
    },
    created,
    expires,
    slot: db.dbIndex,
    stale: false,
  }
  const contents = JSON.stringify(preview.report)
  const same = [...previews].find(
    ([, item]) =>
      item.db === db &&
      item.client === client &&
      item.session === session &&
      item.inputs === inputs &&
      item.preview.expires > created &&
      JSON.stringify(item.preview.report) === contents
  )
  const token = same?.[0] ?? crypto.randomUUID()
  if (!same) {
    if (previews.size >= 12) previews.delete(previews.keys().next().value!)
    previews.set(token, { session, client, db, inputs, preview })
    setTimeout(() => previews.delete(token), duration)
  }
  return {
    url: new URL(`#/mcp-preview/${token}`, location.href).href,
    expires: same?.[1].preview.expires ?? expires,
    reused: !!same,
    alternatives: report.plan?.squads.reduce(
      (n, s) => n + s.alternatives.length,
      0
    ),
    independent: report.plan?.independent,
    mechanicsVersion: report.plan?.mechanicsVersion,
    memberResults: report.plan?.memberResults,
    highlights: report.plan?.highlights,
    squads: report.plan?.squads.map(({ target, trials }) => ({
      target,
      gains: trials.map(({ state, percent }) => ({ state, percent })),
    })),
    impacts: report.impacts.map(({ agent, percent }) => ({ agent, percent })),
    guidance:
      'Link this URL once. Squad previews include equipment, teammate targets and all listed alternatives. Private read-only link on this computer. Anyone with the link locally can see this comparison while the paired session is open. Use the returned expiry. Reusing the link does not extend its 15 minutes. Disconnecting ends access.',
  }
}

export function readPreview(db: ZzzDatabase, session: string, token: string) {
  const item = previews.get(token)
  if (
    !item ||
    item.db !== db ||
    item.session !== session ||
    item.preview.expires <= Date.now() ||
    !db.isActive()
  )
    throw new Error('This comparison expired or the database changed.')
  return { ...item.preview, stale: previewInputs(db) !== item.inputs }
}
export function clearPreviews() {
  checks.clear()
  previews.clear()
}

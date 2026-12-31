// Play a recorded fight from its button presses, with learned actions. Shared
// by the scripts that test them. See docs/rotations.md.
import { ms, placesOf, readCasts, readSwitches } from './combat-log.mjs'
import { actionKind } from './src/combat/agentActions'
import { damageRef } from './src/combat/damageRef'
import { enemyEvents } from './src/combat/enemy'
import { kitFollowUps } from './src/combat/kitRules'
import { countUses, happens } from './src/combat/rotation'
import { timeEffects } from './src/combat/timeEffects'

/**
 * What follows from the button presses of a fight.
 * @param keyOf The Agent behind each name in the log
 * @param learned The actions of each Agent. Without them, the recorded hits
 * follow from the presses.
 * @param played The actions that players start, by Agent. Older logs don't list
 * switches, so there these tell who is active. Defaults to the learned ones
 * @param rowOf The row that the build of a member has for one. For recorded hits
 * @param end When the replay ends
 * @param habits What other fights tell, from `readHabits`
 */
export function readPresses({
  file,
  log,
  table,
  keyOf,
  learned,
  played = learned,
  rowOf,
  end,
  habits,
}) {
  const members = Object.values(keyOf)
  const { casts, others, stuns } = readCasts(file, habits)
  const listed = readSwitches(table)
    .filter((s) => keyOf[s.member])
    .map((s) => ({ atMs: ms(s.time_s), to: keyOf[s.member] }))
  const swaps = listed.length
    ? listed
    : casts
        .filter((c) => played?.[c.key]?.actions[c.action])
        .map((c) => ({ atMs: ms(c.at), to: c.key }))
        .sort((a, b) => a.atMs - b.atMs)
  const active =
    swaps.findLast((s) => s.atMs <= 0)?.to ??
    (listed.length ? members[0] : (swaps[0]?.to ?? members[0]))
  const items = []
  let on = active
  for (const { atMs, to } of swaps.filter((s) => s.atMs > 0)) {
    if (to !== on) items.push({ event: { type: 'swap', atMs, to } })
    on = to
  }
  const activeAt = (atMs) =>
    items.findLast((i) => i.event.type === 'swap' && i.event.atMs <= atMs)
      ?.event.to ?? active
  const swapItems = items.length
  const unknown = new Set()
  const hitOf = (
    owner,
    { formula, share, dazeShare = share, buildupShare = share, heavy },
    atMs
  ) => ({
    type: 'hit',
    atMs,
    owner,
    share,
    dazeShare,
    buildupShare,
    heavy,
    formula: damageRef(owner, formula),
  })
  const recorded = (key, hits, from, origin) =>
    hits.flatMap((h) => {
      const formula = rowOf(key, h.row)
      if (!formula) return []
      // One recorded hit can be worth several of its row.
      const parts = Math.max(1, Math.ceil(h.share))
      const hit = {
        ...h,
        formula,
        share: h.share / parts,
        dazeShare: (h.dazeShare ?? h.share) / parts,
        buildupShare: (h.buildupShare ?? h.share) / parts,
      }
      return Array.from({ length: parts }, () => ({
        origin,
        event: {
          ...hitOf(key, hit, ms(from + h.at)),
          // Off the field, members only attack by themselves.
          ...((origin === undefined || activeAt(ms(from)) !== key) && {
            automatic: true,
          }),
        },
      }))
    })
  const usesOf = countUses()
  const places = placesOf(casts)
  for (const [origin, cast] of casts.entries()) {
    const { key, action: name, at, lasts, next, byPlayer } = cast
    const action = learned?.[key]?.actions[name]
    if (learned && !action) {
      // The background covers what members mostly do by themselves.
      if (byPlayer && cast.hits.length) unknown.add(`${key}.${name}`)
      continue
    }
    const atMs = ms(at)
    if (activeAt(atMs) === key)
      items.push({
        origin,
        event: {
          type: 'action',
          atMs,
          actor: key,
          key: name,
          kind: actionKind(name),
          costs: {
            energy: (cast.spent.Energy ?? []).reduce((a, b) => a + b, 0),
          },
        },
      })
    if (!learned) {
      items.push(...recorded(key, cast.hits, at, origin))
      continue
    }
    const use = usesOf(`${key} ${cast.action}`, places.get(cast))
    const length = lasts === undefined ? undefined : ms(lasts)
    for (const hit of action.hits) {
      const after = hit.atMs.ms ?? hit.atMs
      if (hit.whileActing && after > (length ?? end)) continue
      if (hit.untilNext && next !== undefined) {
        if (after > ms(next)) continue
      } else if (!happens(hit.chance, ...use)) continue
      items.push({ origin, event: hitOf(key, hit, atMs + after) })
    }
  }
  if (!learned)
    for (const key of members)
      items.push(...recorded(key, others[key] ?? [], 0))
  /** The steady hits of units, which depend on the Stuns */
  const streams = (windows) => {
    const items = []
    const last = ms(log.durationSeconds)
    for (const key of members)
      for (const stream of learned?.[key]?.background ?? [])
        for (let atMs = stream.everyMs; atMs < last; atMs += stream.everyMs)
          if (
            stream.stunned ===
            windows.some((w) => ms(w.from) <= atMs && atMs < ms(w.to))
          )
            items.push({
              event: { ...hitOf(key, stream, atMs), automatic: true },
            })
    return items
  }
  return {
    active,
    items,
    streams,
    /** Recorded ones, in seconds. The fight can end during the last one */
    stuns: stuns.map(({ from, to }) => ({
      from,
      // An attack that ends the Stun still hits a Stunned enemy.
      to: to > from ? to + 0.005 : end / 1000,
    })),
    /** Presses of actions that nothing was learned about */
    unknown: [...unknown],
    isEmpty: items.length === swapItems,
  }
}

/**
 * Plays the presses with a rule for every effect that has one.
 * @param bangboo Whose hits start effects too
 * @param others Effects at known times
 * @returns a function of the Stuns and of whatever else happened to the enemy
 */
export function pressPlayer({ replayer, presses, end, bangboo, others = [] }) {
  const { active, items, streams } = presses
  const rules = replayer.conditions().filter((c) => c.rule)
  return (windows, caused) => {
    const inTime = [...items, ...streams(windows), ...caused]
      .filter(({ event }) => event.atMs >= 0 && event.atMs < end)
      .sort((a, b) => a.event.atMs - b.event.atMs)
    const { trial, origins } = timeEffects(
      { active, durationMs: end, events: inTime.map((i) => i.event) },
      inTime.map((i) => i.origin),
      rules,
      kitFollowUps,
      bangboo
    )
    const result = replayer.replay(
      {
        ...trial,
        // The replay would need all sources of Energy to pay with it.
        events: [
          ...others,
          ...trial.events.map(({ costs: _, ...event }) => event),
        ].sort((a, b) => a.atMs - b.atMs),
      },
      rules
    )
    if (result.failure) throw new Error(JSON.stringify(result.failure))
    return {
      timed: { trial, origins },
      result,
      anomalies: replayer.anomalies(),
    }
  }
}

/**
 * Play until the Stuns, Anomalies and Disorders are those that the hits cause.
 * @param stuns Known ones in seconds, instead of those of the hits
 */
export function playAgainst(play, enemy, stuns) {
  const known = (stuns ?? []).map(({ from, to }) => ({
    type: 'stun',
    atMs: ms(from),
    durationMs: ms(to) - ms(from),
  }))
  let caused = known
  for (let pass = 1; ; pass++) {
    const windows = caused.flatMap(({ type, atMs, durationMs }) =>
      type === 'stun'
        ? [{ from: atMs / 1000, to: (atMs + durationMs) / 1000 }]
        : []
    )
    const { result, anomalies } = play(
      windows,
      caused.map((event) => ({ event }))
    )
    const next = [
      ...known,
      ...enemyEvents(
        result.ledger,
        stuns ? { ...enemy, daze: Number.POSITIVE_INFINITY } : enemy,
        undefined,
        anomalies
      ),
    ]
    const settled = JSON.stringify(next) === JSON.stringify(caused)
    if (settled || pass === 20) return { result, caused, settled, pass }
    caused = next
  }
}

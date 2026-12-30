import '../data/testCalculator'
import { loadFormulaSheets, replaySquadCombat } from '..'
import anomaly from './recorded/anomaly.json'
import armorer from './recorded/armorer.json'
import attack from './recorded/attack.json'
import rupture from './recorded/rupture.json'
import { type RecordingExcerpt, recordedSquad } from './testRecording'

// A few seconds of real fights, with the buff windows, Stun and crits that the
// game reported. validate-recording.mjs wrote them from the whole recordings.
// They were picked to avoid the differences that libs/zzz/docs/rotations.md
// lists, so they guard against regressions and don't measure accuracy.
const excerpts = { attack, anomaly, armorer, rupture } as unknown as Record<
  string,
  RecordingExcerpt
>

it.each(Object.entries(excerpts))(
  'matches what every hit dealt in the %s recording',
  async (_, { squad, durationMs, events, hits }) => {
    const { members } = squad
    await loadFormulaSheets(
      members.map((m) => m.key),
      members.map((m) => m.wengine.key),
      [],
      members.flatMap((m) => Object.keys(m.sets) as (keyof typeof m.sets)[])
    )
    expect(hits).toHaveLength(events.filter((e) => e.type === 'hit').length)
    for (const crit of new Set(hits.map((h) => h.crit))) {
      const result = replaySquadCombat(recordedSquad(squad, crit), {
        active: members[0].key,
        durationMs,
        events,
      })
      expect(result.failure).toBeUndefined()
      for (const { index, damage, crit: rolled } of hits)
        if (rolled === crit) {
          const error = result.ledger[index].hit!.damage / damage - 1
          expect(Math.abs(error), `event ${index}`).toBeLessThan(0.01)
        }
    }
  },
  30000
)

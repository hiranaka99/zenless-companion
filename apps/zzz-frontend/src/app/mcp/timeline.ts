import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { effectiveConditionals } from '@zenless-companion/zzz/formula'
import type { AgentSetup } from '@zenless-companion/zzz/formula-ui'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import {
  replayVeils,
  type VeilTimeline,
  veilSources,
} from '@zenless-companion/zzz/synergy'
import type { SquadRequest } from './squadSetup'

/** Compile a trial history to existing calculator controls, including zeroes
 * to clear saved switches. Search can equip a new set, so keep its inputs
 * available even when it is absent from the current build. Formulas still
 * require the actual equipment, set count and specialty. */
export function timelineControls(
  setup: AgentSetup,
  timeline: VeilTimeline,
  searchWearer?: CharacterKey
) {
  const roster = [setup.agent, ...setup.teammates]
  const progression = Object.fromEntries(
    roster.map((m) => [m.character.key, m.character])
  )
  const state = replayVeils(timeline, setup.squad.members, progression)
  const controls: NonNullable<SquadRequest['conditions']> = []
  const verdict = state.active.some((v) => v.zone === 'verdict')
  for (const { character, wengine, discs } of roster) {
    const agent = character.key
    const specialty = getCharacterMeta(agent).specialty
    const flags = state.effects.find((x) => x.actor === agent)!
    function set(
      name: string,
      value: boolean | number,
      equipment?: (typeof controls)[number]['equipment']
    ) {
      controls.push({
        agent,
        name,
        value: +value,
        ...(equipment ? { equipment } : {}),
      })
    }
    const supplying = state.active.some((z) => z.actor === agent)
    if (veilSources[agent] && agent !== 'YeShunguang')
      set(agent === 'Zhao' ? 'etherVeilWellspring' : 'etherVeil', supplying)
    if (agent === 'Zhao') {
      set('wellspringAtkLingers', state.zhaoAtk && !supplying)
      set('inEtherVeil', verdict)
    }
    if (agent === 'YeShunguang') {
      set('verdictEntry', state.entry?.stunMultiplier ?? 0)
      set('outsideVerdict', !state.entry)
    }
    if (agent === 'Yidhari') set('erudition', state.erudition)
    if (agent === 'Sunna' && state.sunna) {
      const sunna = state.sunna
      set('daydreamersCounterpoint', state.counterpoint)
      set('angelicChordination', sunna.chordRemaining > 0)
      if (sunna.defReductionStacks === undefined)
        throw new Error(
          'M1 stack expiry after a refresh at the cap is uncertain. Use an observed catsGazeStacks value without a timeline.'
        )
      set('catsGazeStacks', sunna.defReductionStacks)
      set('focusedCreation', sunna.focusRemaining > 0)
      set('afterUltimate', sunna.ultimateRemaining > 0)
    }
    if (agent === 'Lucia' || agent === 'Sunna')
      set(
        'otherEtherVeil',
        verdict && effectiveConditionals(agent, character).has('otherEtherVeil')
      )
    // An event is evidence only for the actor. A teammate's trigger never
    // turns on a personal effect for an unrelated wearer.
    const compatible =
      !!wengine && getWengineStat(wengine.key).type === specialty
    if (wengine?.key === 'HalfSugarBunny')
      set(
        'activateExtendEtherVeil',
        compatible ? flags.halfSugarBunny : 0,
        wengine.key
      )
    if (wengine?.key === 'CloudcleaveRadiance')
      set(
        'activatesEtherVeil',
        compatible ? flags.cloudcleaveRadiance : 0,
        wengine.key
      )
    if (wengine?.key === 'DreamlitHearth')
      set('etherVeilActive', compatible ? flags.dreamlitHearth : 0, wengine.key)
    if (wengine?.key === 'Thoughtbop')
      set('physExSpecialUsed', compatible ? flags.thoughtbop : 0, wengine.key)
    const whiteWater =
      searchWearer === agent ||
      discs.filter((d) => d.setKey === 'WhiteWaterBallad').length >= 4
    set(
      'activateExtendVeil',
      whiteWater && specialty === 'attack' && flags.whiteWaterActivation,
      'WhiteWaterBallad'
    )
    set(
      'inEtherVeil',
      whiteWater && state.whiteWaterPresence,
      'WhiteWaterBallad'
    )
  }
  return {
    controls,
    report: {
      ...timeline,
      active: state.active,
      sunna: state.sunna,
      entry: state.entry,
      resources: state.resources,
      counterpoint: state.counterpoint,
      counterpointEligible: state.counterpointEligible,
      zhaoAtk: state.zhaoAtk,
      whiteWaterPresence: state.whiteWaterPresence,
    },
  }
}

import { correctConditionalValue } from '@zenless-companion/game-opt/engine/conditional-value'
import {
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import { changeConditionals } from '@zenless-companion/zzz/db'
import {
  effectiveConditionals,
  getConditional,
} from '@zenless-companion/zzz/formula'
import type { conditionalCatalog } from '@zenless-companion/zzz/formula/meta/conditionalCatalog'
import type { AgentSetup } from '@zenless-companion/zzz/formula-ui'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { abilityGate } from '@zenless-companion/zzz/synergy'
import type { SquadRequest } from './squadSetup'

type Catalog = typeof conditionalCatalog
type WindowSettings = {
  [K in CharacterKey]: K extends keyof Catalog
    ? Partial<Record<keyof Catalog[K], number | { additional: number }>>
    : null
}

// Hypothetical active windows, not uptime estimates. The keys and trial inputs
// refer to formula/src/meta/conditionalCatalog.ts and formula/src/data/char/sheets/<key>.ts.
// Keep the choices explicit so a new Agent or a renamed switch requires review.
// Do not fill in damage totals, contributor IDs, elapsed time or rotation counts.
export const activeWindows = {
  Alice: { assault_triggered: 1 },
  Anby: { core_after3rdBasic: 1 },
  Anton: { burst_mode: 1 },
  Aria: { etherVeil: 1 },
  AstraYao: { idyllic_cadenza: 1, graceful_andante: 1 },
  Banyue: { exSpecialFollowUpUsed: 1 },
  Ben: { shieldOn: 1 },
  Billy: { crouchingShot: 1 },
  Burnice: { exSpecial_active: 1 },
  Caesar: { radiant_aegis: 1 },
  Cissia: { venom: 1 },
  Claret: { crimsonInscription: 1, remnantEdge: { additional: 1 } },
  Corin: { chain_ult_hit: 1 },
  Dialyn: {
    malicious_complaint: 1,
    overwhelmingly_positive: { additional: 1 },
  },
  Ellen: { ice_attacks: { additional: 1 } },
  Evelyn: { binding_seal: 1 },
  Grace: { fullZap: 1 },
  Harumasa: { gleaming_edge: 1 },
  Hugo: { dark_abyss_reverb: 1 },
  Jane: { passion: 1, gnawed: 1 },
  JuFufu: { tigers_roar: 1 },
  Kafka: { no_electric_anomaly: 1 },
  Koleda: { exSpecial_debuff: 1 },
  Lighter: { morale_burst_hit: 1, elation: 1 },
  Lucia: { darkbreaker: 1, dreamersNurseryRhyme: 1, etherVeil: 1 },
  Lucy: { cheerOn: 1 },
  Lycaon: { exSpecial_assistFollowUp_hit: 1 },
  Manato: { moltenEdge: 1 },
  Miyabi: { disorder_triggered: 1, icefire: 1 },
  NangongYu: { coreBuff: 1, etherVeil: 1 },
  Nekomata: { dodgeCounter_quickAssist_hit: 1 },
  Nicole: { bulletsOrFieldHit: 1 },
  Norma: { techDivide: { additional: 10 }, enNahBarrage: { additional: 1 } },
  OrphieMagus: { zeroedIn: 1 },
  PanYinhu: { meridian_flow: 1 },
  Phoenix: { sear: 1 },
  Piper: { power: 20 },
  Promeia: { presumptionOfGuilt: 1 },
  Pulchra: { hunters_gait: 1, binding_trap: 1 },
  Pyrois: { sunflare: 1 },
  Qingyi: { subjugation: 20 },
  // Both lists use choice 1 for active. Invitation to Bloom is automatic.
  // Remielle.ts:58-64,316-342. Never supply an extra ATK bonus here.
  Remielle: { phaseFlow: 1, prismatic: 1, refringed: 1 },
  Rina: { minions_onField: 1 },
  Robin: { guardianAria: 1, accentBeat: 1, rousingAria: 1 },
  Roxy: { enemyHit: 1 },
  Seed: { onslaught: 1 },
  Seth: { shield_active: 1, chain_finish_hit: 1 },
  Severian: { inCombat: 1 },
  Sigrid: { skyKnight: 1 },
  Soldier0Anby: { markedWithSilverStar: 1 },
  Soldier11: { fireSuppression_triggered: 1 },
  Soukaku: { flyTheFlag: 1, vortexConsumed: 1 },
  StarlightBilly: { driveSuppression: 1 },
  Sunbringer: { eternalDay: 1, allWishesUnited: { additional: 1 } },
  // Sunna.ts:67-80 gates the effect separately for each enemy state.
  Sunna: {
    angelicChordination: 1,
    etherVeil: 1,
    daydreamersCounterpoint: { additional: 1 },
  },
  Trigger: { aftershock_hit: 1 },
  Velina: {}, // Choose one Cyclone modifier from the primary target below.
  Vivian: { abloom: 1 },
  Yanagi: { jougen: 1, exSpecial_used: 1, basic_hit: 1 },
  YeShunguang: null,
  Yidhari: { etherVeil: 1 },
  Yixuan: { meditation: 1 },
  Yuzuha: { tanuki_wish: 1 },
  Zhao: { etherVeilWellspring: 1 },
  ZhuYuan: { ex_chain_ult_used: { additional: 1 } },
} satisfies WindowSettings

export function applyCombatPreset(
  setup: AgentSetup,
  { preset = 'active', conditions = [] }: SquadRequest,
  anchor: CharacterKey
) {
  const { squad } = setup
  const overrides = new Set<string>()
  for (const { agent, name } of conditions) {
    if (!squad.members.includes(agent))
      throw new Error('A condition must belong to a member of this squad.')
    const id = `${agent}/${name}`
    if (overrides.has(id))
      throw new Error('Specify each condition only once per squad.')
    overrides.add(id)
  }
  const skipped: string[] = []
  const applied: typeof conditions = []
  for (const { character } of [setup.agent, ...setup.teammates]) {
    const agent = character.key
    const manual = conditions.filter((c) => c.agent === agent)
    if (preset !== 'active' && !manual.length) continue
    const available = effectiveConditionals(agent, character)
    function valid(name: string, value: number) {
      const rule = getConditional(agent, name)
      return (
        rule &&
        available.has(name) &&
        correctConditionalValue(rule, value) === value
      )
    }
    for (const { name, value } of manual)
      if (!valid(name, value))
        throw new Error(
          `Invalid or locked condition for ${agent}. Check get_agent_skills for allowed values.`
        )
    if (preset !== 'active') continue
    const window: Record<string, number | { additional: number }> = {
      ...activeWindows[agent],
    }
    if (
      agent === 'Velina' &&
      !manual.some((c) => c.name.startsWith('cyclone_'))
    ) {
      const name = `cyclone_${getCharacterMeta(anchor).attribute}`
      if (getConditional(agent, name)) window[name] = 1
      else skipped.push('Velina/Cyclone (choose an attribute)')
    }
    for (const [name, setting] of Object.entries(window)) {
      const id = `${agent}/${name}`
      if (overrides.has(id)) continue
      const value = typeof setting === 'number' ? setting : setting.additional
      if (
        typeof setting !== 'number' &&
        abilityGate(agent, squad.members).eligible !== true
      ) {
        skipped.push(`${id} (ability inactive or unknown)`)
      } else if (!valid(name, value)) {
        skipped.push(`${id} (locked or unavailable)`)
      } else applied.push({ agent, name, value })
    }
  }
  // Start active and off from exactly the same non-Agent settings. Saved
  // toggles can encode a different stance, lineup or contributor.
  const base =
    preset === 'saved'
      ? squad.settings.conditionals
      : squad.settings.conditionals.filter((c) => !isCharacterKey(c.sheet))
  const conditionals = changeConditionals(
    setup.agent.character.key,
    base,
    [...applied, ...conditions].map(({ agent, name, value }) => ({
      sheet: agent,
      src: agent,
      dst: null,
      condKey: name,
      condValue: value,
    }))
  )
  return {
    ...setup,
    combat: { preset, applied, skipped, overrides: conditions },
    squad: { ...squad, settings: { ...squad.settings, conditionals } },
  }
}

import {
  allSkillKeys,
  type CharacterKey,
  isCharacterKey,
  type SkillKey,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  abilityBaseName,
  effectiveConditionals,
  type FormulaRef,
  getConditional,
  loadFormulaSheets,
  own,
  parseAbilityHitFromName,
} from '@zenless-companion/zzz/formula'
import { conditionalCatalog } from '@zenless-companion/zzz/formula/meta/conditionalCatalog'
import {
  agentValue,
  calculateSetup,
  loadCalculatorSheets,
  readAgentSetup,
} from '@zenless-companion/zzz/formula-ui'
import { agentChanges } from '@zenless-companion/zzz/formula-ui/upgrades'
import { i18n } from '@zenless-companion/zzz/i18n'
import sunnaStats from '@zenless-companion/zzz/stats/char/Sunna'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { abilityGate } from '@zenless-companion/zzz/synergy'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import sunnaText from '../../../../../libs/zzz/localization/assets/locales/en/char_Sunna.json'
import supportTargets from '../../../../../libs/zzz/localization/assets/locales/en/supportTargets.json'

declare const __COMPANION_GAME_VERSION__: string | null
export const gameVersion = __COMPANION_GAME_VERSION__

// Use the very same generated game text as the in-app tooltips. Some
// descriptions are single strings, others are numbered paragraphs.
export type Description = string | Record<string, string>
type Text = { name: string; desc: Description }
type SkillText = Record<
  SkillKey,
  Record<string, Text & { params: string[] }>
> & {
  fullName: string
  core: { name: string; desc: Description[] }
  ability: Text
  mindscapes: Record<string, Text>
}

export function plain(desc: Description) {
  return (typeof desc === 'string' ? desc : Object.values(desc).join('\n'))
    .replace(/<Icon(\w+)\s*\/>/g, '[$1]')
    .replace(/<\/?(?:ct|tooltip)\b[^>]*>/g, '')
}

// A build objective describes capacity under stated assumptions. Squad
// comparisons must still measure the intended recipient with live switches.
export function supportObjectiveInfo(ref: FormulaRef) {
  if (!Object.hasOwn(supportTargets, ref.sheet)) return undefined
  const label = supportTargets[ref.sheet as keyof typeof supportTargets]
  switch (ref.name) {
    case 'supportGrant':
      return { kind: 'onActivation', label }
    case 'supportProgress':
      return { kind: 'progressToCap', label }
    case 'core_shield':
      return { kind: 'shield', label }
    default:
      return undefined
  }
}

const sunnaNotes = {
  catsGazeStacks: sunnaText.catsGazeStacks.replace(
    '{{duration}}',
    String(sunnaStats.m1.duration)
  ),
  catsGaze: sunnaText.gazeAssumptions,
  timing:
    'Use bubblegumBarrage, photography followed by activate, or sunnaUltimate to time combat windows. Only explicit gazeHeavyHit events advance marks. Confirm each damaging detonation with gazeDamage.',
}

export function gazeAssumptions(hits: readonly { ref: FormulaRef }[]) {
  return hits.some((h) => h.ref.name === 'catsGaze')
    ? sunnaText.gazeAssumptions
    : undefined
}

// Squad reports have already loaded the Agent namespaces for ability checks.
export function hitName(ref: FormulaRef) {
  if (ref.name === 'catsGaze') return 'Cat’s Gaze · estimate'
  const objective = supportObjectiveInfo(ref)
  if (objective) return objective.label
  if (!isCharacterKey(ref.sheet)) return statKeyTextMap[ref.name] ?? ref.name
  const bundle = i18n.getResourceBundle('en', `char_${ref.sheet}_gen`) as
    | SkillText
    | undefined
  const { abilityKey, hitIndex } = parseAbilityHitFromName(
    abilityBaseName(ref.name)
  )
  for (const key of allSkillKeys) {
    const row = bundle?.[key]?.[abilityKey]
    if (row?.name) {
      const part =
        hitIndex === undefined
          ? undefined
          : row.params?.[Number(hitIndex)]?.trim()
      return [row.name, part].filter(Boolean).join(' · ')
    }
  }
  return ref.name
}

export function skillTextLink(agent: CharacterKey) {
  return new URL(`./assets/locales/en/char_${agent}_gen.json`, location.href)
    .href
}

export const citationGuidance =
  'Cite gameVersion and link each relevant skillText directly for effects or triggers. Attribute measured percentages to the Companion calculator with the tested target and conditions. Optimize opens the saved build.'

export function optimizeLink(agent: CharacterKey) {
  return new URL(`#${optimizeAddress(agent)}`, location.href).href
}

function currentLevels(character: Record<SkillKey | 'core', number>) {
  return Object.fromEntries(
    [...allSkillKeys, 'core' as const].map((key) => [key, character[key]])
  )
}

function equipmentConditions({
  wengine,
  discs,
}: NonNullable<ReturnType<typeof readAgentSetup>>['agent']) {
  const sheets = new Set(discs.map((d) => d.setKey))
  const keys = [...sheets, ...(wengine ? [wengine.key] : [])]
  return keys.flatMap((equipment) => {
    if (!(equipment in conditionalCatalog)) return []
    const names = Object.keys(
      conditionalCatalog[equipment as keyof typeof conditionalCatalog]
    )
    return names.map((name) => getConditional(equipment, name)).filter(Boolean)
  })
}

// Shortlisting only needs the condition names/ranges and unlocks. Avoid
// loading localized move descriptions and evaluating every equipped setup.
export async function skillBriefs(
  db: ZzzDatabase,
  keys: CharacterKey[],
  skill?: SkillKey | 'core'
) {
  const agents = [...new Set(keys)]
  await loadFormulaSheets(agents, [], [])
  return {
    gameVersion,
    detail: 'summary',
    agents: agents.map((agent) => {
      const setup = readAgentSetup(db, agent)
      const { attribute, specialty } = getCharacterMeta(agent)
      const info = {
        agent,
        attribute,
        specialty,
        skillText: skillTextLink(agent),
        modeling: agent === 'Sunna' ? sunnaNotes : undefined,
      }
      if (!setup) return { ...info, owned: false }
      const { character } = setup.agent
      const conditions: Record<string, unknown> = {}
      for (const name of effectiveConditionals(agent, character)) {
        const rule = getConditional(agent, name)
        if (!rule) continue
        conditions[name] =
          rule.type === 'bool'
            ? 'bool'
            : rule.type === 'list'
              ? rule.list
              : { min: rule.min, max: rule.max, integer: rule.int_only }
      }
      return {
        ...info,
        owned: true,
        potential: character.potential,
        mindscape: character.mindscape,
        equipmentConditions: equipmentConditions(setup.agent),
        current: skill
          ? { [skill]: character[skill] }
          : currentLevels(character),
        canUpgrade: agentChanges(setup.agent)
          .skills.map((item) => item.skill)
          .filter((key) => !skill || key === skill),
        conditions,
        optimize: optimizeLink(agent),
      }
    }),
    guidance:
      'Controls are available, uptime unknown. For equipmentConditions use the sheet as equipment. Gear effects require that item or set. Use 0/1 for off/on or 1-based list indices. Use detail full for descriptions or thresholds. Cite skillText for effects.',
  }
}

export async function describeSkills(
  db: ZzzDatabase,
  agent: CharacterKey,
  skill: SkillKey | 'core',
  coreLevel?: number
) {
  const ns = `char_${agent}_gen`
  await i18n.loadNamespaces(ns)
  const text = i18n.getResourceBundle('en', ns) as SkillText | undefined
  if (!text?.core)
    throw new Error('Companion could not load the game text for this Agent.')
  const setup = readAgentSetup(db, agent)
  const character = setup?.agent.character
  await (setup
    ? loadCalculatorSheets(setup)
    : loadFormulaSheets([agent], [], []))
  const calc = setup && calculateSetup(setup).calc
  const meta = getCharacterMeta(agent)
  const level = coreLevel ?? character?.core ?? 0
  if (text.core.desc[level] === undefined)
    throw new Error('Core level unavailable.')
  const next = text.core.desc[level + 1]
  return {
    agent,
    detail: 'full',
    modeling: agent === 'Sunna' ? sunnaNotes : undefined,
    name: text.fullName,
    skillText: skillTextLink(agent),
    citations: citationGuidance,
    ...meta,
    source: {
      gameVersion,
      gameData: `character/${meta.id}.json`,
      englishText: skillTextLink(agent),
    },
    owned: !!character,
    currentLevels: character && currentLevels(character),
    potential: character?.potential,
    mindscape: character?.mindscape,
    equipmentConditions: setup && equipmentConditions(setup.agent),
    mindscapes: Object.entries(text.mindscapes ?? {}).map(([level, row]) => ({
      level: Number(level),
      unlocked: character ? character.mindscape >= Number(level) : null,
      name: row.name,
      description: plain(row.desc),
    })),
    optimize: character && optimizeLink(agent),
    nextAvailable:
      setup &&
      agentChanges(setup.agent).skills.map(({ skill, level }) => ({
        skill,
        level,
      })),
    initialStats: calc && {
      atk: agentValue(calc, agent, own.initial.atk),
      hp: agentValue(calc, agent, own.initial.hp),
      impact: agentValue(calc, agent, own.initial.impact),
      anomMas: agentValue(calc, agent, own.initial.anomMas),
    },
    core: {
      name: text.core.name,
      level,
      description: plain(text.core.desc[level]),
      next:
        next === undefined
          ? null
          : { level: level + 1, description: plain(next) },
    },
    additionalAbility: {
      name: text.ability.name,
      requirement: abilityGate(
        agent,
        [agent],
        character ? { [agent]: character } : {}
      ).requirement,
      description: plain(text.ability.desc),
    },
    skill:
      skill === 'core'
        ? undefined
        : {
            group: skill,
            moves: Object.entries(text[skill]).map(([key, row]) => ({
              key,
              name: row.name,
              description: plain(row.desc),
              hits: row.params,
            })),
          },
    conditions:
      character &&
      [...effectiveConditionals(agent, character)]
        .map((key) => getConditional(agent, key))
        .filter(Boolean),
    guidance:
      'Core levels use 0 then A through F. Generated descriptions may show the enhanced kit. Use requirement for the current gate. Text describes possible effects. Only nextAvailable can be tried at the current level. For analyze_upgrades conditions, use the exact name, 0 for off, 1 for on or the 1-based choice index for lists. Effects still depend on the squad and target.',
  }
}

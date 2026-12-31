import { commonDefIcon } from '@zenless-companion/zzz/assets/common'
import type { CharacterKey, SpecialtyKey } from '@zenless-companion/zzz/consts'
import { i18n } from '@zenless-companion/zzz/i18n'
import type { Move } from '@zenless-companion/zzz/simulation'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'

export const skillTypes = [
  'basic',
  'dodge',
  'special',
  'chain',
  'assist',
] as const

/** The skill behind a move, if the game still has it */
export function skillOf({ id, row }: Move) {
  const [agent, recorded] = id.split('.')
  const texts = textsOf(agent)
  const skills = skillTypes.flatMap((type) =>
    Object.keys(texts[type] ?? {}).map((key) => ({ type, key }))
  )
  const own = row?.replace(/_\d+$/, '')
  if (own) return skills.find(({ key }) => key === own)
  return skills
    .filter(({ key }) => recorded.startsWith(key))
    .sort((a, b) => b.key.length - a.key.length)[0]
}
const textsOf = (
  agent: string
): Partial<Record<string, Record<string, { desc?: Record<string, string> }>>> =>
  i18n.getResourceBundle('en', `char_${agent}_gen`) ?? {}

/** What the timeline tells apart, with the most important first */
export const skillGroups = [
  'ult',
  'chain',
  'exSpecial',
  'special',
  'assist',
  'dodge',
  'basic',
] as const
export type SkillGroup = (typeof skillGroups)[number]

/** The kind of skill that a move belongs to, unless nothing says so */
export function skillGroup(move: Move): SkillGroup | undefined {
  const { id, kind } = move
  if (kind === 'dash' || kind === 'dodgeCounter') return 'dodge'
  const group = skillGroups.find((group) => group === kind)
  if (group) return group
  // Such as a parry that is recorded without a name
  if (kind || id.split('.')[1].startsWith('Assist')) return 'assist'
  return skillOf(move)?.type
}

const icons = {
  ult: 'chainReadyFlat',
  chain: 'chainFlat',
  exSpecial: 'specialReadyFlat',
  special: 'specialFlat',
  assist: 'assistFlat',
  dodge: 'dodgeFlat',
  basic: 'basicFlat',
} as const satisfies Record<SkillGroup, Parameters<typeof commonDefIcon>[0]>

/** Specialties that spend something else than Energy */
const exSpecialIcons: Partial<Record<SpecialtyKey, string>> = {
  rupture: commonDefIcon('specialRpReadyFlat'),
  armorer: commonDefIcon('specialEpReadyFlat'),
}

/** Buttons of single skills, by their name in the skill texts */
const ownIcons = {
  IconSpecialReadySunbringer: commonDefIcon('specialReadySunbringerFlat'),
  IconUltSunbringer: commonDefIcon('ultimateReadySunbringerFlat'),
}

/** The button that the game shows for a move */
export function skillIcon(move: Move): string | undefined {
  const group = skillGroup(move)
  if (!group) return undefined
  const usual = commonDefIcon(icons[group])
  if (group !== 'exSpecial' && group !== 'ult') return usual
  const agent = move.id.split('.')[0]
  const skill = skillOf(move)
  const texts = skill && textsOf(agent)[skill.type]?.[skill.key].desc
  const text = Object.values(texts ?? {}).join()
  const own = Object.entries(ownIcons).find(([name]) => text.includes(name))
  if (own) return own[1]
  const { specialty } = getCharacterMeta(agent as CharacterKey)
  return (group === 'exSpecial' && exSpecialIcons[specialty]) || usual
}

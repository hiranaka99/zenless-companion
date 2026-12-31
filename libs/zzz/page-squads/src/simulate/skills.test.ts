import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { commonDefIcon } from '@zenless-companion/zzz/assets/common'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { actionKind } from '@zenless-companion/zzz/formula'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { skillGroup, skillIcon } from './skills'

const read = <T>(folder: string, name: RegExp) =>
  readdirSync(join(__dirname, '../../..', folder)).flatMap((file) => {
    const agent = file.match(name)?.[1] as CharacterKey | undefined
    const path = join(__dirname, '../../..', folder, file)
    return agent
      ? [{ agent, file: JSON.parse(readFileSync(path, 'utf8')) as T }]
      : []
  })
const texts = read<Record<string, Record<string, unknown>>>(
  'dm-localization/assets/locales/en',
  /^char_(.+)_gen\.json$/
)
const recorded = read<{
  actions?: Record<string, { hits?: { formula: string }[] }>
}>('formula/src/combat/actions', /^(.+)_gen\.json$/)

const moveOf = (agent: string, name: string, row?: string) => {
  const kind = actionKind(name)
  return { id: `${agent}.${name}`, ...(row && { row }), ...(kind && { kind }) }
}

beforeAll(() => {
  for (const { agent, file } of texts)
    registerEnglish({ [`char_${agent}_gen`]: file })
})

it('knows the kind of every recorded move', () => {
  const unknown = recorded.flatMap(({ agent, file: { actions = {} } }) =>
    Object.entries(actions).flatMap(([name, { hits }]) => {
      const move = moveOf(agent, name, hits?.[0]?.formula)
      return skillGroup(move) ? [] : [move.id]
    })
  )
  // Not in the skill texts of the game
  expect(unknown).toEqual(['Remielle.PhaseFlowCounterTimeSlow'])
})

it('sorts moves whose names do not say what they are', () => {
  const group = (agent: string, name: string, row?: string) =>
    skillGroup(moveOf(agent, name, row))
  expect(group('Yanagi', 'StanceJougen1stHit', 'StanceJougen_0')).toBe('basic')
  expect(group('Velina', 'SweepingCyclone')).toBe('special')
  expect(
    group('Severian', 'EntrySkillClearingTime', 'EntrySkillClearOut_0')
  ).toBe('assist')
  expect(group('Burnice', 'AssistNoDamage')).toBe('assist')
  expect(group('Yanagi', 'DodgeCounterRapidRetaliation')).toBe('dodge')
})

it('shows the EX Special Attack button that the game text names', () => {
  const buttons = {
    IconSpecialReady: 'specialReadyFlat',
    IconSpecialReadyRp: 'specialRpReadyFlat',
    IconSpecialReadyEp: 'specialEpReadyFlat',
    IconSpecialReadySunbringer: 'specialReadySunbringerFlat',
  } as const
  let count = 0
  for (const { agent, file } of texts)
    for (const [name, skill] of Object.entries(file['special'])) {
      const button = JSON.stringify(skill).match(/<(IconSpecialReady\w*)/)?.[1]
      if (!name.startsWith('EXSpecialAttack') || !button) continue
      count++
      expect(skillIcon(moveOf(agent, name)), `${agent} ${name}`).toBe(
        commonDefIcon(buttons[button as keyof typeof buttons])
      )
    }
  expect(count).toBeGreaterThan(texts.length)
  // Without a button in its text
  expect(skillIcon(moveOf('Yixuan', 'EXSpecialAttackCloudShaper'))).toBe(
    commonDefIcon('specialRpReadyFlat')
  )
})

it('shows the own buttons of Sunbringer', () => {
  const icon = (name: string) => skillIcon(moveOf('Sunbringer', name))
  expect(icon('EXSpecialAttackKindledLightTorchOfEternalDay')).toBe(
    commonDefIcon('specialReadySunbringerFlat')
  )
  expect(icon('UltimateThisWishShallReshapeTheWorld')).toBe(
    commonDefIcon('ultimateReadySunbringerFlat')
  )
  expect(icon('UltimateFaceTheRoadAheadTogether')).toBe(
    commonDefIcon('chainReadyFlat')
  )
})

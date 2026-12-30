import { act, fireEvent, screen, within } from '@testing-library/react'
import { SandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { i18n } from '@zenless-companion/zzz/i18n'
import { beforeAll, expect, it, vi } from 'vitest'
import norma from '../../dm-localization/assets/locales/en/char_Norma_gen.json'
import robin from '../../dm-localization/assets/locales/en/char_Robin_gen.json'
import names from '../../dm-localization/assets/locales/en/charNames_gen.json'
import sheet from '../../localization/assets/locales/en/sheet.json'
import { open, score } from './squadTestFixture'

beforeAll(() => {
  i18n.addResourceBundle('en', 'charNames_gen', names)
  i18n.addResourceBundle('en', 'char_Robin_gen', robin)
  i18n.addResourceBundle('en', 'char_Norma_gen', norma)
  i18n.addResourceBundle('en', 'sheet', sheet)
})

async function squad() {
  const database = new ZzzDatabase(1, new SandboxStorage(), validation)
  const { chars, teams } = database
  for (const key of ['Ellen', 'Robin', 'Norma'] as const) chars.getOrCreate(key)
  teams.getOrCreate('Ellen')
  teams.setTeammate('Ellen', 'Robin', 0)
  teams.setTeammate('Ellen', 'Norma', 1)
  teams.setTargetHit('Ellen', {
    sheet: 'Ellen',
    name: 'standardDmgInst',
    dim: 'standardDmg',
  })
  teams.setConditional('Ellen', 'Norma', 'techDivide', 'Norma', null, 1)
  teams.setConditional('Ellen', 'Robin', 'rousingAria', 'Robin', null, 1)
  open(database, 'Ellen')
  await screen.findByRole('status')
  return database
}

it('opens the source on the buff row without changing the setting or its formula button', async () => {
  const { chars } = await squad()
  // Use different Core levels so a description read for Ellen would be wrong.
  act(() => {
    chars.set('Robin', { core: 0 })
  })
  const row = within(screen.getByText('DMG Bonus').closest('li')!)
  const before = score()
  const source = row.getByRole('button', { name: robin.core.name })
  expect(row.getByRole('button', { name: 'DMG Bonus formula' })).toBeTruthy()
  fireEvent.click(source)
  const dialog = await screen.findByRole('dialog')
  expect(dialog.textContent).toContain(robin.core.name)
  expect(dialog.querySelector('mark')?.textContent).toBe(
    robin.core.desc[0][1].replace(/<[^>]+>/g, '')
  )
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
  expect(score()).toBe(before)
  fireEvent.click(screen.getByRole('button', { name: /Rousing Aria/ }))
  expect(screen.queryByRole('button', { name: robin.core.name })).toBeNull()
})

it('keeps the skill and Mindscape on their own rows when one switch controls both', async ({
  onTestFinished,
}) => {
  // Show even a zero DEF bonus on an ungeared teammate.
  vi.stubEnv('NODE_ENV', 'development')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })
  const { chars } = await squad()
  act(() => {
    chars.set('Robin', { mindscape: 6 })
  })
  fireEvent.click(screen.getByRole('button', { name: /Guardian Aria/ }))
  const skill = screen.getByRole('button', {
    name: robin.special.SpecialAttackAllVoicesSingWithMe.name,
  })
  const mindscape = screen.getByRole('button', {
    name: `Mindscape 6 · ${robin.mindscapes[6].name}`,
  })
  expect(skill.closest('li')?.textContent).toContain('Combat DEF')
  expect(mindscape.closest('li')).not.toBe(skill.closest('li'))
  fireEvent.click(skill)
  const dialog = await screen.findByRole('dialog')
  const passage = dialog.querySelector('mark')!
  expect(passage.textContent).toContain('Guardian Aria')
  expect(passage.textContent).toContain('increasing their DEF')
  expect(passage.textContent).not.toContain('Harmonic Shield')
  expect(dialog.textContent).toContain('Harmonic Shield')
  expect(dialog.querySelectorAll('mark')).toHaveLength(1)
  expect(document.activeElement?.closest('[data-slot="dialog-content"]')).toBe(
    dialog
  )
  expect(screen.queryByRole('tooltip')).toBeNull()
})

it('highlights different passages for two buffs from the same ability', async () => {
  const { teams } = await squad()
  act(() => {
    teams.setConditional('Ellen', 'Norma', 'enNahBarrage', 'Norma', null, 1)
  })
  for (const [label, paragraph] of [
    ['Tech Divide Stun DMG Multiplier', norma.ability.desc[1]],
    ['En-Nah Barrage squad DMG Bonus', norma.ability.desc[4]],
  ] as const) {
    const row = within(screen.getByText(label).closest('li')!)
    fireEvent.click(row.getByRole('button', { name: norma.ability.name }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog.querySelectorAll('mark')).toHaveLength(1)
    expect(dialog.querySelector('mark')?.textContent).toBe(
      paragraph.replace(/<[^>]+>/g, '')
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
  }
})

it('keeps one slider and links both unlocked sources of the same buff', async () => {
  const { chars } = await squad()
  const row = () =>
    within(screen.getByText('Tech Divide Stun DMG Multiplier').closest('li')!)
  expect(row().getByRole('button', { name: norma.ability.name })).toBeTruthy()
  expect(row().queryByRole('button', { name: /Mindscape/ })).toBeNull()
  act(() => {
    chars.set('Norma', { mindscape: 2 })
  })
  expect(screen.getAllByRole('slider')).toHaveLength(1)
  expect(row().getByRole('button', { name: norma.ability.name })).toBeTruthy()
  fireEvent.click(
    row().getByRole('button', {
      name: `Mindscape 2 · ${norma.mindscapes[2].name}`,
    })
  )
  expect((await screen.findByRole('dialog')).textContent).toContain(
    'Tech Divide'
  )
})

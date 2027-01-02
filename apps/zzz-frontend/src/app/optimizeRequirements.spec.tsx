import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import {
  type CharacterKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import {
  initialWengine,
  type OptConfig,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { afterEach, expect, it, vi } from 'vitest'
import {
  closeSetting,
  currentStatus,
  openMenu,
  openOptimize,
  openSetting,
  optimizeButton,
  renderOptimize,
  settingRow,
  settingText,
  setupAnby,
  setupRemielle,
  targetTurboVolt,
} from './optimizeTestUtils'

afterEach(() => vi.unstubAllGlobals())

const allowAny = () =>
  screen.queryByRole('button', { name: 'Allow any set and main stat' })

const requirementTexts = () =>
  within(currentStatus())
    .getAllByRole('listitem')
    .map((item) => item.textContent)

it('widens the disc rules only when that frees a missing slot', async () => {
  const { database, configId } = await openOptimize({
    setFilter4: ['AstralVoice'],
  })
  // Another Agent wears the only slot 6 disc, whatever its main stat.
  expect(
    screen.getByText(/only Drive Discs for slot 6 .* worn by other Agents/)
  ).toBeTruthy()
  expect(allowAny()).toBeNull()
  act(() => {
    database.optConfigs.set(configId, { slot4: ['atk_'] })
  })
  expect(screen.getByText(/no eligible Drive Disc in slot 4/i)).toBeTruthy()
  expect(
    screen.getByText(/only Drive Discs for slot 6 .* worn by other Agents/)
  ).toBeTruthy()
  await act(async () => {
    fireEvent.click(allowAny()!)
  })
  expect(database.optConfigs.get(configId)).toMatchObject({
    setFilter4: [],
    slot4: discSlotToMainStatKeys['4'],
    useEquipped: false,
  })
  expect(
    screen.getByText(/only Drive Discs for slot 6 .* worn by other Agents/)
  ).toBeTruthy()
  expect(allowAny()).toBeNull()
  expect(document.activeElement).toBe(settingRow('Main stats'))
})

/** Billy wears the only disc in slot 6 and one of the two W-Engines. */
async function openWithBillysGear() {
  const opened = await openOptimize({
    optWengine: true,
    useEquipped: true,
    useEquippedWengine: true,
  })
  const { database } = opened
  act(() => {
    targetTurboVolt(database)
    database.chars.getOrCreate('Billy')
    database.wengines.new({
      ...initialWengine('DemaraBatteryMarkII'),
      location: 'Billy',
    })
  })
  /** Teammates can bring sheets that still have to load. */
  const setTeammate = (teammate: 'Billy' | null) =>
    act(async () => {
      database.teams.setTeammate('Anby', teammate, 0)
      await vi.dynamicImportSettled()
    })
  return { ...opened, setTeammate }
}

it('leaves squad members’ gear out of the counts and outdates the results when the squad changes', async () => {
  const { setTeammate } = await openWithBillysGear()
  const start = optimizeButton()
  fireEvent.click(start)
  await screen.findByText(/Best Result:/)
  expect(screen.queryByText(/previous search/i)).toBeNull()

  await setTeammate('Billy')
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  expect(start.disabled).toBe(true)

  const keepGear = await openSetting('Keep gear of')
  expect(
    keepGear.getAllByRole('switch', {
      name: /Use equipped/,
    })
  ).toHaveLength(2)
  await closeSetting()
  const discs = (await openSetting('Main stats')).getByLabelText(
    'Eligible discs by slot'
  )
  expect(discs.textContent).toMatch(/Disc 51Disc 60$/)
  await setTeammate(null)
  expect(discs.textContent).toMatch(/Disc 51Disc 61$/)
  await closeSetting()
  expect(start.disabled).toBe(false)

  const wengines = await openSetting('W-Engine')
  await wengines.findByText('Demara Battery Mark II')
  const counts = () => [
    wengines.getByRole('button', { name: /^Stun,/ }).textContent,
    wengines
      .getByText('Demara Battery Mark II')
      .closest('header')
      ?.querySelector('[data-slot="gear-action"]')?.textContent,
  ]
  expect(counts()).toEqual(['Stun2', '2'])
  await setTeammate('Billy')
  expect(counts()).toEqual(['Stun1', '1'])
})

it('names squad members’ gear as the reason only for gear that they alone hold back', async () => {
  const { database, configId, setTeammate } = await openWithBillysGear()
  act(() => {
    const free = database.wengines.values.find(({ location }) => !location)!
    database.wengines.remove(free.id)
    database.optConfigs.set(configId, { slot4: ['atk_'] })
  })
  expect(requirementTexts()).toEqual([
    expect.stringMatching(/^No eligible Drive Disc in slot 4 /),
  ])
  await setTeammate('Billy')
  const [wengine, disc, ...rest] = requirementTexts()
  expect(rest).toEqual([])
  expect(wengine).toMatch(/^The only W-Engines .* worn by other squad members/)
  expect(disc).toMatch(/^No eligible Drive Disc in slot 4 /)
  expect(disc).toMatch(/Drive Discs for slot 6 .* worn by other squad members/)
  // Allowing equipped gear wouldn't free what the squad wears.
  const unequipped = { useEquipped: false, useEquippedWengine: false }
  act(() => {
    database.optConfigs.set(configId, unequipped)
  })
  expect(requirementTexts()).toEqual([wengine, disc])
  await setTeammate(null)
  expect(requirementTexts()).toEqual([
    expect.stringMatching(/^The only W-Engines .* worn by other Agents\./),
    expect.stringMatching(
      /^No eligible Drive Disc in slot 4 .*Drive Discs for slot 6 .* worn by other Agents\./
    ),
  ])
  await setTeammate('Billy')
  // Widening the disc rules can't free a disc that the squad holds back.
  act(() => {
    database.optConfigs.set(configId, { useEquipped: true })
  })
  expect(allowAny()).toBeTruthy()
  act(() => {
    database.optConfigs.set(configId, {
      slot4: [...discSlotToMainStatKeys['4']],
    })
  })
  expect(requirementTexts()[1]).toMatch(/^The only Drive Discs for slot 6 /)
  expect(allowAny()).toBeNull()
})

it('names the protected Agents while equipped gear is allowed, and outdates the results when their gear goes', async () => {
  const { database, configId } = await openWithBillysGear()
  const start = optimizeButton()
  const keepGear = (key: CharacterKey, keepGear: boolean) =>
    act(() => {
      database.charMeta.set(key, { keepGear })
    })
  const kept = () => settingText('Keep gear of')
  fireEvent.click(start)
  await screen.findByText(/Best Result:/)
  act(() => {
    database.chars.getOrCreate('Nicole')
  })
  // Anby uses her own gear, Nicole has none and Ellen isn't in the roster.
  for (const key of ['Anby', 'Nicole', 'Ellen'] as const) keepGear(key, true)
  expect(kept()).toBe('Keep gear of Nicole')
  expect(screen.queryByText(/previous search/i)).toBeNull()

  keepGear('Billy', true)
  expect(kept()).toBe('Keep gear of Billy, Nicole No disc for slot 6')
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  expect(start.disabled).toBe(true)
  const editor = await openSetting('W-Engine')
  const stun = () => editor.getByRole('button', { name: /^Stun,/ }).textContent
  expect(stun()).toBe('Stun1')
  keepGear('Billy', false)
  expect(stun()).toBe('Stun2')
  await closeSetting()
  expect(start.disabled).toBe(false)

  const filters = (change: Partial<OptConfig>) =>
    act(() => {
      database.optConfigs.set(configId, change)
    })
  filters({ useEquipped: false })
  expect(kept()).toBe(
    'Keep gear of Nicole No disc for slot 6 All other Agents’ discs too'
  )
  filters({ useEquippedWengine: false })
  expect(kept()).toBe('Keep gear of All other Agents No disc for slot 6')
  filters({ useEquipped: true })
  expect(kept()).toBe('Keep gear of Nicole All other Agents’ W-Engines too')
  filters({ useEquippedWengine: true })
  keepGear('Nicole', false)
  expect(kept()).toBe('Keep gear of Nobody')
})

it('names protected gear as the reason for an empty slot or a missing W-Engine', async () => {
  const { database, configId, setTeammate } = await openWithBillysGear()
  act(() => {
    const free = database.wengines.values.find(({ location }) => !location)!
    database.wengines.remove(free.id)
    database.charMeta.set('Billy', { keepGear: true })
  })
  expect(requirementTexts()).toEqual([
    expect.stringMatching(/^The only W-Engines .* worn by protected agents\./),
    expect.stringMatching(
      /^The only Drive Discs for slot 6 .* worn by protected agents\./
    ),
  ])
  // Widening the disc rules can't free a protected disc.
  act(() => {
    database.optConfigs.set(configId, { slot5: ['def_'] })
  })
  expect(allowAny()).toBeTruthy()
  act(() => {
    database.optConfigs.set(configId, {
      slot5: [...discSlotToMainStatKeys['5']],
    })
  })
  expect(allowAny()).toBeNull()

  // In the squad, his gear stays out whether or not he is protected.
  await setTeammate('Billy')
  expect(requirementTexts()).toEqual([
    expect.stringMatching(/ worn by other squad members\./),
    expect.stringMatching(/ worn by other squad members\./),
  ])
  act(() => {
    const [wengine] = database.wengines.values
    database.wengines.new({ ...wengine, location: 'Nicole' })
    const disc = database.discs.values.find(({ slotKey }) => slotKey === '6')!
    database.discs.new({ ...disc, location: 'Nicole' })
    database.charMeta.set('Nicole', { keepGear: true })
  })
  expect(requirementTexts()).toEqual([
    expect.stringMatching(/ worn by other squad members or protected agents\./),
    expect.stringMatching(/ worn by other squad members or protected agents\./),
  ])

  // Allowing equipped gear would free that of an Agent without protection.
  act(() => {
    database.optConfigs.set(configId, {
      useEquipped: false,
      useEquippedWengine: false,
    })
  })
  expect(requirementTexts()).toEqual([
    expect.stringMatching(/ worn by other squad members or protected agents\./),
    expect.stringMatching(/ worn by other squad members or protected agents\./),
  ])
  act(() => {
    database.charMeta.set('Nicole', { keepGear: false })
  })
  expect(requirementTexts()).toEqual([
    expect.stringMatching(/ worn by other Agents\./),
    expect.stringMatching(/ worn by other Agents\./),
  ])
})

it('lists every missing input for an empty inventory and opens the target picker', async () => {
  const { database } = setupAnby({})
  // Phoenix isn't in the squad
  database.teams.setTargetHit('Anby', {
    sheet: 'Phoenix',
    name: 'basicAbloomDmg',
    dim: 'anomalyDmg',
  })
  await renderOptimize(database)
  const requirements = within(currentStatus())
  expect(requirements.getByText(/this target is unavailable/i)).toBeTruthy()
  expect(requirements.getByText(/no W-Engines in your inventory/i)).toBeTruthy()
  expect(
    requirements.getByText(
      /no Drive Discs in your inventory for slots 1, 2, 3, 4, 5, 6/i
    )
  ).toBeTruthy()
  expect(
    requirements
      .getByRole('link', { name: /W-Engine inventory/i })
      .getAttribute('href')
  ).toBe('/wengines')
  expect(
    requirements
      .getByRole('link', { name: /Drive Disc inventory/i })
      .getAttribute('href')
  ).toBe('/discs')
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Optimize' }).disabled
  ).toBe(true)
  fireEvent.click(requirements.getByRole('button', { name: 'Choose target' }))
  expect(
    await screen.findByRole('dialog', { name: 'Choose target' })
  ).toBeTruthy()
  // The dialog hides the page behind it.
  expect(
    screen.getByRole('button', {
      name: /^Unavailable /,
      expanded: true,
      hidden: true,
    })
  ).toBeTruthy()
})

it('distinguishes missing gear from excluded gear and opens the relevant filters', async () => {
  const { database } = await openOptimize({
    optWengine: true,
    wEngineTypes: ['attack'],
  })
  act(() => {
    database.discs.remove(
      database.discs.values.find((disc) => disc.slotKey === '2')!.id
    )
  })
  const requirements = within(currentStatus())
  expect(
    requirements.getByText(/no Drive Disc in your inventory for slot 2/i)
  ).toBeTruthy()
  expect(
    requirements.getByText(/Drive Discs for slot 6 .* worn by other Agents/)
  ).toBeTruthy()
  expect(requirements.getByText(/no eligible W-Engine/i)).toBeTruthy()
  expect(
    requirements.queryByRole('link', { name: /W-Engine inventory/i })
  ).toBeNull()
  fireEvent.click(
    requirements.getByRole('button', { name: 'Adjust W-Engine filters' })
  )
  expect(await screen.findByRole('dialog', { name: 'W-Engine' })).toBeTruthy()
  await closeSetting()
  fireEvent.click(
    requirements.getByRole('button', { name: 'Adjust disc filters' })
  )
  // Billy wears the only disc of slot 6.
  fireEvent.click(
    await screen.findByRole('switch', { name: /use equipped discs/i })
  )
  expect(requirements.queryByText(/worn by other Agents/)).toBeNull()
  expect(
    requirements.getByText(/no Drive Disc in your inventory for slot 2/i)
  ).toBeTruthy()
})

it('opens the setting that rules out the discs of a slot', async () => {
  const { database, configId } = await openOptimize({ optWengine: true })
  const adjust = () =>
    act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Adjust disc filters' })
      )
    })
  // Billy wears the only disc of slot 6.
  await adjust()
  expect(screen.getByRole('dialog', { name: 'Keep gear of' })).toBeTruthy()
  await closeSetting()
  act(() => {
    database.optConfigs.set(configId, { useEquipped: true, slot6: ['atk_'] })
  })
  await adjust()
  expect(screen.getByRole('dialog', { name: 'Main stats' })).toBeTruthy()
  await closeSetting()
  act(() => {
    database.optConfigs.set(configId, {
      slot6: [...discSlotToMainStatKeys['6']],
      levelHigh: 14,
      levelLow: 14,
    })
  })
  await adjust()
  expect(settingRow('Disc levels').getAttribute('aria-expanded')).toBe('true')
  expect(
    screen.getByRole('spinbutton', { name: 'Minimum disc level' })
  ).toBeTruthy()
})

/** What the line below the disabled search button says and does. */
const blockedReason = () =>
  document.getElementById(optimizeButton().getAttribute('aria-describedby')!)!

it('says below Optimize what blocks a search and opens the setting to change', async () => {
  const { database, configId } = await openOptimize({ optWengine: true })
  const filters = (change: Partial<OptConfig>) =>
    act(() => {
      database.optConfigs.set(configId, change)
    })
  const follow = () =>
    act(async () => {
      fireEvent.click(blockedReason())
    })
  // Billy wears the only disc of slot 6.
  expect(blockedReason().textContent).toBe('Slot 6: no free discs match')
  await follow()
  expect(screen.getByRole('dialog', { name: 'Keep gear of' })).toBeTruthy()
  await closeSetting()

  filters({ useEquipped: true, slot4: ['atk_'], slot6: ['atk_'] })
  expect(blockedReason().textContent).toBe(
    'Slots 4, 6: no discs match your filters'
  )
  await follow()
  expect(screen.getByRole('dialog', { name: 'Main stats' })).toBeTruthy()
  await closeSetting()

  filters({ wEngineTypes: ['attack'] })
  expect(blockedReason().textContent).toBe(
    'No W-Engine matches your filters +1 more'
  )
  await follow()
  expect(screen.getByRole('dialog', { name: 'W-Engine' })).toBeTruthy()
  await closeSetting()

  filters({ optWengine: false })
  expect(blockedReason().textContent).toBe('No W-Engine equipped +1 more')
  await follow()
  expect(
    document
      .querySelector('#opt-setting-eq button[aria-expanded]')
      ?.getAttribute('aria-expanded')
  ).toBe('true')

  filters({
    optWengine: true,
    wEngineTypes: ['stun'],
    slot4: [...discSlotToMainStatKeys['4']],
    slot6: [...discSlotToMainStatKeys['6']],
  })
  expect(optimizeButton().disabled).toBe(false)
  expect(blockedReason().textContent).toBe('Ctrl+Enter')
})

it('leads from an empty inventory and a lost target to where each is fixed', async () => {
  const { database } = setupAnby({})
  await renderOptimize(database)
  expect(blockedReason().textContent).toBe(
    'No W-Engines in your inventory +1 more'
  )
  expect(blockedReason().getAttribute('href')).toBe('/wengines')
  act(() => {
    database.wengines.new({
      ...initialWengine('DemaraBatteryMarkII'),
      location: 'Anby',
    })
  })
  expect(blockedReason().textContent).toBe('No Drive Discs in your inventory')
  expect(blockedReason().getAttribute('href')).toBe('/discs')
  // Phoenix isn't in the squad
  act(() => {
    database.teams.setTargetHit('Anby', {
      sheet: 'Phoenix',
      name: 'basicAbloomDmg',
      dim: 'anomalyDmg',
    })
  })
  expect(blockedReason().textContent).toBe('Target unavailable +1 more')
  fireEvent.click(blockedReason())
  expect(document.activeElement).toBe(currentStatus())
})

it('explains each missing input and enables Optimize when the last slot is filled', async () => {
  const { database, configId } = await openOptimize()
  expect(optimizeButton().disabled).toBe(true)
  expect(screen.getByRole('button', { name: 'Edit equipment' })).toBeTruthy()
  expect(screen.getByText(/requirements incomplete/i)).toBeTruthy()
  expect(screen.queryByText(/ready to search/i)).toBeNull()
  // The recommended target is enough to search with
  expect(currentStatus().textContent).not.toMatch(/target/i)
  expect(screen.getByText(/equip a W-Engine/i)).toBeTruthy()
  fireEvent.click(
    (await openSetting('W-Engine')).getByRole('switch', {
      name: 'Optimize W-Engine',
    })
  )
  await closeSetting()
  expect(
    screen.getByText(/only Drive Discs for slot 6 .* worn by other Agents/)
  ).toBeTruthy()
  expect(optimizeButton().disabled).toBe(true)
  act(() => {
    database.optConfigs.set(configId, { useEquipped: true })
  })
  expect(optimizeButton().disabled).toBe(false)
  expect(screen.queryByText(/worn by other Agents/)).toBeNull()
  expect(screen.queryByText(/requirements incomplete/i)).toBeNull()
  expect(screen.getByText(/ready to search/i)).toBeTruthy()
})

it('reports an empty set search only on Optimize and clears it when the filters change', async () => {
  const { database, configId } = await openOptimize({
    optWengine: true,
    useEquipped: true,
    setFilter4: ['ChaoticMetal'],
  })
  act(() => targetTurboVolt(database))
  const start = optimizeButton()
  expect(start.disabled).toBe(false)
  expect(screen.queryByText(/no builds match/i)).toBeNull()
  expect(screen.getByText(/ready to search/i)).toBeTruthy()
  fireEvent.click(start)
  expect(await screen.findByText(/no builds match/i)).toBeTruthy()
  expect(screen.getByText('0 builds found')).toBeTruthy()
  expect(screen.queryByText(/ready to search/i)).toBeNull()
  expect(screen.getByText(/allow more disc sets/i)).toBeTruthy()
  expect(screen.queryByText(/widen or remove a stat limit/i)).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Adjust disc filters' })
  ).toBeTruthy()
  expect(start.disabled).toBe(false)
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Allow any set and main stat' })
    )
  })
  expect(database.optConfigs.get(configId)?.setFilter4).toEqual([])
  expect(screen.queryByText(/no builds match/i)).toBeNull()
  expect(screen.queryByText('0 builds found')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Search details' })).toBeNull()
  expect(screen.queryByText(/allow more disc sets/i)).toBeNull()
  expect(screen.getByText(/ready to search/i)).toBeTruthy()
  expect(start.disabled).toBe(false)
})

it('saves a DMG Bonus stat limit and toggles and removes it independently of ATK', async () => {
  const { database, storage } = setupRemielle()
  const view = await renderOptimize(database)
  await openSetting('Limits')
  const button = (name: string) => screen.getByRole('button', { name })
  const select = async (label: string, option: string, current?: string) => {
    const trigger = button(label)
    // Menus with a current choice open on a click.
    if (current) fireEvent.click(trigger)
    else openMenu(trigger)
    if (current)
      expect(
        screen.getByRole('menuitemradio', { name: current, checked: true })
      ).toBeTruthy()
    fireEvent.click(
      screen.getByRole(current ? 'menuitemradio' : 'menuitem', { name: option })
    )
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  }
  await select('Add stat limit', 'ATK')
  const atk = screen.getByRole('textbox', { name: 'Minimum ATK' })
  fireEvent.change(atk, { target: { value: '1500' } })
  fireEvent.blur(atk)
  await select('Add stat limit', 'DMG Bonus%')
  const attributePicker = button('DMG Bonus attribute: No attribute')
  await select('DMG Bonus attribute: No attribute', 'Electric', 'No attribute')
  expect(button('DMG Bonus attribute: Electric')).toBe(attributePicker)
  await select('Electric DMG Bonus value type: Final', 'Combat', 'Final')
  const bound = within(
    screen.getAllByRole('radiogroup', { name: /Electric DMG Bonus/ })[0]
  )
  fireEvent.click(bound.getByRole('radio', { name: 'Max', checked: false }))
  const bonus = () =>
    screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Maximum Electric DMG Bonus%',
    })
  act(() => bonus().focus())
  fireEvent.change(bonus(), { target: { value: '12.5' } })
  fireEvent.keyDown(bonus(), { key: 'Enter' })
  expect(document.activeElement).toBe(bonus())
  expect(bonus().value).toBe('12.5')
  const isOn = (stat: string) =>
    screen
      .getByRole('switch', { name: `Enable ${stat} limit` })
      .getAttribute('aria-checked') === 'true'
  const toggle = () =>
    fireEvent.click(
      screen.getByRole('switch', { name: 'Enable Electric DMG Bonus limit' })
    )
  expect(isOn('Electric DMG Bonus')).toBe(true)
  toggle()
  expect(isOn('Electric DMG Bonus')).toBe(false)
  expect(isOn('ATK')).toBe(true)

  view.unmount()
  await renderOptimize(new ZzzDatabase(1, storage))
  await openSetting('Limits')
  expect(bonus().value).toBe('12.5')
  expect(button('Electric DMG Bonus value type: Combat')).toBeTruthy()
  expect(isOn('Electric DMG Bonus')).toBe(false)
  toggle()
  expect(isOn('Electric DMG Bonus')).toBe(true)
  fireEvent.click(button('Delete Electric DMG Bonus limit'))
  expect(screen.queryByRole('button', { name: /DMG Bonus/ })).toBeNull()
  expect(screen.getByDisplayValue('1500')).toBe(
    screen.getByRole('textbox', { name: 'Minimum ATK' })
  )
  expect(isOn('ATK')).toBe(true)
})

it('keeps focus when committing a stat limit and distinguishes empty, current and previous results', async () => {
  const { database, configId } = await openOptimize({
    optWengine: true,
    useEquipped: true,
  })
  act(() => targetTurboVolt(database))
  await openSetting('Limits')
  openMenu(screen.getByRole('button', { name: 'Add stat limit' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'ATK' }))
  const limit = screen.getByRole<HTMLInputElement>('textbox', {
    name: 'Minimum ATK',
  })
  act(() => limit.focus())
  fireEvent.change(limit, { target: { value: '999999' } })
  fireEvent.keyDown(limit, { key: 'Enter' })
  expect(limit.matches(':focus')).toBe(true)
  expect(limit.value).toBe('999999')
  act(() => {
    database.optConfigs.set(configId, ({ statFilters }) => ({
      statFilters: [
        {
          tag: { q: 'hp', qt: 'final' },
          value: 1,
          isMax: false,
          disabled: true,
        },
        ...statFilters,
      ],
    }))
  })

  fireEvent.click(optimizeButton())
  expect(await screen.findByText(/no builds match/i)).toBeTruthy()
  expect(screen.getByText('0 builds found')).toBeTruthy()
  expect(screen.queryByRole('progressbar')).toBeNull()
  // It names the limit that no build can reach, and how close they come.
  expect((await screen.findByText(/best build reaches/i)).textContent).toMatch(
    /ATK of at least 999999: the best build reaches \d+/
  )
  // Deleting a limit that is switched off doesn't outdate the check.
  fireEvent.click(screen.getByRole('button', { name: 'Delete HP limit' }))
  fireEvent.click(screen.getByRole('button', { name: 'Disable the ATK limit' }))
  expect(
    screen
      .getByRole('switch', { name: 'Enable ATK limit' })
      .getAttribute('aria-checked')
  ).toBe('false')
  fireEvent.click(screen.getByRole('button', { name: 'Delete ATK limit' }))
  expect(screen.queryByRole('textbox', { name: 'Minimum ATK' })).toBeNull()
  fireEvent.click(optimizeButton())
  expect(await screen.findByText(/Best Result:/)).toBeTruthy()
  expect(screen.queryByText(/no builds match/i)).toBeNull()
  expect(screen.queryByText(/previous search/i)).toBeNull()
  expect(
    screen.getByRole('group', { name: 'Best Result' }).textContent
  ).toMatch(/\+[\d.]+% over your gear/)
  act(() => {
    database.optConfigs.set(configId, { slot6: ['atk_'] })
  })
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  expect(
    screen.queryByText(
      /ready to search|requirements incomplete|no builds match/i
    )
  ).toBeNull()
  expect(screen.queryByText(/over your gear/)).toBeNull()
  expect(screen.queryByRole('progressbar')).toBeNull()
})

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import {
  allDiscSlotKeys,
  allSpecialtyKeys,
} from '@zenless-companion/zzz/consts'
import {
  defaultOptConfig,
  initialWengine,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import PageOptimize from '@zenless-companion/zzz/page-optimize'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'
import { afterEach, expect, it, vi } from 'vitest'
import { addDisc } from './gearTestUtils'
import {
  closeSetting,
  openMenu,
  openOptimize,
  openSetting,
  optimizeButton,
  renderOptimize,
  settingRow,
  settingText,
  setupAnby,
  targetTurboVolt,
  testApp,
} from './optimizeTestUtils'
import { stubWide } from './stubPhone'
import { watchGearCards } from './watchElements'

vi.mock('react/jsx-dev-runtime', async (original) =>
  (await import('./watchElements.js')).watchedRuntime(original)
)

afterEach(() => vi.unstubAllGlobals())

it('jumps from Setup to the active gear filters in the desktop column', async () => {
  stubWide()
  const { database, configId } = setupAnby({
    allowRainbow: true,
    levelLow: 0,
    useEquipped: true,
    slot4: ['atk_'],
  })
  const app = await testApp()
  render(app(database, <PageOptimize />))
  const controls = await screen.findByRole('region', {
    name: 'Search controls',
  })
  const jump = screen.getByRole('button', { name: /Gear filters/ })
  expect(jump.getAttribute('aria-controls')).toBe(controls.id)
  expect(jump.title).toBe('Main stats · W-Engine')
  expect(jump.textContent).toContain('2 active')
  act(() => {
    database.optConfigs.set(configId, { levelLow: 1 })
  })
  expect(jump.textContent).toContain('3 active')
  expect(jump.title).toContain('Disc levels')
  act(() => {
    database.chars.getOrCreate('Billy')
    database.charMeta.set('Billy', { keepGear: true })
  })
  expect(jump.textContent).toContain('4 active')
  expect(jump.title).toContain('Protected gear')
  const column = controls.closest('[data-opt-settings]')!
  column.scrollTop = 90
  controls.getBoundingClientRect = () => new DOMRect(0, 620, 400, 580)
  column.getBoundingClientRect = () => new DOMRect(0, 60, 400, 700)
  controls.scrollIntoView = vi.fn()
  fireEvent.click(jump)
  expect(document.activeElement).toBe(controls)
  expect(column.scrollTop).toBe(650)
  expect(controls.scrollIntoView).not.toHaveBeenCalled()
  expect(
    within(controls).getByRole('heading', { name: 'Gear filters' })
  ).toBeTruthy()
})

it.each(['Sets', 'W-Engine'])(
  'moves focus into the editor of %s and restores it on Close and Escape',
  async (name) => {
    await openOptimize({ optWengine: true })
    const row = settingRow(name)
    for (const dismiss of ['Close', 'Escape']) {
      await act(async () => row.focus())
      await openSetting(name)
      const dialog = screen.getByRole('dialog', { name })
      expect(within(dialog).getByRole('heading', { name })).toBeTruthy()
      expect(dialog.contains(document.activeElement)).toBe(true)
      if (dismiss === 'Close') await closeSetting()
      else
        await act(async () => {
          fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
        })
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name })).toBeNull()
      )
      await waitFor(() => expect(document.activeElement).toBe(row))
    }
  }
)

it('sums up every setting in its row', async () => {
  const { database, configId } = await openOptimize({
    levelLow: 10,
    slot4: ['atk_'],
    slot5: ['hp_', 'def_'],
    setFilter2: ['AstralVoice', 'BloodwingNocturne'],
    setFilter4: ['ChaoticMetal'],
    maxBuildsToShow: 10,
  })
  const text = settingText
  expect(text('Sets')).toContain('4p Chaotic Metal')
  expect(text('Sets')).toContain('2p Astral Voice or Bloodwing Nocturne')
  expect(text('Main stats')).toMatch(/Slot 4 ATK%Slot 5 2 stats/)
  expect(text('Limits')).toBe('Limits None')
  expect(text('Keep gear of')).toContain('All other Agents')
  expect(text('W-Engine')).toContain('Equipped one')
  expect(text('Set conditionals')).toContain('None on')
  expect(text('Disc levels')).toContain('Lv. 10 to 15')
  expect(text('Results')).toContain('10 builds')
  act(() => {
    database.optConfigs.set(configId, {
      levelLow: 0,
      allowRainbow: true,
      setFilter2: [],
      setFilter4: [],
      statFilters: [
        {
          tag: { q: 'atk', qt: 'final' },
          value: 1500,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'hp', qt: 'final' },
          value: 1,
          isMax: true,
          disabled: true,
        },
      ],
    })
  })
  expect(text('Sets')).toBe('Sets Any sets Rainbow builds too')
  expect(text('Limits')).toBe('Limits ATK at least 1500 1 is off')
  expect(text('Disc levels')).toContain('Any level')
})

it('marks the setting that leaves a slot without discs', async () => {
  const { database, configId } = await openOptimize()
  const marked = () =>
    ['Main stats', 'Keep gear of', 'Disc levels'].filter((label) =>
      within(settingRow(label)).queryByRole('img', { name: 'Needs attention' })
    )
  // Billy wears the only disc of slot 6.
  expect(marked()).toEqual(['Keep gear of'])
  act(() => {
    database.optConfigs.set(configId, { useEquipped: true, slot6: ['atk_'] })
  })
  expect(marked()).toEqual(['Main stats'])
  expect(settingRow('Main stats').textContent).toContain('No disc for slot 6')
})

it('distinguishes main stats by slot and keeps disc choices after dismissal', async () => {
  await openOptimize()
  const eligible = () =>
    screen.getByLabelText('Eligible discs by slot').textContent
  await openSetting('Disc levels')
  for (const name of ['Minimum disc level', 'Maximum disc level']) {
    expect(screen.getByRole('textbox', { name })).toBeTruthy()
    expect(screen.getByRole('slider', { name })).toBeTruthy()
  }
  await openSetting('Main stats')
  expect(eligible()).toMatch(/Disc 41Disc 51Disc 60/)
  const choice = (name: string, pressed: boolean) =>
    screen.getByRole('button', { name, pressed })
  expect(choice('Slot 4 main stat HP%', true)).toBeTruthy()
  fireEvent.click(choice('Slot 4 main stat HP%', true))
  expect(choice('Slot 4 main stat HP%', false)).toBeTruthy()
  expect(choice('Slot 4 main stat ATK% Recommended', true)).toBeTruthy()
  expect(choice('Slot 5 main stat HP%', true)).toBeTruthy()
  const slot4 = within(screen.getByRole('group', { name: 'Slot 4 main stat' }))
  const allowed = () =>
    slot4.getAllByRole('button', { pressed: true }).map((b) => b.textContent)
  fireEvent.click(slot4.getByRole('button', { name: 'All' }))
  expect(allowed()).toHaveLength(6)
  openMenu(slot4.getByRole('button', { name: 'Only…' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'ATK%' }))
  expect(allowed()).toEqual([expect.stringContaining('ATK%')])
  await closeSetting()
  const equipped = (await openSetting('Keep gear of')).getByRole('switch', {
    name: 'Use equipped discs',
  })
  expect(equipped.ariaChecked).toBe('false')
  fireEvent.click(equipped)
  await closeSetting()
  const rainbow = (await openSetting('Sets')).getByRole('switch', {
    name: 'Allow rainbow builds',
  })
  fireEvent.click(rainbow)
  await closeSetting()
  await openSetting('Main stats')
  expect(eligible()).toMatch(/Disc 40Disc 51Disc 61/)
  expect(choice('Slot 4 main stat HP%', false)).toBeTruthy()
  await closeSetting()
  expect(
    (await openSetting('Keep gear of')).getByRole('switch', {
      name: 'Use equipped discs',
      checked: true,
    })
  ).toBeTruthy()
  await closeSetting()
  expect(
    (await openSetting('Sets')).getByRole('switch', {
      name: 'Allow rainbow builds',
      checked: true,
    })
  ).toBeTruthy()
})

it('enables W-Engine filters with optimization and preserves the selected options', async () => {
  await openOptimize()
  await openSetting('W-Engine')
  const optimize = screen.getByRole('switch', {
    name: 'Optimize W-Engine',
    checked: false,
  })
  const levels = () => screen.queryByRole('slider', { name: /W-Engine level/ })
  expect(levels()).toBeNull()
  expect(screen.getByText(/uses the equipped W-Engine/i)).toBeTruthy()
  fireEvent.click(optimize)
  expect(optimize.getAttribute('aria-checked')).toBe('true')
  for (const name of ['Minimum W-Engine level', 'Maximum W-Engine level']) {
    expect(screen.getByRole('textbox', { name })).toBeTruthy()
    expect(screen.getByRole('slider', { name })).toBeTruthy()
  }
  const maximum = screen.getByRole<HTMLInputElement>('textbox', {
    name: 'Maximum W-Engine level',
  })
  const upperBound = screen
    .getByRole('slider', { name: 'Maximum W-Engine level' })
    .getAttribute('aria-valuemax')
  fireEvent.change(maximum, {
    target: { value: String(Number(upperBound) + 1) },
  })
  fireEvent.blur(maximum)
  expect(maximum.value).toBe(upperBound)
  expect(
    screen.getByRole('button', { name: /^Stun,/, pressed: true })
  ).toBeTruthy()
  const attack = screen.getByRole('button', {
    name: /^Attack,/,
    pressed: false,
  })
  act(() => attack.focus())
  fireEvent.click(attack)
  expect(screen.getByRole('button', { name: /^Attack,/, pressed: true })).toBe(
    document.activeElement
  )
  await closeSetting()
  const equipped = () =>
    screen.getByRole('switch', { name: 'Use equipped W-Engines' })
  await openSetting('Keep gear of')
  expect(equipped().getAttribute('aria-checked')).toBe('false')
  fireEvent.click(equipped())
  expect(equipped().getAttribute('aria-checked')).toBe('true')
  await closeSetting()

  await openSetting('W-Engine')
  const search = () => screen.getByRole('switch', { name: 'Optimize W-Engine' })
  fireEvent.click(search())
  expect(levels()).toBeNull()
  fireEvent.click(search())
  expect(
    screen.getByRole('button', { name: /^Attack,/, pressed: true })
  ).toBeTruthy()
  await closeSetting()
  await openSetting('Keep gear of')
  expect(equipped().getAttribute('aria-checked')).toBe('true')
})

it('shows owned and conditional-active W-Engines until all sheets are requested', async () => {
  const { database } = setupAnby({ optWengine: true })
  database.wengines.new(initialWengine('DemaraBatteryMarkII'))
  // SteamOven.ts registers the stacks conditional even for a preview.
  database.teams.setConditional('Anby', 'SteamOven', 'stacks', 'Anby', null, 1)
  await renderOptimize(database)
  expect(settingRow('W-Engine').textContent).toContain('1 conditional on')
  const modal = await openSetting('W-Engine')
  await modal.findByText('Demara Battery Mark II')
  expect(modal.getByText('Steam Oven')).toBeTruthy()
  expect(modal.queryByText('Hellfire Gears')).toBeNull()
  fireEvent.click(modal.getByRole('button', { name: 'Show all W-Engines' }))
  await modal.findByText('Hellfire Gears')
  fireEvent.click(
    modal.getByRole('button', { name: 'Show relevant W-Engines' })
  )
  expect(modal.queryByText('Hellfire Gears')).toBeNull()
  expect(modal.getByText('Steam Oven')).toBeTruthy()
})

it('keeps W-Engine cards stable when eligibility is unchanged and updates counts for newly eligible copies', async () => {
  const renderCard = vi.fn()
  watchGearCards(renderCard)
  const { database, configId } = await openOptimize({ optWengine: true })
  renderCard.mockClear()
  await openSetting('W-Engine')
  await screen.findByText('Demara Battery Mark II')
  expect(renderCard).toHaveBeenCalled()
  renderCard.mockClear()
  act(() => {
    database.optConfigs.set(configId, { useEquippedWengine: true })
  })
  expect(renderCard).not.toHaveBeenCalled()
  act(() => {
    database.wengines.new(initialWengine('DemaraBatteryMarkII'))
  })
  expect(renderCard).toHaveBeenCalled()
  expect(
    screen.getByText('Demara Battery Mark II').closest('header')?.textContent
  ).toContain('2')
})

it('finds disc sets by name, also those without eligible discs', async () => {
  await openOptimize()
  const editor = await openSetting('Sets')
  const row = () => editor.getAllByRole('listitem').map((r) => r.textContent)
  expect(row().some((text) => text.includes('Branch & Blade'))).toBe(false)
  const search = screen.getByRole('searchbox', { name: 'Find a set' })
  fireEvent.change(search, { target: { value: 'branch' } })
  expect(row()).toEqual([expect.stringMatching(/^Branch & Blade Song0 discs/)])
  fireEvent.change(search, { target: { value: 'no such set' } })
  expect(screen.getByText('No set matches this name.')).toBeTruthy()
  fireEvent.change(search, { target: { value: '' } })
  expect(row().find((text) => text.startsWith('Bloodwing Nocturne'))).toContain(
    'none in slot'
  )
})

it('counts distinct slots and keeps active sets visible when a slot is lost', async () => {
  const { database } = setupAnby({ levelLow: 0 })
  // HakushinData c89ce79a, equipment/33200.json, Desc4
  const disc = { setKey: 'KingOfTheSummit' as const, substats: [] }
  for (const slot of ['1', '2', '3', '3'] as const)
    addDisc(database, slot, disc)
  await renderOptimize(database)
  const shortcut = { name: '0 disc conditionals on' }
  const warning = () =>
    within(settingRow('Set conditionals')).queryByRole('img')
  expect(screen.queryByRole('button', shortcut)).toBeNull()
  expect(warning()).toBeNull()
  let fourth: string
  await act(async () => {
    fourth = addDisc(database, '4', disc)
  })
  expect(warning()).toBeTruthy()
  // The note at the results opens the setting.
  await act(async () => {
    fireEvent.click(screen.getByRole('button', shortcut))
  })
  const dialog = within(
    screen.getByRole('dialog', { name: 'Set conditionals' })
  )
  const [toggle] = await dialog.findAllByRole('button', { pressed: false })
  await act(async () => {
    fireEvent.click(toggle)
  })
  await act(async () => {
    database.discs.remove(fourth)
  })
  expect(dialog.getByText('King of the Summit')).toBeTruthy()
  await act(async () => {
    fireEvent.click(dialog.getByRole('button', { name: 'Turn all off' }))
  })
  expect(dialog.queryByText('King of the Summit')).toBeNull()
})

it('sets the disc conditionals apart from the filters, renders only the changed card and turns all off', async () => {
  const renderCard = vi.fn()
  watchGearCards(renderCard)
  const { database } = await openOptimize({ levelLow: 0, useEquipped: true })
  const assumed = () =>
    screen.getByRole('button', { name: /disc conditionals? on$/ })
  const dialog = await openSetting('Set conditionals')
  fireEvent.click(await dialog.findByRole('button', { name: 'Show all sets' }))
  await dialog.findByRole('button', { name: 'Show relevant sets' })
  const off = dialog.getAllByRole('button', { pressed: false })
  renderCard.mockClear()
  await act(async () => {
    fireEvent.click(off[0])
  })
  expect(renderCard).not.toHaveBeenCalled()
  expect(database.teams.get('Anby')?.frames[0].conditionals).toHaveLength(1)
  const allOff = dialog.getByRole('button', { name: 'Turn all off' })
  await act(async () => {
    allOff.focus()
    fireEvent.click(allOff)
  })
  expect(database.teams.get('Anby')?.frames[0].conditionals).toEqual([])
  expect(document.activeElement).toBe(
    dialog.getByRole('button', { name: 'Show relevant sets' })
  )
  await closeSetting()
  act(() => {
    database.teams.setConditionals('Anby', [
      {
        sheet: 'KingOfTheSummit',
        condKey: 'launchExSpecialOrChain',
        src: 'Anby',
        dst: null,
        condValue: 1,
      },
    ])
  })
  expect(assumed().textContent).toBe('1 disc conditional on')
  expect(settingText('Set conditionals')).toBe(
    'Set conditionals 1 conditional on'
  )
})

it('warns before a search without set rules gets huge, and offers the 4p + 2p layout', async () => {
  const { database, configId } = await openOptimize({ levelLow: 0 })
  const add = (count: number) => {
    for (const slotKey of allDiscSlotKeys)
      for (let i = 0; i < count; i++)
        addDisc(database, slotKey, {
          setKey: 'AstralVoice',
          level: 15,
          // No slot has PEN as its main stat, which would make the disc invalid.
          substats: [{ key: 'pen', upgrades: 1 }],
        })
  }
  const warning = () => screen.queryByText(/combinations, because rainbow/)
  act(() => {
    database.optConfigs.set(configId, { allowRainbow: true, optWengine: true })
  })
  expect(warning()).toBeNull()
  act(() => add(110))
  expect(warning()).toBeTruthy()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Search 4p + 2p only' }))
  })
  expect(database.optConfigs.get(configId)?.allowRainbow).toBe(false)
  expect(warning()).toBeNull()
  expect(document.activeElement).toBe(
    screen.getByRole('region', { name: 'Search controls' })
  )
})

it('starts a new Agent on the discs the game recommends, and marks them even when not allowed', async () => {
  const { database, configId } = setupAnby({})
  database.optConfigs.remove(configId)
  database.teams.set('Anby', (team) => ({
    teammates: team.teammates.map((t) => ({ ...t, optConfigId: undefined })),
  }))
  await renderOptimize(database)
  await openSetting('Sets')
  expect(screen.getByText('In-game recommendation')).toBeTruthy()
  expect(
    screen.getByText(
      '4p · King of the Summit, Shockstar Disco, Swing Jazz, or Thunder Metal'
    )
  ).toBeTruthy()
  // The last two have the 2-piece effect of Swing Jazz.
  expect(
    screen.getByText(
      '2p · King of the Summit, Shockstar Disco, Swing Jazz, Thunder Metal, Bloodwing Nocturne, or Moonlight Lullaby'
    )
  ).toBeTruthy()
  const marked = () =>
    screen
      .getAllByRole('listitem')
      .filter((row) => row.textContent.includes('Recommended'))
  expect(marked()).toHaveLength(4)
  for (const set of ['Bloodwing Nocturne', 'Moonlight Lullaby']) {
    const rule = (pieces: number, pressed: boolean) =>
      screen.getByRole('button', { name: `Allow ${pieces}p ${set}`, pressed })
    expect(rule(2, true).closest('li')?.textContent).not.toContain(
      'Recommended'
    )
    expect(rule(4, false)).toBeTruthy()
  }
  fireEvent.click(
    screen.getByRole('button', { name: 'Allow 2p Moonlight Lullaby' })
  )
  expect(
    screen.getByText(
      '2p · King of the Summit, Shockstar Disco, Swing Jazz, Thunder Metal, or Bloodwing Nocturne'
    )
  ).toBeTruthy()

  await closeSetting()
  await openSetting('Main stats')
  const impact = 'Slot 6 main stat Impact% Recommended'
  expect(
    screen.getByRole('button', { name: impact, pressed: true })
  ).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'Slot 6 main stat HP%', pressed: false })
  ).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: impact }))
  expect(
    screen.getByRole('button', { name: impact, pressed: false })
  ).toBeTruthy()
  await closeSetting()
  await openSetting('Sets')
  fireEvent.click(screen.getByRole('button', { name: 'Reset 2p' }))
  fireEvent.click(screen.getByRole('button', { name: 'Reset 4p' }))
  expect(screen.getByText('4p · Any set')).toBeTruthy()
  expect(marked()).toHaveLength(4)
})

it('keeps saved disc sets, and restores the ones a new Agent starts with', async () => {
  const { sets } = getRecommendedDiscs('Anby')
  const { database, configId } = setupAnby({
    ...defaultOptConfig('Anby'),
    setFilter2: sets,
  })
  await renderOptimize(database)
  const filters = () => database.optConfigs.get(configId)
  const restore = () =>
    screen.queryByRole('button', { name: 'Reset gear filters' })
  expect(filters()?.setFilter2).toEqual(sets)
  expect(
    within(settingRow('Sets')).getByText('2p, 4 sets allowed')
  ).toBeTruthy()

  fireEvent.click(restore()!)
  expect(filters()).toMatchObject(defaultOptConfig('Anby'))
  expect(
    within(settingRow('Sets')).getByText('2p, 6 sets allowed')
  ).toBeTruthy()
  expect(
    within(settingRow('Sets')).getByText('4p, 4 sets allowed')
  ).toBeTruthy()
  expect(restore()).toBeNull()

  // The order in which sets were chosen makes no difference.
  await openSetting('Sets')
  const swingJazz = screen.getByRole('button', { name: 'Allow 2p Swing Jazz' })
  fireEvent.click(swingJazz)
  expect(restore()).toBeTruthy()
  fireEvent.click(swingJazz)
  expect(restore()).toBeNull()
})

it('allows alternative disc sets and clears choices independently', async () => {
  await openOptimize()
  await openSetting('Sets')
  expect(screen.getByRole('heading', { name: 'Sets' })).toBeTruthy()
  expect(screen.getByText('2p · Any set')).toBeTruthy()
  expect(screen.getByText('4p · Any set')).toBeTruthy()
  const first = screen.getByRole('button', { name: 'Allow 4p Astral Voice' })
  const second = screen.getByRole('button', {
    name: 'Allow 4p Bloodwing Nocturne',
  })
  expect(first.getAttribute('aria-pressed')).toBe('false')
  expect(second.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(first)
  expect(screen.getByText('4p · Astral Voice')).toBeTruthy()
  expect(screen.getByText('2p · Any set')).toBeTruthy()
  expect(first.getAttribute('aria-pressed')).toBe('true')
  expect(second.getAttribute('aria-pressed')).toBe('false')
  const pair = screen.getByRole('button', {
    name: 'Allow 2p Bloodwing Nocturne',
  })
  fireEvent.click(pair)
  fireEvent.click(second)
  expect(
    screen.getByText('4p · Astral Voice or Bloodwing Nocturne')
  ).toBeTruthy()
  expect(first.getAttribute('aria-pressed')).toBe('true')
  expect(second.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(first)
  expect(screen.getByText('4p · Bloodwing Nocturne')).toBeTruthy()
  fireEvent.click(second)
  expect(screen.getByText('4p · Any set')).toBeTruthy()
  expect(pair.getAttribute('aria-pressed')).toBe('true')

  fireEvent.click(first)
  const resetPair = screen.getByRole('button', { name: 'Reset 2p' })
  await act(async () => resetPair.focus())
  await act(async () => {
    fireEvent.click(resetPair)
  })
  expect(document.activeElement).toBe(screen.getByText('2p · Any set'))
  expect(first.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(pair)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Reset 4p' }))
  })
  expect(document.activeElement).toBe(screen.getByText('4p · Any set'))
  expect(first.getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByText('2p · Bloodwing Nocturne')).toBeTruthy()
})

it('keeps a chosen disc set with no eligible discs visible in relevant sets', async () => {
  await openOptimize()
  await openSetting('Sets')
  const name = 'Allow 2p Branch & Blade Song'
  expect(screen.queryByRole('button', { name })).toBeNull()
  const toggle = screen.getByRole('button', { name: 'Show all sets' })
  act(() => toggle.focus())
  fireEvent.click(toggle)
  expect(screen.getByRole('button', { name: 'Show relevant sets' })).toBe(
    toggle
  )
  const choice = await screen.findByRole('button', { name, pressed: false })
  expect(document.activeElement).toBe(toggle)
  fireEvent.click(choice)
  fireEvent.click(screen.getByRole('button', { name: 'Show relevant sets' }))
  expect(screen.getByText('2p · Branch & Blade Song')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name, pressed: true }))
  expect(screen.getByText('2p · Any set')).toBeTruthy()
  expect(screen.queryByRole('button', { name })).toBeNull()
})

it('reopens saved disc set rules and searches only the allowed combinations', async () => {
  const { database, view } = await openOptimize({
    optWengine: true,
    useEquipped: true,
  })
  act(() => targetTurboVolt(database))
  const search = () => {
    fireEvent.click(optimizeButton())
  }
  await openSetting('Sets')
  fireEvent.click(screen.getByRole('button', { name: 'Allow 4p Astral Voice' }))
  fireEvent.click(screen.getByRole('button', { name: 'Allow 2p Astral Voice' }))
  view.unmount()

  await renderOptimize(new ZzzDatabase(1, database.storage))
  await openSetting('Sets')
  expect(
    screen.getByRole('button', { name: 'Allow 4p Astral Voice', pressed: true })
  ).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'Allow 2p Astral Voice', pressed: true })
  ).toBeTruthy()
  search()
  expect(await screen.findByText(/no builds match/i)).toBeTruthy()

  // The only available layout has Astral Voice in slots 1–4 and Bloodwing in 5–6.
  await openSetting('Sets')
  fireEvent.click(
    screen.getByRole('button', { name: 'Allow 2p Bloodwing Nocturne' })
  )
  search()
  expect(await screen.findByText(/Best Result:/)).toBeTruthy()
})

it('removes only the requested set rule from the message about no builds', async () => {
  const { database } = await openOptimize({
    optWengine: true,
    useEquipped: true,
    setFilter2: ['BloodwingNocturne'],
    setFilter4: ['ChaoticMetal'],
  })
  act(() => targetTurboVolt(database))
  fireEvent.click(optimizeButton())
  expect(await screen.findByText(/no builds match/i)).toBeTruthy()
  // The message at the results opens the setting.
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Adjust disc filters' }))
  })
  fireEvent.click(screen.getByRole('button', { name: 'Reset 4p' }))
  expect(screen.queryByText(/no builds match/i)).toBeNull()
  expect(settingRow('Sets').textContent).not.toContain('Chaotic Metal')
  expect(settingRow('Sets').textContent).toContain('2p Bloodwing Nocturne')
  fireEvent.click(optimizeButton())
  expect(await screen.findByText(/Best Result:/)).toBeTruthy()
})

it('reopens saved disc filters with only the chosen restrictions cleared', async () => {
  const { database, view } = await openOptimize({
    levelLow: 10,
    slot4: ['atk_'],
    slot5: ['hp_'],
    setFilter2: ['AstralVoice', 'BloodwingNocturne'],
  })
  const text = settingText
  expect(text('Main stats')).toContain('Slot 4 ATK%Slot 5 HP%')
  const mainStats = await openSetting('Main stats')
  fireEvent.click(
    within(
      mainStats.getByRole('group', { name: 'Slot 4 main stat' })
    ).getByRole('button', { name: 'All' })
  )
  expect(
    mainStats.getByLabelText('Eligible discs by slot').textContent
  ).toContain('Disc 41')
  await closeSetting()
  fireEvent.click(
    (await openSetting('Disc levels')).getByRole('button', {
      name: 'Any level',
    })
  )
  view.unmount()
  await renderOptimize(new ZzzDatabase(1, database.storage))
  expect(text('Main stats')).toContain('Slot 4 AnySlot 5 HP%')
  expect(text('Disc levels')).toContain('Any level')
  expect(
    (await openSetting('Disc levels'))
      .getByRole('slider', { name: 'Minimum disc level' })
      .getAttribute('aria-valuenow')
  ).toBe('0')
  expect(text('Sets')).toContain('2p Astral Voice or Bloodwing Nocturne')
  fireEvent.click(
    (await openSetting('Sets')).getByRole('button', { name: /reset 2p/i })
  )
  await closeSetting()
  expect(text('Sets')).toBe('Sets Any sets')
  expect(text('Main stats')).toContain('Slot 4 AnySlot 5 HP%')
})

it('resets W-Engine filters to the Agent’s defaults without turning W-Engine search off', async () => {
  const { database, configId } = await openOptimize({
    optWengine: true,
    wlevelLow: 60,
    wEngineTypes: ['stun'],
    slot4: ['atk_'],
  })
  const text = () => settingText('W-Engine')
  expect(text()).toContain('Stun · Lv. 60')
  const editor = await openSetting('W-Engine')
  const restore = () =>
    editor.queryByRole('button', { name: 'Restore defaults' })
  // Only the disc filters differ from the defaults here.
  expect(restore()).toBeNull()

  // The only one in use brings the others back.
  fireEvent.click(editor.getByRole('button', { name: /^Stun,/, pressed: true }))
  fireEvent.click(editor.getByRole('button', { name: 'Any level' }))
  expect(database.optConfigs.get(configId)).toMatchObject({
    wlevelLow: 0,
    wlevelHigh: 60,
    wEngineTypes: [...allSpecialtyKeys],
  })
  expect(text()).not.toMatch(/Stun|Lv\./)
  fireEvent.click(restore()!)
  expect(document.activeElement).not.toBe(document.body)
  expect(database.optConfigs.get(configId)).toMatchObject({
    optWengine: true,
    wlevelLow: 60,
    wlevelHigh: 60,
    wEngineTypes: ['stun'],
    slot4: ['atk_'],
  })
  expect(text()).toContain('Stun · Lv. 60')
})

it('resets one editor or all gear filters and undoes only what changed', async () => {
  const { database, configId } = await openOptimize({
    ...defaultOptConfig('Anby'),
    allowRainbow: true,
    slot4: ['atk_'],
    useEquipped: true,
  })
  const config = () => database.optConfigs.get(configId)
  const { allowRainbow, slot4, useEquipped } = defaultOptConfig('Anby')
  const editor = await openSetting('Sets')
  fireEvent.click(editor.getByRole('button', { name: 'Restore defaults' }))
  expect(config()).toMatchObject({
    allowRainbow,
    slot4: ['atk_'],
    useEquipped: true,
  })
  expect(editor.queryByRole('button', { name: 'Restore defaults' })).toBeNull()
  await closeSetting()
  const all = screen.getByRole('button', { name: 'Reset gear filters' })
  await act(async () => {
    all.focus()
    fireEvent.click(all)
  })
  expect(config()).toMatchObject({ allowRainbow, slot4, useEquipped })
  expect(
    screen.queryByRole('button', { name: 'Reset gear filters' })
  ).toBeNull()
  const undo = screen.getByRole('button', { name: 'Undo gear filter reset' })
  expect(document.activeElement).toBe(undo)
  act(() => {
    database.optConfigs.set(configId, { maxBuildsToShow: 10, optWengine: true })
  })
  fireEvent.click(undo)
  expect(config()).toMatchObject({
    allowRainbow,
    slot4: ['atk_'],
    useEquipped: true,
    maxBuildsToShow: 10,
    optWengine: true,
  })
  expect(document.activeElement).toBe(all)
  fireEvent.click(all)
  act(() => {
    database.optConfigs.set(configId, { levelLow: 0 })
  })
  expect(
    screen.queryByRole('button', { name: 'Undo gear filter reset' })
  ).toBeNull()
  expect(config()).toMatchObject({
    levelLow: 0,
    maxBuildsToShow: 10,
    optWengine: true,
  })
})

it('leaves W-Engine rules out of the row while W-Engines aren’t searched', async () => {
  const { database } = await openOptimize({
    wlevelLow: 20,
    wEngineTypes: ['attack'],
  })
  act(() => targetTurboVolt(database))
  const text = () => settingText('W-Engine')
  expect(text()).toBe('W-Engine Equipped one')
  const start = optimizeButton()
  const editor = await openSetting('W-Engine')
  fireEvent.click(editor.getByRole('switch', { name: 'Optimize W-Engine' }))
  expect(text()).toContain('0 to choose from')
  expect(text()).toContain('Attack · Lv. 20 to 60')
  fireEvent.click(editor.getByRole('button', { name: /^Attack,/ }))
  expect(text()).toContain('1 to choose from')
  expect(text()).not.toContain('Attack')
  // Billy wears the only disc of slot 6.
  expect(start.disabled).toBe(true)
  await closeSetting()
  fireEvent.click(
    (await openSetting('Keep gear of')).getByRole('switch', {
      name: 'Use equipped discs',
    })
  )
  expect(start.disabled).toBe(false)
})

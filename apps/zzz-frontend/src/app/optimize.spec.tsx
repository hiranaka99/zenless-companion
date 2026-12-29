import { readFileSync } from 'node:fs'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { getContrastRatio } from '@zenless-companion/common/ui'
import { objKeyMap } from '@zenless-companion/common/util'
import { allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import {
  getTeamTarget,
  importZOOD,
  initialWengine,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import {
  closeSetting,
  openBuildsTab,
  openOptimize,
  openSetting,
  openSetupRow,
  renderOptimize,
  settingRow,
  setupAnby,
  setupRemielle,
  targetTurboVolt,
} from './optimizeTestUtils'
import { watchElements } from './watchElements'

vi.mock('react/jsx-dev-runtime', async (original) =>
  (await import('./watchElements.js')).watchedRuntime(original)
)

afterEach(() => vi.unstubAllGlobals())

/** The rows of the Agent's setup, in reading order */
const setupRows = () =>
  [...document.querySelectorAll('[id^="opt-section-"]')].map(({ id }) =>
    id.replace('opt-section-', '')
  )

it('clears both legacy and squad teammate toggles in one team update', async () => {
  const { database } = setupAnby({})
  const { teams } = database
  database.chars.getOrCreate('Sunna')
  teams.setTeammate('Anby', 'Sunna', 0)
  for (const dst of ['Anby', null] as const)
    teams.setConditional(
      'Anby',
      'Sunna',
      'angelicChordination',
      'Sunna',
      dst,
      1
    )
  await renderOptimize(database, false)
  const toggle = await openSetupRow('teammates').findByRole('button', {
    name: /Angelic Chord-ination/,
  })
  const changes: unknown[] = []
  teams.follow('Anby', () =>
    changes.push(teams.get('Anby')!.frames[0].conditionals)
  )
  fireEvent.click(toggle)
  expect(changes).toEqual([[]])
  fireEvent.click(screen.getByRole('button', { name: /Angelic Chord-ination/ }))
  expect(changes[1]).toEqual([
    {
      sheet: 'Sunna',
      condKey: 'angelicChordination',
      src: 'Sunna',
      dst: null,
      condValue: 1,
    },
  ])
})

it('edits Emberburst counts and damage, then resets only the panel in one update', async () => {
  const { database } = setupAnby({})
  const key = 'Sunbringer'
  database.chars.getOrCreate(key)
  database.teams.getOrCreate(key)
  database.dbMeta.set({ optCharKey: key })
  for (const name of ['maimInstances', 'teammateMaimDmg'])
    database.teams.setConditional(key, key, name, key, null, 1)
  database.teams.setConditional(key, 'enemy', 'isStunned', key, null, 1)
  database.teams.setConditional(key, key, 'eternalDay', key, null, 1)
  await renderOptimize(database, false)
  // Its row is only there for Sunbringer.
  expect(setupRows()).toEqual([
    'teammates',
    'enemyStats',
    'Conditionals',
    'bonusStats',
    'anomaly',
    'emberburst',
    'eq',
    'charSheet',
  ])
  const panel = openSetupRow('emberburst')
  const reset = await panel.findByRole<HTMLButtonElement>('button', {
    name: 'Reset',
  })
  const maim = within(panel.getByRole('region', { name: 'Maim' }))
  const count = maim.getByLabelText<HTMLInputElement>(
    "Sunbringer's Maim triggers"
  )
  const damage = maim.getByLabelText<HTMLInputElement>(
    'Maim DMG dealt by teammates'
  )
  const fewer = maim.getByRole<HTMLButtonElement>('button', {
    name: 'One use fewer',
    description: "Sunbringer's Maim triggers",
  })
  expect(fewer.tabIndex).toBe(-1)
  fireEvent.keyDown(count, { key: 'ArrowDown' })
  expect(count.value).toBe('0')
  expect(fewer.disabled).toBe(true)
  fireEvent.keyDown(count, { key: 'ArrowUp' })
  expect(count.value).toBe('1')
  fireEvent.click(maim.getByRole('button', { name: 'One more use' }))
  expect(count.value).toBe('2')
  fireEvent.click(fewer)
  expect(count.value).toBe('1')
  fireEvent.change(damage, { target: { value: '12.5' } })
  fireEvent.blur(damage)
  expect(database.teams.get(key)!.frames[0].conditionals).toContainEqual(
    expect.objectContaining({ condKey: 'teammateMaimDmg', condValue: 12.5 })
  )
  fireEvent.keyDown(damage, { key: 'ArrowUp' })
  expect(damage.value).toBe('12.5')
  const saved: string[][] = []
  database.teams.follow(key, () =>
    saved.push(
      database.teams.get(key)!.frames[0].conditionals.map((c) => c.condKey)
    )
  )
  fireEvent.click(reset)
  expect(saved).toEqual([['isStunned', 'eternalDay']])
  expect(reset.disabled).toBe(true)
  expect(count.value).toBe('0')
  expect(damage.value).toBe('0')
})

it('prioritizes the active Agent portrait on Setup', async () => {
  const { database } = setupAnby({})
  const { container } = await renderOptimize(database, false)
  const portrait = container.querySelector('img[fetchpriority="high"]')
  expect(portrait?.getAttribute('loading')).toBe('eager')
  expect(portrait?.getAttribute('src')).toContain('/Anby/full.png')
})

it('groups the settings and the Mechanics under consecutive heading levels', async () => {
  const { database } = setupAnby({})
  await renderOptimize(database, false)
  expect(screen.getByRole('heading', { level: 1, name: 'Anby' })).toBeTruthy()
  expect(setupRows()).toEqual([
    'teammates',
    'enemyStats',
    'Conditionals',
    'bonusStats',
    'anomaly',
    'eq',
    'charSheet',
  ])
  for (const [key, name] of [
    ['teammates', 'Squad'],
    ['enemyStats', 'Enemy'],
    ['eq', 'Gear'],
    ['charSheet', 'Mechanics'],
  ] as const)
    expect(
      openSetupRow(key)
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent)
    ).toEqual([name])
  const mechanics = openSetupRow('charSheet')
  expect(
    mechanics.getByRole('heading', { level: 3, name: 'Basic Attack' })
  ).toBeTruthy()
  expect(
    mechanics.getByRole('heading', {
      level: 4,
      name: 'Basic Attack: Turbo Volt',
    })
  ).toBeTruthy()
  for (const level of [5, 6]) {
    expect(
      screen.queryAllByRole('heading', { level }).map((h) => h.textContent)
    ).toEqual([])
  }
})

it('keeps equipped stats out of the heading list and nests equipment effects under Conditionals', async () => {
  const { database } = setupRemielle()
  await renderOptimize(database, false)
  expect(openSetupRow('eq').getAllByRole('heading')).toHaveLength(1)
  const effects = openSetupRow('Conditionals')
  expect(
    effects.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
  ).toContain('Ode of Resurrected Wings')
  expect(
    screen.queryAllByRole('heading', { level: 6 }).map((h) => h.textContent)
  ).toEqual([])
})

it('opens the selected empty Drive Disc slot and leaves the set summary informational', async () => {
  const { database } = setupAnby({})
  await renderOptimize(database, false)
  const equipment = openSetupRow('eq')
  expect(equipment.getByText('No Active Sets')).toBeTruthy()
  expect(equipment.queryByRole('button', { name: /No Active Sets/ })).toBeNull()
  fireEvent.click(
    equipment.getByRole('button', { name: /Drive Disc slot 4.*Equip/ })
  )
  const dialog = await screen.findByRole('dialog', {
    name: 'Choose a Drive Disc for slot 4',
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(dialog.isConnected).toBe(false))
  // Back to the gear, not to the page.
  expect(screen.getByRole('dialog', { name: 'Gear' })).toBeTruthy()
})

it('equips a W-Engine from the empty Setup tile', async () => {
  const { database } = setupAnby({})
  database.wengines.new(initialWengine('DemaraBatteryMarkII'))
  await renderOptimize(database, false)
  const equipment = openSetupRow('eq')
  fireEvent.click(
    equipment.getByRole('button', { name: /No W-Engine equipped.*Equip/ })
  )
  const dialog = await screen.findByRole('dialog', { name: 'Swap W-Engine' })
  fireEvent.click(within(dialog).getByText('Demara Battery Mark II'))
  expect(
    await equipment.findByRole('img', { name: 'Demara Battery Mark II' })
  ).toBeTruthy()
  await waitFor(() => expect(dialog.isConnected).toBe(false))
  expect(screen.getByRole('dialog', { name: 'Gear' })).toBeTruthy()
})

it('keeps focus and other builds usable while inspecting an unloaded W-Engine without equipping it', async () => {
  const { database, configId } = await openOptimize()
  const discIds = objKeyMap(
    allDiscSlotKeys,
    (slot) => database.discs.values.find((disc) => disc.slotKey === slot)!.id
  )
  act(() => {
    const wengineId = database.wengines.new(initialWengine('SteamOven'))
    database.optConfigs.newOrSetGeneratedBuildList(configId, {
      buildDate: 1,
      builds: [
        { value: 42, discIds, wengineId },
        { value: 41, discIds, wengineId: database.wengines.values[0].id },
      ],
    })
  })
  const assignments = () =>
    [...database.discs.values, ...database.wengines.values].map(
      ({ id, location }) => [id, location]
    )
  const before = assignments()
  const first = screen.getByRole('button', {
    name: 'Compare stats for the best result',
    expanded: false,
  })
  const second = screen.getByRole('button', { name: 'Expand build 2' })
  act(() => first.focus())
  fireEvent.click(first)
  expect(
    screen.getByRole('button', {
      name: 'Compare stats for the best result',
      expanded: true,
    })
  ).toBe(first)
  expect(document.activeElement).toBe(first)
  const details = screen.getByRole('region', { name: 'Best Result details' })
  expect(within(details).getByRole('status').textContent).toMatch(/loading/i)
  expect(screen.getByRole('button', { name: 'Expand build 2' })).toBe(second)
  fireEvent.click(second)
  expect(
    screen.getByRole('button', { name: 'Collapse build 2', expanded: true })
  ).toBe(second)
  expect(details.isConnected).toBe(false)
  expect(screen.getByRole('heading', { name: 'Build 2' })).toBeTruthy()
  fireEvent.click(second)
  const compareAgain = screen.getByRole('button', {
    name: 'Compare stats for the best result',
  })
  act(() => compareAgain.focus())
  fireEvent.click(compareAgain)
  const reopened = screen.getByRole('region', { name: 'Best Result details' })
  await within(reopened).findByRole('img', { name: 'Steam Oven' })
  expect(within(reopened).queryByRole('status')).toBeNull()
  expect(document.activeElement).toBe(compareAgain)
  expect(assignments()).toEqual(before)
  fireEvent.click(compareAgain)
  expect(
    screen.queryByRole('region', { name: 'Best Result details' })
  ).toBeNull()
  expect(
    screen.getByRole('button', {
      name: 'Compare stats for the best result',
      expanded: false,
    })
  ).toBe(compareAgain)
  expect(document.activeElement).toBe(compareAgain)
  expect(assignments()).toEqual(before)
})

function saveRemielleBuild({
  database,
  atkDisc,
}: ReturnType<typeof setupRemielle>) {
  const { equippedDiscs, equippedWengine } = database.chars.get('Remielle')!
  database.optConfigs.newOrSetGeneratedBuildList(database.optConfigs.keys[0], {
    buildDate: 1,
    builds: [
      {
        value: 42,
        discIds: { ...equippedDiscs, '1': atkDisc },
        wengineId: equippedWengine,
      },
    ],
  })
}

it('shows only changed stats alongside equipment before the full calculation sheet', async () => {
  const setup = setupRemielle()
  const { database } = setup
  database.teams.setTeammate('Remielle', null, 1)
  saveRemielleBuild(setup)
  await renderOptimize(database)
  fireEvent.click(
    screen.getByRole('button', { name: 'Compare stats for the best result' })
  )
  const details = within(
    screen.getByRole('region', { name: 'Best Result details' })
  )
  const changes = within(
    await details.findByRole('list', { name: 'Changed stats vs equipped' })
  )
  expect(changes.getByText('Final ATK')).toBeTruthy()
  expect(changes.getByText('Final DEF')).toBeTruthy()
  expect(changes.queryByText('Final HP')).toBeNull()
  expect(
    details.getAllByRole('img', { name: 'Disc Piece Image' })
  ).toHaveLength(allDiscSlotKeys.length)
  expect(details.queryByText('Stats')).toBeNull()
  const sheet = details.getByRole('button', {
    name: 'Full calculation sheet for the best result',
    expanded: false,
  })
  fireEvent.click(sheet)
  expect(sheet.getAttribute('aria-expanded')).toBe('true')
  expect(details.getByText('Stats')).toBeTruthy()
  expect(details.getByText('Final HP')).toBeTruthy()
  expect(
    details.getByText('Luminize (Assist: Flower & Feather Dance)')
  ).toBeTruthy()
  fireEvent.click(sheet)
  expect(details.queryByText('Stats')).toBeNull()
  expect(changes.getByText('Final ATK')).toBeTruthy()
})

it('resumes expanded stats with the active database’s gear and squad', async () => {
  const first = setupRemielle()
  saveRemielleBuild(first)
  const second = setupRemielle()
  saveRemielleBuild(second)
  second.database.teams.setTeammate('Remielle', null, 1)
  second.database.discs.set(second.atkDisc, { location: 'Remielle' })
  const view = await renderOptimize(first.database)
  fireEvent.click(
    screen.getByRole('button', { name: 'Compare stats for the best result' })
  )
  const details = () =>
    within(screen.getByRole('region', { name: 'Best Result details' }))
  const comparison = { name: 'Changed stats vs equipped' }
  const original = (await details().findByRole('list', comparison)).textContent
  expect(original).toMatch(/Final ATK.*→/)
  fireEvent.click(
    details().getByRole('button', { name: /Full calculation sheet/ })
  )
  const hit = 'Luminize (Assist: Flower & Feather Dance)'
  expect(details().queryByText(hit)).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  await screen.findByRole('tab', { name: 'Setup', selected: true })
  view.switchDatabase(second.database)
  await openBuildsTab(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  expect(details().getByText('No stat changes vs equipped')).toBeTruthy()
  expect(details().getByText(hit)).toBeTruthy()
  view.switchDatabase(first.database)
  expect(details().getByRole('list', comparison).textContent).toBe(original)
  expect(details().queryByText(hit)).toBeNull()
})

it('keeps the search settings idle while an Agent is picked, the target changes or edits are hidden', async () => {
  const { database, configId } = setupAnby({})
  const rendered = vi.fn()
  // The row of the W-Engine reads the search settings and creates this.
  watchElements((_, { setting }) => {
    if (setting === 'wengine') rendered()
  })
  onTestFinished(() => watchElements(() => {}))
  await renderOptimize(database)
  expect(rendered).toHaveBeenCalled()
  rendered.mockClear()
  fireEvent.click(screen.getByRole('button', { name: 'Change Agent' }))
  const dialog = await screen.findByRole('dialog', { name: 'Select Agent' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(dialog.isConnected).toBe(false))
  expect(rendered).not.toHaveBeenCalled()
  act(() => targetTurboVolt(database))
  expect(rendered).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  await screen.findByRole('tab', { name: 'Setup', selected: true })
  rendered.mockClear()
  act(() => {
    database.optConfigs.set(configId, { optWengine: true })
  })
  expect(rendered).not.toHaveBeenCalled()
  await openBuildsTab(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  expect(settingRow('W-Engine').textContent).toContain('0 to choose from')
  expect(
    (await openSetting('W-Engine')).getByRole('switch', {
      name: 'Optimize W-Engine',
      checked: true,
    })
  ).toBeTruthy()
  await closeSetting()
})

it('keeps the selected tab readable when switching from Setup to Builds', async () => {
  const { database } = setupAnby({})
  await renderOptimize(database, false)
  // There is no Tailwind here, so take the colors that the classes name.
  const styles = readFileSync('src/styles.css', 'utf8')
  const color = (element: Element, name: RegExp) => {
    const token = element.className.match(name)![1]
    return styles.match(new RegExp(`--${token}: (#[0-9a-f]{6});`))![1]
  }
  const selectedContrast = () => {
    const tab = screen.getByRole('tab', { selected: true })
    expect(tab.dataset.state).toBe('active')
    return getContrastRatio(
      color(tab, /(?:^| )data-\[state=active\]:text-([a-z-]+)/),
      color(tab.closest('.sticky')!, /(?:^| )bg-([a-z-]+)/)
    )
  }
  expect(selectedContrast()).toBeGreaterThanOrEqual(4.5)
  await openBuildsTab(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  expect(selectedContrast()).toBeGreaterThanOrEqual(4.5)
})

it('keeps an open editor and what is typed in it when the window gets wide', async () => {
  let wide = false
  const listeners = new Set<() => void>()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: wide && query.includes('min-width'),
    addEventListener: (_: string, listener: () => void) =>
      listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) =>
      listeners.delete(listener),
  }))
  const { database } = setupAnby({})
  await renderOptimize(database, false)
  const defense =
    openSetupRow('enemyStats').getByLabelText<HTMLInputElement>('Enemy DEF')
  fireEvent.change(defense, { target: { value: '700' } })
  for (const next of [true, false]) {
    await act(async () => {
      wide = next
      for (const listener of [...listeners]) listener()
      await vi.dynamicImportSettled()
    })
    expect(screen.queryAllByRole('tab')).toHaveLength(next ? 0 : 2)
    expect(screen.getByLabelText('Enemy DEF')).toBe(defense)
    expect(defense.value).toBe('700')
  }
})

it('names what a search assumes and opens the control of each part', async () => {
  const { database } = await openOptimize()
  const part = (name: string | RegExp) =>
    within(screen.getByRole('group', { name: 'Search assumes' })).getByRole(
      'button',
      { name }
    )
  fireEvent.click(part('Hit mode: Average'))
  expect(await screen.findByRole('menu', { name: /Hit mode/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Crit Hit' }))
  expect(part('Hit mode: Crit Hit')).toBeTruthy()
  expect(part('0 Setup conditionals on')).toBeTruthy()
  act(() => {
    database.teams.setConditionals('Anby', [
      {
        sheet: 'enemy',
        condKey: 'isStunned',
        src: 'Anby',
        dst: null,
        condValue: 1,
      },
    ])
  })
  await act(async () => {
    fireEvent.click(part('Enemy stunned'))
  })
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('dialog', { name: 'Enemy' })
    )
  )
})

it('shows the value of the target on Setup and what the last edit did to it', async () => {
  const { database } = setupAnby({})
  targetTurboVolt(database)
  await renderOptimize(database, false)
  const tile = screen.getByRole('group', { name: 'Target with equipped gear' })
  expect(tile.textContent).toMatch(/Turbo Volt.*\d+(\.\d+)?DMG$/)
  const stun = (condValue: number) =>
    act(() => {
      database.teams.setConditionals('Anby', [
        {
          sheet: 'enemy',
          condKey: 'isStunned',
          src: 'Anby',
          dst: null,
          condValue,
        },
      ])
    })
  stun(1)
  expect(tile.textContent).toMatch(/DMG\+50(\.0)?% since the last change$/)
  stun(0)
  expect(tile.textContent).toMatch(/DMG-33\.3% since the last change$/)
  act(() => {
    database.teams.setTargetHit('Anby', {
      sheet: 'stat',
      name: 'atk',
      dim: 'final',
    })
  })
  expect(tile.textContent).toMatch(/ATK/)
  expect(tile.textContent).not.toMatch(/since the last change/)
})

it('adds and clears the attribute of a stat target without changing the target', async () => {
  const { database } = setupAnby({})
  const target = { sheet: 'stat', name: 'dmg_', dim: 'final' } as const
  database.teams.setTargetHit('Anby', target)
  await renderOptimize(database, false)
  const ref = () => getTeamTarget(database.teams.get('Anby')!).hits[0].ref
  const choose = (from: string, to: string) => {
    fireEvent.click(
      screen.getByRole('button', { name: `Hit 1 attribute: ${from}` })
    )
    fireEvent.click(screen.getByRole('menuitemradio', { name: to }))
  }
  choose('No attribute', 'Fire')
  expect(ref()).toEqual({ ...target, attribute: 'fire' })
  choose('Fire', 'No attribute')
  expect(ref()).toEqual(target)
})

it('updates damage when enemy DEF and stun settings change', async () => {
  const { database } = setupAnby({})
  targetTurboVolt(database)
  await renderOptimize(database, false)
  const enemy = openSetupRow('enemyStats')
  const tile = screen.getByRole('group', { name: 'Target with equipped gear' })
  const edit = (label: string, value: string) => {
    const field = enemy.getByLabelText<HTMLInputElement>(label)
    fireEvent.change(field, { target: { value } })
    fireEvent.blur(field)
  }
  // At a Level Factor of 794, that is a DEF Multiplier of 1/4, then 1/2.
  edit('Enemy DEF', '2382')
  edit('Enemy DEF', '794')
  expect(tile.textContent).toMatch(/DMG\+100(\.0)?% since the last change$/)
  fireEvent.click(enemy.getByRole('button', { name: /Enemy is Stunned/ }))
  expect(tile.textContent).toMatch(/DMG\+50(\.0)?% since the last change$/)
  edit('Enemy Stun DMG Multiplier', '300')
  expect(tile.textContent).toMatch(/DMG\+100(\.0)?% since the last change$/)
})

it.each([
  ['Daze RES', 'dazeRes_', 'dazeBuildup'],
  ['Anomaly Buildup RES', 'anomBuildupRes_', 'anomBuildup'],
] as const)(
  'sets the enemy’s %s per Attribute and keeps it',
  async (label, q, dim) => {
    const { database } = setupAnby({})
    database.teams.setTargetHit('Anby', {
      sheet: 'Anby',
      name: 'EXSpecialAttackLightningBolt_0',
      dim,
    })
    const view = await renderOptimize(database, false)
    const enemy = () => openSetupRow('enemyStats')
    const addStat = () => {
      fireEvent.click(enemy().getByRole('button', { name: 'Add enemy stat' }))
      fireEvent.click(screen.getByRole('menuitem', { name: `Enemy ${label}%` }))
    }
    const chooseAttribute = (name: string) => {
      fireEvent.click(
        enemy().getByRole('button', {
          name: `Enemy ${label} attribute: No attribute`,
        })
      )
      fireEvent.click(screen.getByRole('menuitemradio', { name }))
    }
    const change = () =>
      screen
        .getByRole('group', { name: 'Target with equipped gear' })
        .textContent.match(/[+-][\d.]+%(?= since the last change$)/)?.[0]
    addStat()
    // Lightning Bolt is Electric, so Fire RES leaves it alone.
    chooseAttribute('Fire')
    const fireField = () =>
      enemy().getByLabelText<HTMLInputElement>(`Fire ${label}%`)
    fireEvent.change(fireField(), { target: { value: '20' } })
    fireEvent.blur(fireField())
    expect(change()).toBeUndefined()
    fireEvent.click(enemy().getByRole('button', { name: 'Remove Fire RES' }))
    addStat()
    chooseAttribute('Electric')
    const electricField = () =>
      enemy().getByLabelText<HTMLInputElement>(`Electric ${label}%`)
    fireEvent.change(electricField(), { target: { value: '20' } })
    fireEvent.blur(electricField())
    expect(change()).toMatch(/^-20(\.0)?%$/)
    const rows = [{ tag: { q, attribute: 'electric' }, value: 20 }]
    view.unmount()

    const reopened = new ZzzDatabase(1, database.storage)
    expect(
      getTeamTarget(reopened.teams.get('Anby')!).settings.enemyStats
    ).toEqual(rows)
    const uploaded = new ZzzDatabase(1, createTestSandboxStorage())
    importZOOD(
      uploaded,
      JSON.parse(JSON.stringify(reopened.exportZOOD())),
      true,
      true
    )
    expect(
      getTeamTarget(uploaded.teams.get('Anby')!).settings.enemyStats
    ).toEqual(rows)
    await renderOptimize(reopened, false)
    expect(electricField().value).toBe('20')
    fireEvent.click(
      enemy().getByRole('button', { name: 'Remove Electric RES' })
    )
    addStat()
    const allAttrField =
      enemy().getByPlaceholderText<HTMLInputElement>('Stat Value')
    fireEvent.change(allAttrField, { target: { value: '20' } })
    fireEvent.blur(allAttrField)
    expect(
      getTeamTarget(reopened.teams.get('Anby')!).settings.enemyStats
    ).toEqual([{ tag: { q }, value: 20 }])
  }
)

it('adds no Agent to the roster of an outdated tab, which refuses the teammate too', async () => {
  // A tab stays outdated until a reload, so give this one its own modules.
  vi.resetModules()
  const tab = await import('./optimizeTestUtils.js')
  const { database } = tab.setupAnby({})
  await tab.renderOptimize(database, false)
  onTestFinished(() => localStorage.clear())
  localStorage.setItem('zzz_db_ver', '10')
  fireEvent.click(
    tab
      .openSetupRow('teammates')
      .getByRole('button', { name: 'Add First Teammate' })
  )
  const dialog = await screen.findByRole('dialog', { name: 'Select Agent' })
  fireEvent.click(await within(dialog).findByText('Nicole'))
  await waitFor(() => expect(dialog.isConnected).toBe(false))
  expect(database.isCurrent()).toBe(false)
  expect(database.teams.get('Anby')?.teammates).toHaveLength(1)
  expect(database.chars.keys).toEqual(['Anby'])
})

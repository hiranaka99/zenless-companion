import { act, fireEvent, screen, within } from '@testing-library/react'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import { allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import { initialWengine } from '@zenless-companion/zzz/db'
import { defaultWorkerCount } from '@zenless-companion/zzz/ui/components'
import type { FunctionComponent } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { stubReload } from '../../../../tools/testing/stubReload'
import { addDisc } from './gearTestUtils'
import {
  equipName,
  openBuildsTab,
  openMenu,
  openSetting,
  openSetupRow,
  renderOptimize,
  setupAnby,
  switchAgent,
  targetTurboVolt,
} from './optimizeTestUtils'

const { renderSetting } = vi.hoisted(() => ({ renderSetting: vi.fn() }))
vi.mock(
  '../../../../libs/zzz/page-optimize/src/SettingRow',
  async (
    load: () => Promise<Record<'SettingRow', FunctionComponent<object>>>
  ) => {
    const original = await load()
    return {
      ...original,
      SettingRow: (props: object) => {
        renderSetting()
        return original.SettingRow(props)
      },
    }
  }
)

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

function setCores(cores: number | undefined) {
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(cores!)
}

async function openSearch(cores: number, openBuilds = true) {
  setCores(cores)
  const { database, configId } = setupAnby({ optWengine: true })
  targetTurboVolt(database)
  database.wengines.new(initialWengine('DemaraBatteryMarkII'))
  for (const slotKey of allDiscSlotKeys) {
    for (const setKey of ['AstralVoice', 'BloodwingNocturne'] as const) {
      addDisc(database, slotKey, {
        setKey,
        level: 15,
        substats: [
          { key: 'atk_', upgrades: 2 },
          { key: 'def_', upgrades: 2 },
          { key: 'crit_', upgrades: 2 },
          { key: 'crit_dmg_', upgrades: 2 },
        ],
      })
    }
  }
  const view = await renderOptimize(database, openBuilds)
  const discIds = (set: 'AstralVoice' | 'BloodwingNocturne') =>
    allDiscSlotKeys.map(
      (slot) =>
        database.discs.values.find(
          (d) => d.slotKey === slot && d.setKey === set
        )!.id
    )
  const buildIds = [
    database.wengines.values[0].id,
    ...discIds('AstralVoice').slice(0, 4),
    ...discIds('BloodwingNocturne').slice(4),
  ]
  return { database, configId, discIds, buildIds, ...view }
}

it.each([
  [1, 1],
  [4, 3],
  [64, 8],
  [undefined, 2],
])('chooses a default worker limit for %s logical cores', (cores, expected) => {
  setCores(cores)
  expect(defaultWorkerCount()).toBe(expected)
})

class BrowserWorker {
  terminate = vi.fn()
  numWorkers?: number
  numOfBuilds?: number
  stopped = false
  postMessage(request: {
    ty?: string
    numWorkers: number
    numOfBuilds: number
  }) {
    if (request.ty === 'stop') {
      this.stopped = true
      return
    }
    this.numWorkers = request.numWorkers
    this.numOfBuilds = request.numOfBuilds
  }
  onmessage?: (event: MessageEvent) => void
  onerror?: (event: Event) => void

  fail() {
    this.onmessage?.(
      new MessageEvent('message', {
        data: { ty: 'err', msg: 'worker calculation error' },
      })
    )
  }

  failLoad() {
    this.onerror?.(new Event('error'))
  }

  failChildLoad() {
    this.onmessage?.(
      new MessageEvent('message', {
        data: { ty: 'err', msg: 'Worker failed to load', load: true },
      })
    )
  }

  report(
    total: number,
    builds: { ids: string[]; value: number }[] = [],
    { best, computed = builds.length ? total : 0 } = {} as {
      best?: number
      computed?: number
    }
  ) {
    this.onmessage?.(
      new MessageEvent('message', {
        data: {
          ty: 'progress',
          total,
          computed,
          remaining: total - computed,
          skipped: 0,
          failed: 0,
          best,
        },
      })
    )
    if (builds.length)
      this.onmessage?.(
        new MessageEvent('message', { data: { ty: 'result', builds } })
      )
  }
}

function stubWorker() {
  const Worker = vi.fn(BrowserWorker)
  vi.stubGlobal('Worker', Worker)
  return Worker
}

function click(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
}

/** For what follows a cold sheet import, which can outlast the default 1 s on
 * a busy machine. The page stays hidden until then. */
const afterSheets = <T,>(check: () => T) => vi.waitFor(check, 10000)

async function afterPaint() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(32)
    // A cold search also waits for eligible W-Engine formulas before dispatch.
    await vi.dynamicImportSettled()
  })
}

async function startSearch() {
  const Worker = stubWorker()
  vi.useFakeTimers()
  click(/^optimize$/i)
  await afterPaint()
  return Worker
}

it('marks the fewest swaps among exact ties without changing the order', async () => {
  const { database, discIds, buildIds } = await openSearch(1)
  const worn = discIds('BloodwingNocturne')[0]
  act(() => {
    database.discs.set(worn, { location: 'Anby' })
  })
  const Worker = await startSearch()
  await act(async () => {
    Worker.mock.instances[0].report(30, [
      { ids: buildIds, value: 12345 },
      { ids: [buildIds[0], worn, ...buildIds.slice(2)], value: 12345 },
    ])
  })
  expect(screen.getByRole('group', { name: 'Build 2' }).textContent).toContain(
    'Fewest swaps'
  )
  expect(
    screen.getByRole('group', { name: 'Best Result' }).textContent
  ).not.toContain('Fewest swaps')
})

it('distinguishes equipment in collapsed builds tied at displayed precision', async () => {
  const { database, configId, discIds } = await openSearch(1)
  const engine = database.wengines.values[0].id
  const astral = discIds('AstralVoice')
  const bloodwing = discIds('BloodwingNocturne')
  await act(async () => {
    database.wengines.set(engine, { location: 'Anby' })
    for (const id of astral) database.discs.set(id, { location: 'Anby' })
    database.wengines.new(initialWengine('DemaraBatteryMarkII'))
  })
  await act(() => vi.dynamicImportSettled())
  const otherEngine = database.wengines.values[1].id
  const Worker = await startSearch()
  await act(async () => {
    const worker = Worker.mock.instances[0]
    worker.report(60)
    worker.report(60, [
      {
        ids: [otherEngine, ...astral.slice(0, 4), ...bloodwing.slice(4)],
        value: 12345.4,
      },
      {
        ids: [engine, ...bloodwing.slice(0, 2), ...astral.slice(2)],
        value: 12345.1,
      },
    ])
  })
  const first = screen.getByRole('group', { name: 'Best Result' })
  expect(first.textContent).toContain('DMG 12,345')
  const panel = () => screen.getByRole('group', { name: /^Selected build ·/ })
  expect(panel().textContent).toContain('Demara Battery Mark II')
  expect(panel().textContent).toContain('4× Astral Voice (slots 1, 2, 3, 4)')
  expect(panel().textContent).toContain('2× Bloodwing Nocturne')
  const selected = within(
    within(panel()).getByRole('list', { name: 'Selected gear' })
  )
  expect(
    selected
      .getByRole('img', { name: 'Demara Battery Mark II' })
      .getAttribute('src')
  ).toBe(wengineThumbnail('DemaraBatteryMarkII'))
  const changes = selected
    .getAllByRole('listitem')
    .map((piece) => piece.textContent)
  expect(changes.map((text) => /Unequipped/.test(text))).toEqual([
    ...[true, false, false, false, false, true, true],
  ])
  const second = screen.getByRole('group', { name: 'Build 2' })
  // The same sets in different slots still produce the same two icons.
  for (const row of [first, second]) {
    const sets = within(row).getByRole('list', { name: 'Sets' })
    expect(
      within(sets)
        .getAllByRole('img')
        .map((icon) => icon.getAttribute('alt'))
    ).toEqual(['4p set · Astral Voice', '2p set · Bloodwing Nocturne'])
    expect(sets.textContent).not.toContain('Changed set')
  }
  expect(within(second).getAllByRole('img')).toHaveLength(2)
  fireEvent.click(
    within(second).getByRole('img', { name: '4p set · Astral Voice' })
  )
  expect(
    screen.queryByRole('group', { name: 'Selected build · Best Result' })
  ).toBeNull()
  expect(
    within(panel()).getByRole('list', { name: 'Selected gear' })
  ).toBeTruthy()
  expect(panel().textContent).toContain('4× Astral Voice (slots 3, 4, 5, 6)')
  expect(panel().textContent).toContain('Demara Battery Mark II')
  click(/^collapse build 2$/i)
  expect(second.textContent).toContain('2 changes to equip')
  expect(second.textContent).toContain('DMG 12,345')
  expect(first.textContent).toContain('Tied with build 2 after rounding')
  expect(screen.queryByText('Fewest swaps')).toBeNull()
  expect(second.textContent).toContain(
    'Tied with the best result after rounding'
  )
  expect(first.textContent).toMatch(/\+[\d.,]+% vs equipped/)
  expect(second.textContent).toMatch(/\+[\d.,]+% vs equipped/)

  act(() => {
    database.optConfigs.set(configId, { setFilter4: ['AstralVoice'] })
  })
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  expect(screen.queryByText(/your gear:/i)).toBeNull()
  const [saved] = database.generatedBuildList.values
  expect(saved).toMatchObject({
    target: {
      sheet: 'Anby',
      name: 'BasicAttackTurboVolt_0',
      dim: 'standardDmg',
    },
    targetLabel: expect.stringMatching(/Turbo Volt.*1st-Hit/),
  })
  const run = () => screen.getByText(/previous search/i).textContent
  // Only the filters changed, which the results don't have.
  const date = new Date(saved.buildDate).toLocaleString()
  expect(run()).toContain(`From a previous search: ${date}.`)
  for (const row of [first, second])
    expect(row.textContent).toContain('DMG 12,345')
  act(() => {
    database.teams.setTargetHit('Anby', {
      sheet: 'stat',
      name: 'pen',
      dim: 'final',
    })
  })
  expect(first.textContent).toContain('DMG 12,345')
  expect(run()).toMatch(/Turbo Volt.* · DMG · /)
  expect(run()).toContain(date)
  expect(first.textContent).not.toMatch(/PEN|your gear/i)
  expect(first.querySelector('[data-slot="vs-equipped"]')?.textContent).toBe(
    '—'
  )
})

it('keeps the collapsed build score without a percentage when equipped PEN is zero', async () => {
  const { database, buildIds: ids } = await openSearch(1)
  act(() => {
    database.teams.setTargetHit('Anby', {
      sheet: 'stat',
      name: 'pen',
      dim: 'final',
    })
  })
  const Worker = await startSearch()
  await act(async () => {
    const worker = Worker.mock.instances[0]
    worker.report(30)
    worker.report(30, [{ ids, value: 42 }])
  })
  const row = screen.getByRole('group', { name: 'Best Result' })
  const score = row.querySelector('[data-slot="build-score"]')!
  expect(score.textContent).toContain('PEN 42')
  expect(score.textContent).toContain('Your gear: 0')
  expect(score.textContent).not.toMatch(/[\d.]%|NaN|∞|Tied/)
  act(() => targetTurboVolt(database))
  expect(screen.getByText(/previous search: PEN · Final/)).toBeTruthy()
  expect(score.textContent).toContain('PEN 42')
  expect(score.textContent).not.toMatch(/Turbo Volt|DMG|vs equipped|your gear/i)
})

it('shows empty inventory shortcuts on Setup and before the filters on the results tab', async () => {
  const { database } = setupAnby({})
  targetTurboVolt(database)
  await renderOptimize(database, false)
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Optimize' }).disabled
  ).toBe(true)
  expect(screen.getByRole('link', { name: 'W-Engine inventory' })).toBeTruthy()
  expect(
    screen.getByRole('link', { name: 'Drive Disc inventory' })
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  const inventory = await screen.findByRole('link', {
    name: 'W-Engine inventory',
  })
  const requirements = inventory.closest('[role="status"]')!
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Optimize' }).disabled
  ).toBe(true)
  const filters = screen.getByRole('region', { name: 'Search controls' })
  expect(
    requirements.compareDocumentPosition(filters) &
      Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
})

it('moves focus from Optimize to the result, but never from another control', async () => {
  const { buildIds: ids } = await openSearch(1)
  const button = screen.getByRole('button', { name: 'Optimize' })
  act(() => button.focus())
  const Worker = await startSearch()
  const finish = () =>
    act(async () => Worker.mock.instances[0].report(30, [{ ids, value: 42 }]))
  await finish()
  const heading = screen.getByRole('heading', {
    name: 'Best match for these filters',
  })
  expect(document.activeElement).toBe(heading.parentElement)
  expect(document.activeElement?.querySelector('button')).toBe(
    screen.getByRole('button', { name: 'Search details' })
  )
  expect(screen.getByRole('button', { name: 'Run again' })).toBe(button)
  fireEvent.click(button)
  await afterPaint()
  const sets = screen.getByRole('button', { name: /^Sets / })
  act(() => sets.focus())
  await finish()
  expect(document.activeElement).toBe(sets)
})

it('defers search controls until first visit and keeps a running search across Setup visits', async () => {
  const { database } = await openSearch(1, false)
  expect(screen.queryByRole('region', { name: 'Search controls' })).toBeNull()
  const builds = screen.getByRole('tab', { name: 'Optimize & Builds' })
  await openBuildsTab(builds)
  const Worker = stubWorker()
  vi.useFakeTimers()
  click(/^optimize$/i)
  expect(
    screen.getByRole('progressbar', { name: 'Preparing search' })
  ).toBeTruthy()
  await afterPaint()
  const worker = Worker.mock.instances[0]
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  act(() => worker.report(30))
  expect(worker.terminate).not.toHaveBeenCalled()
  fireEvent.click(builds)
  expect(
    screen.getByRole('progressbar', { name: 'Search progress' })
  ).toBeTruthy()
  click(/^cancel$/i)
  await afterPaint()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(/no builds match/i)).toBeNull()
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Optimize' }).disabled
  ).toBe(false)
  expect(screen.queryByText(/builds? found/i)).toBeNull()

  // The hidden panel still hears about edits while a search is running.
  click(/^optimize$/i)
  await afterPaint()
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  act(() => {
    database.teams.set('Anby', { enemyDef: 500 })
  })
  expect(Worker.mock.instances[1].terminate).toHaveBeenCalledOnce()
  expect(screen.getByRole('alert').textContent).toMatch(
    /stopped because the setup changed/
  )
})

it('ends a running search but keeps the open tab when the player switches Agents', async () => {
  const { database } = await openSearch(1)
  database.chars.getOrCreate('Nicole')
  database.teams.getOrCreate('Nicole')
  const Worker = await startSearch()
  vi.useRealTimers()
  const [worker] = Worker.mock.instances
  act(() => worker.report(30))
  expect(worker.terminate).not.toHaveBeenCalled()
  await switchAgent('Anby', 'Nicole')
  await afterSheets(() => expect(worker.terminate).toHaveBeenCalledOnce())
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(screen.getByRole('tab', { selected: true }).textContent).toMatch(
    /Optimize & Builds/
  )
})

it('starts from Setup with the keyboard, keeps focus and says why an edit stopped the search', async () => {
  const { database, configId, unmount } = await openSearch(1, false)
  const Worker = stubWorker()
  const start = screen.getByRole('button', { name: 'Optimize' })
  act(() => start.focus())
  vi.useFakeTimers()
  fireEvent.keyDown(start, { key: 'Enter', ctrlKey: true })
  // The first visit imports the Optimize panel, which then runs the search
  await act(() => vi.dynamicImportSettled())
  await afterPaint()
  await afterSheets(() => expect(Worker).toHaveBeenCalledOnce())
  expect(screen.getByRole('tab', { selected: true }).textContent).toMatch(
    /Optimize & Builds/
  )
  expect(screen.getByRole('button', { name: 'Cancel' })).toBe(
    document.activeElement
  )
  const [worker] = Worker.mock.instances
  act(() => worker.report(30))
  act(() => {
    database.optConfigs.set(configId, { setFilter4: ['AstralVoice'] })
  })
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(screen.getByRole('alert').textContent).toMatch(
    /stopped because the disc filters changed/
  )
  click(/^restart$/i)
  await afterPaint()
  await vi.waitFor(() => expect(Worker).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('alert')).toBeNull()
  unmount()
  expect(Worker.mock.instances[1].terminate).toHaveBeenCalledOnce()
})

it('keeps searching while newly equipped gear loads its sheet, and says that a new teammate stopped it', async () => {
  const { database } = await openSearch(1)
  let engine = ''
  act(() => {
    engine = database.wengines.new(initialWengine('SteamOven'))
  })
  const Worker = stubWorker()
  vi.useFakeTimers()
  click(/^optimize$/i)
  // The solver loads the sheet of this W-Engine too.
  await afterSheets(() => expect(Worker).toHaveBeenCalledOnce())
  const [worker] = Worker.mock.instances
  act(() => worker.report(30))
  // Both hide the whole page until the sheets they need are there.
  await act(async () => {
    database.wengines.set(engine, { location: 'Anby' })
  })
  // The page has a progress bar of its own while it loads.
  await afterSheets(() =>
    screen.getByRole('progressbar', { name: 'Search progress' })
  )
  expect(worker.terminate).not.toHaveBeenCalled()
  await act(async () => {
    database.chars.getOrCreate('Nicole')
    database.teams.setTeammate('Anby', 'Nicole', 0)
  })
  await afterSheets(() => screen.getByRole('alert'))
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(screen.getByRole('alert').textContent).toMatch(
    /stopped because the setup changed/
  )
})

it('starts from a number field with the value that is on screen', async () => {
  const { database, configId } = await openSearch(1)
  act(() => {
    database.optConfigs.set(configId, {
      statFilters: [
        {
          tag: { q: 'atk', qt: 'final' },
          isMax: false,
          disabled: false,
          value: 1,
        },
      ],
    })
  })
  await openSetting('Limits')
  const Worker = stubWorker()
  vi.useFakeTimers()
  const field = screen.getByRole<HTMLInputElement>('textbox', {
    name: 'Minimum ATK',
  })
  act(() => field.focus())
  fireEvent.change(field, { target: { value: '25' } })
  // `fireEvent` would render the edit first, which a browser doesn't do.
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false)
  field.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })
  )
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await afterPaint()
  expect(database.optConfigs.get(configId)?.statFilters[0].value).toBe(25)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(Worker).toHaveBeenCalledOnce()
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  expect(field.matches(':focus')).toBe(true)
})

it('stops a search early with its best builds and says that better ones may exist', async () => {
  const { database, buildIds } = await openSearch(1)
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
  const Worker = await startSearch()
  const [worker] = Worker.mock.instances
  act(() => worker.report(4e12))
  expect(screen.queryByRole('button', { name: /^stop/i })).toBeNull()
  act(() => worker.report(4e12, [], { best: 1234, computed: 1e12 }))
  expect(screen.getByText(/Best so far/).textContent).toBe('Best so far: 1,234')
  expect(screen.getByText(/Checked or ruled out/).textContent).toMatch(
    /^Checked or ruled out 25% of 4T combinations/
  )
  click(/^stop and keep best$/i)
  expect(worker.stopped).toBe(true)
  expect(document.activeElement).toBe(
    screen.getByRole('region', { name: 'Search controls' })
  )
  await act(async () =>
    worker.onmessage?.(
      new MessageEvent('message', {
        data: { ty: 'result', builds: [{ ids: buildIds, value: 1234 }] },
      })
    )
  )
  expect(screen.getByText('1 build found')).toBeTruthy()
  expect(
    screen.getByRole('heading', { name: 'Best found so far' })
  ).toBeTruthy()
  expect(screen.getByText(/better builds may exist/)).toBeTruthy()
  await act(() => vi.dynamicImportSettled())
  // The search had no set conditional on, so the build may be underrated.
  const row = screen.getByRole('group', { name: 'Best Result' })
  const idleSet = within(row).getByRole('button', {
    name: 'Astral Voice 4p conditionals were off',
  })
  expect(
    idleSet.compareDocumentPosition(
      within(row).getByRole('button', { name: equipName(1) })
    ) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
  fireEvent.click(idleSet)
  // The set opens directly on the selected result.
  await afterPaint()
  expect(screen.getByRole('dialog', { name: 'Conditionals' })).toBeTruthy()
  fireEvent.keyDown(document, { key: 'Escape' })
  await afterPaint()
  fireEvent.click(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  await afterPaint()
  expect(row.textContent).toMatch(/CRIT Rate[\d.]+%CRIT DMG[\d.]+%ATK\d+/)
  act(() => {
    database.teams.setTargetSettings('Anby', { critMode: 'crit' })
  })
  const run = () => screen.getByText(/previous search/i).textContent
  expect(run()).toMatch(
    /search: Hit mode: Average · [\d/]+, .*\. Optimize again/
  )
  expect(screen.getByText(/better builds may exist/)).toBeTruthy()
  // The next search already does what the text would ask for.
  click(/^optimize$/i)
  await afterPaint()
  expect(run()).not.toMatch(/Optimize again/)
})

it('marks results as from a previous search once the enemy’s DEF changes', async () => {
  const { buildIds } = await openSearch(1)
  const Worker = await startSearch()
  await act(async () =>
    Worker.mock.instances[0].report(60, [{ ids: buildIds, value: 2000 }])
  )
  expect(screen.getByText('1 build found')).toBeTruthy()
  expect(screen.queryByText(/previous search/i)).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  const def = openSetupRow('enemyStats').getByLabelText('DEF')
  fireEvent.change(def, { target: { value: '500' } })
  fireEvent.blur(def)
  fireEvent.click(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Previous results' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Optimize' })).toBeTruthy()
})

it('keeps results current after equipping one, and compares builds with a pinned one', async () => {
  const { database, discIds, buildIds } = await openSearch(1)
  const [engine] = buildIds
  const Worker = await startSearch()
  await act(async () =>
    Worker.mock.instances[0].report(60, [
      { ids: buildIds, value: 2000 },
      { ids: [engine, ...discIds('AstralVoice')], value: 1000 },
    ])
  )
  const second = screen.getByRole('group', { name: 'Build 2' })
  const equipped = () =>
    second.querySelector('[data-slot="vs-equipped"]')?.textContent
  const initial = equipped()
  expect(initial).toMatch(/% vs equipped/)
  expect(screen.queryByText('vs best')).toBeNull()
  click(/^expand build 2$/i)
  click(/^use as baseline \(build 2\)$/i)
  click(/^collapse build 2$/i)
  expect(screen.getByText(/comparing with build 2/i)).toBeTruthy()
  expect(screen.queryByRole('group', { name: /^Selected build/ })).toBeNull()
  expect(
    screen.getByRole('group', { name: 'Best Result' }).textContent
  ).toMatch(/\+100(\.0)?% vs build 2/)
  click(/^expand the best result$/i)
  expect(
    screen.getByRole('group', { name: 'Selected build · Best Result' })
      .textContent
  ).toContain('Changed slots: 5, 6')
  expect(screen.queryByText(/your gear:/i)).toBeNull()
  expect(equipped()).toBe(initial)
  click(/^compare with equipped$/i)

  click(/^expand build 2$/i)
  click(equipName(2))
  await afterPaint()
  expect(screen.getByText(/Equipped build 2 on Anby/)).toBeTruthy()
  expect(database.chars.get('Anby')?.equippedWengine).toBe(engine)
  expect(screen.queryByText(/previous search/i)).toBeNull()
  expect(screen.getByText('2 builds found')).toBeTruthy()
  click(/^undo build 2 on Anby$/i)
  await afterPaint()
  expect(database.chars.get('Anby')?.equippedWengine).toBe('')
  expect(screen.queryByText(/previous search/i)).toBeNull()
  expect(second.textContent).toMatch(/vs equipped/)
  click(/^expand the best result$/i)
  expect(
    screen.getByRole('group', { name: 'Best Result' }).textContent
  ).toMatch(/\+[\d.,]+% vs equipped/)
})

it('updates progress without rendering the search settings again', async () => {
  await openSearch(1)
  const Worker = await startSearch()
  expect(renderSetting).toHaveBeenCalled()
  renderSetting.mockClear()
  act(() => Worker.mock.instances[0].report(30))
  expect(screen.getByRole('progressbar')).toBeTruthy()
  expect(renderSetting).not.toHaveBeenCalled()
})

it('keeps previous builds and search settings after an execution failure until Retry succeeds', async () => {
  const { database, configId, buildIds: ids } = await openSearch(4)
  const Worker = stubWorker()
  expect(screen.queryByRole('combobox', { name: 'Workers' })).toBeNull()
  await openSetting('Results')
  const workers = screen.getByRole('combobox', { name: 'Workers' })
  expect(workers.textContent).toBe('3 workers')
  openMenu(workers)
  fireEvent.click(screen.getByRole('option', { name: '1 worker' }))
  openMenu(screen.getByRole('combobox', { name: 'Build limit' }))
  fireEvent.click(screen.getByRole('option', { name: 'Up to 3 builds' }))
  act(() => {
    database.optConfigs.set(configId, { setFilter4: ['AstralVoice'] })
  })
  vi.useFakeTimers()
  click(/^optimize$/i)
  await afterPaint()
  await act(async () =>
    Worker.mock.instances[0].report(15, [{ ids, value: 42 }])
  )

  click(/^run again$/i)
  await afterPaint()
  expect(Worker.mock.instances).toHaveLength(1)
  const worker = Worker.mock.instances[0]
  expect(worker).toMatchObject({ numWorkers: 1, numOfBuilds: 3 })
  act(() => worker.report(15))
  expect(screen.getByRole('progressbar')).toBeTruthy()
  await act(async () => worker.fail())
  expect(screen.getByRole('alert').textContent).toMatch(
    /failed while calculating/i
  )
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(screen.queryByText(/no builds match/i)).toBeNull()
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  expect(database.generatedBuildList.values).toMatchObject([
    { builds: [{ value: 42 }] },
  ])
  expect(screen.getByRole('combobox', { name: 'Workers' }).textContent).toBe(
    '1 worker'
  )
  expect(
    screen.getByRole('combobox', { name: 'Build limit' }).textContent
  ).toBe('Up to 3 builds')
  expect(
    screen.getByRole('button', { name: /^Target .*Turbo Volt.*1st-Hit/ })
  ).toBeTruthy()
  expect(database.optConfigs.get(configId)?.setFilter4).toEqual(['AstralVoice'])

  click(/^retry$/i)
  await afterPaint()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  await act(async () =>
    Worker.mock.instances[1].report(15, [{ ids, value: 56 }])
  )
  expect(screen.queryByText(/previous search/i)).toBeNull()
  expect(database.generatedBuildList.values).toMatchObject([
    { builds: [{ value: 56 }] },
  ])
})

it('shows the details of a search that ruled out every build', async () => {
  const { database, configId } = await openSearch(4)
  act(() => {
    database.optConfigs.set(configId, {
      allowRainbow: true,
      statFilters: [
        {
          tag: { q: 'hp', qt: 'final' },
          isMax: false,
          disabled: false,
          value: 1_000_000,
        },
      ],
    })
  })
  vi.stubGlobal('Worker', SolverWorker)
  click(/^optimize$/i)
  await screen.findByText('0 builds found')
  expect(screen.queryByRole('progressbar')).toBeNull()
  const details = screen.getByRole('button', {
    name: 'Search details',
    expanded: false,
  })
  expect(screen.queryByText(/^Evaluated individually:/)).toBeNull()
  fireEvent.click(details)
  expect(details.getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByText(/^Evaluated individually:/).textContent).toBe(
    'Evaluated individually: 0'
  )
  expect(screen.getByText(/^Ruled out early:/).textContent).toBe(
    'Ruled out early: 64'
  )
  fireEvent.click(details)
  expect(screen.queryByText(/^Evaluated individually:/)).toBeNull()
})

it('reloads once when the search worker cannot load, then shows a reload message if it still fails', async () => {
  const { buildIds: ids } = await openSearch(1)
  const reload = stubReload()
  // First failure after a release reloads once without flashing an error.
  const Worker = await startSearch()
  expect(Worker).toHaveBeenCalledOnce()
  await act(async () => Worker.mock.instances[0].failLoad())
  expect(reload).toHaveBeenCalledOnce()
  expect(Worker.mock.instances[0].terminate).toHaveBeenCalledOnce()
  expect(screen.queryByRole('alert')).toBeNull()

  // If the browser never carries out the reload, settle to the error message.
  await act(() => vi.advanceTimersByTimeAsync(10_000))
  const alert = screen.getByRole('alert')
  expect(alert.textContent).toMatch(/could not be loaded/i)
  expect(screen.queryByRole('progressbar')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
  expect(reload).toHaveBeenCalledTimes(2)

  // A retry while the tab already tried reloading does not reload again, and
  // handles a child worker load error even after progress has started.
  click(/^retry$/i)
  await afterPaint()
  expect(Worker.mock.instances).toHaveLength(2)
  act(() => Worker.mock.instances[1].report(15))
  await act(async () => Worker.mock.instances[1].failChildLoad())
  expect(reload).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('alert').textContent).toMatch(/could not be loaded/i)
  expect(screen.queryByRole('progressbar')).toBeNull()

  // Once the worker can load again, Retry succeeds with a fresh worker.
  click(/^retry$/i)
  await afterPaint()
  expect(Worker.mock.instances).toHaveLength(3)
  await act(async () =>
    Worker.mock.instances[2].report(15, [{ ids, value: 42 }])
  )
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('1 build found')).toBeTruthy()
})

it('shows the load error without reloading when offline', async () => {
  await openSearch(1)
  const reload = stubReload()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const Worker = await startSearch()
  expect(Worker).toHaveBeenCalledOnce()
  await act(async () => Worker.mock.instances[0].failLoad())
  expect(reload).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toMatch(/could not be loaded/i)
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
})

it('distinguishes a lower filtered result from an improvement and reports the loss', async () => {
  const { buildIds } = await openSearch(1)
  const Worker = await startSearch()
  await act(async () =>
    Worker.mock.instances[0].report(30, [{ ids: buildIds, value: 1 }])
  )
  expect(
    screen.getByRole('heading', { name: 'Best match for these filters' })
  ).toBeTruthy()
  expect(screen.getByText(/^-[\d.]+% vs your gear/)).toBeTruthy()
  click(equipName(1))
  await afterPaint()
  expect(screen.getByText(/% lower/)).toBeTruthy()
})

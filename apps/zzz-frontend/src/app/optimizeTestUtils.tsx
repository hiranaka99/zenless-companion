import {
  act,
  fireEvent,
  type RenderResult,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { objKeyMap, valueString } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  allSkillKeys,
  type DiscSlotKey,
} from '@zenless-companion/zzz/consts'
import {
  initialWengine,
  type LiveSnapshot,
  type OptConfig,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import initial from '@zenless-companion/zzz/db/liveImport/examples/01-initial-connection.json'
import {
  DatabaseContext,
  LiveImportProvider,
  loadLiveImportClient,
} from '@zenless-companion/zzz/db-ui'
import { i18n as formulaI18n } from '@zenless-companion/zzz/i18n'
import PageOptimize from '@zenless-companion/zzz/page-optimize'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { createInstance } from 'i18next'
import { type ReactNode, Suspense } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { expect, onTestFinished, vi } from 'vitest'
import bangboo_Knightboo_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/bangboo_Knightboo_gen.json'
import bangboo_Snap_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/bangboo_Snap_gen.json'
import bangbooNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/bangbooNames_gen.json'
import char_Anby_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/char_Anby_gen.json'
import char_Aria_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/char_Aria_gen.json'
import char_Ellen_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/char_Ellen_gen.json'
import charNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/charNames_gen.json'
import discNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/discNames_gen.json'
import wengineNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/wengineNames_gen.json'
import bangboo_Knightboo from '../../../../libs/zzz/localization/assets/locales/en/bangboo_Knightboo.json'
import bangboo_Snap from '../../../../libs/zzz/localization/assets/locales/en/bangboo_Snap.json'
import char_Anby from '../../../../libs/zzz/localization/assets/locales/en/char_Anby.json'
import char_Aria from '../../../../libs/zzz/localization/assets/locales/en/char_Aria.json'
import char_Remielle from '../../../../libs/zzz/localization/assets/locales/en/char_Remielle.json'
import char_Sunbringer from '../../../../libs/zzz/localization/assets/locales/en/char_Sunbringer.json'
import char_Sunna from '../../../../libs/zzz/localization/assets/locales/en/char_Sunna.json'
import disc from '../../../../libs/zzz/localization/assets/locales/en/disc.json'
import disc_WhiteWaterBallad from '../../../../libs/zzz/localization/assets/locales/en/disc_WhiteWaterBallad.json'
import header from '../../../../libs/zzz/localization/assets/locales/en/header.json'
import page_characters from '../../../../libs/zzz/localization/assets/locales/en/page_characters.json'
import page_home from '../../../../libs/zzz/localization/assets/locales/en/page_home.json'
import page_optimize from '../../../../libs/zzz/localization/assets/locales/en/page_optimize.json'
import page_plan from '../../../../libs/zzz/localization/assets/locales/en/page_plan.json'
import page_wengine from '../../../../libs/zzz/localization/assets/locales/en/page_wengine.json'
import sheet from '../../../../libs/zzz/localization/assets/locales/en/sheet.json'
import ui from '../../../../libs/zzz/localization/assets/locales/en/ui.json'
import upgrades from '../../../../libs/zzz/localization/assets/locales/en/upgrades.json'
import wengine_CannonRotor from '../../../../libs/zzz/localization/assets/locales/en/wengine_CannonRotor.json'
import wengine_JoyauDore from '../../../../libs/zzz/localization/assets/locales/en/wengine_JoyauDore.json'
import wengine_OdeOfResurrectedWings from '../../../../libs/zzz/localization/assets/locales/en/wengine_OdeOfResurrectedWings.json'
import wengine_SteamOven from '../../../../libs/zzz/localization/assets/locales/en/wengine_SteamOven.json'
import whatWouldHelp from '../../../../libs/zzz/localization/assets/locales/en/whatWouldHelp.json'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'
import { addDisc, addSearchDiscs } from './gearTestUtils'

// Same squad and slot 1 comparison as the ordinary Luminize solver regression.
export function setupRemielle() {
  const storage = createTestSandboxStorage()
  const database = new ZzzDatabase(1, storage)
  const key = 'Remielle'
  database.dbMeta.set({ optCharKey: key })
  for (const member of [key, 'Jane', 'Yanagi'] as const)
    database.chars.getOrCreate(member)
  database.teams.getOrCreate(key)
  database.teams.setTeammate(key, 'Jane', 0)
  database.teams.setTeammate(key, 'Yanagi', 1)
  const configId = database.optConfigs.new({ levelLow: 0, maxBuildsToShow: 2 })
  database.teams.setTeammateOptConfigId(key, key, configId)
  database.wengines.new({
    ...initialWengine('OdeOfResurrectedWings'),
    location: key,
  })
  const addRemielleDisc = (slotKey: DiscSlotKey, stat: 'atk' | 'def' | 'pen') =>
    addDisc(database, slotKey, {
      setKey: slotKey === '5' || slotKey === '6' ? 'SwingJazz' : 'AstralVoice',
      substats: [
        { key: stat, upgrades: 1 },
        { key: 'crit_', upgrades: 1 },
        { key: 'crit_dmg_', upgrades: 1 },
      ],
      location: stat === 'atk' ? '' : key,
    })
  for (const slot of allDiscSlotKeys)
    addRemielleDisc(slot, slot === '1' ? 'def' : 'pen')
  return { database, storage, atkDisc: addRemielleDisc('1', 'atk') }
}

/** Skills that can still be leveled, which those of a new Agent can't. */
export const untrained = objKeyMap(allSkillKeys, () => 1)

export function setupAnby(filters: Partial<OptConfig>) {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  database.dbMeta.set({ optCharKey: 'Anby' })
  database.chars.getOrCreate('Anby')
  database.chars.set('Anby', untrained)
  database.teams.getOrCreate('Anby')
  const configId = database.optConfigs.new({
    wEngineTypes: ['stun'],
    ...filters,
  })
  database.teams.setTeammateOptConfigId('Anby', 'Anby', configId)
  return { database, configId }
}

export function targetTurboVolt(database: ZzzDatabase) {
  database.teams.setTargetHit('Anby', {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'standardDmg',
  })
}

/**
 * Links the inventory to a game with the same gear, until the test ends. After
 * `connect`, `sync` reports changes in the game the way ZZZ-Fetcher does.
 */
export async function linkGame(database: ZzzDatabase) {
  let socket: { onmessage?: (event: { data: string }) => void } & Pick<
    WebSocket,
    'onclose'
  >
  vi.stubGlobal('origin', 'http://localhost:4200')
  vi.stubGlobal(
    'WebSocket',
    class {
      onclose = null
      constructor() {
        socket = this
      }
      close() {}
    }
  )
  localStorage.setItem('zzzLiveImportEnabled', 'true')
  onTestFinished(() => localStorage.removeItem('zzzLiveImportEnabled'))
  await loadLiveImportClient()
  const login = initial.steps
    .filter(({ direction }) => direction === 'server_to_client')
    .map(({ message }) => message)
  const { agents, ...header } = initial.steps.at(-1)!.message as LiveSnapshot
  const rows = new Map<string, { id: string }>()
  for (const [i, id] of database.discs.keys.entries()) {
    // The game doesn't say when a disc was added.
    const { addedDate, ...disc } = database.discs.storedValue(id)!
    rows.set(id, { ...disc, id: `disc:${i + 1}` })
  }
  for (const [i, id] of database.wengines.keys.entries())
    rows.set(id, {
      ...database.wengines.storedValue(id),
      id: `wengine:${i + 1}`,
    })
  const ofType = (type: string) =>
    [...rows.values()].filter(({ id }) => id.startsWith(type))
  const snapshot = {
    ...header,
    agents: database.chars.keys.map((key) => ({
      ...agents[0],
      id: key,
      key,
      specialty: getCharacterMeta(key).specialty,
    })),
    discs: ofType('disc:'),
    wengines: ofType('wengine:'),
  }
  const review = database.liveImport.preview(snapshot, 'mirror')
  if (typeof review === 'string') throw Error(review)
  expect(await database.liveImport.apply(snapshot, review)).toBe('applied')
  let { seq } = snapshot
  const emit = (...messages: unknown[]) =>
    act(() => {
      for (const message of messages)
        socket.onmessage?.({ data: JSON.stringify(message) })
    })
  return {
    connect: () => emit(...login.slice(0, -1), snapshot),
    emit: (message: object) =>
      emit({ protocolVersion: 1, runId: header.runId, ...message }),
    disconnect: () =>
      act(() => socket.onclose?.call(null!, { code: 1006 } as CloseEvent)),
    /** Takes changes, or all of a new piece, by local ID. Null removes it. */
    sync(
      changes: Record<string, { id?: string; [field: string]: unknown } | null>
    ) {
      const { protocolVersion, runId, captureSession, account } = header
      const delta = {
        discs: { upsert: [] as object[], remove: [] as string[] },
        wengines: { upsert: [] as object[], remove: [] as string[] },
      }
      for (const [local, change] of Object.entries(changes)) {
        const row = { id: '', ...rows.get(local), ...change }
        const { upsert, remove } =
          delta[row.id.startsWith('disc:') ? 'discs' : 'wengines']
        if (change) {
          rows.set(local, row)
          upsert.push(row)
        } else {
          rows.delete(local)
          remove.push(row.id)
        }
      }
      emit({
        ...{ protocolVersion, runId, captureSession, account },
        type: 'delta',
        baseSeq: seq,
        seq: ++seq,
        ...delta,
      })
    },
  }
}

/** The target's current value, while there are no results */
export const targetNow = () =>
  Number(
    screen
      .getByRole('region', { name: 'Your gear now' })
      .querySelector('strong')!
      .textContent.replaceAll(',', '')
  )

/** The upgrade candidates are done. A busy machine can need more than the default second. */
export const upgradesChecked = (text: RegExp) =>
  screen.findByText(text, undefined, { timeout: 30000 })

/** The texts of the upgrade candidates, in order */
export const upgradeRows = () =>
  within(screen.getByRole('list', { name: 'Discs by average gain' }))
    .getAllByRole('listitem')
    .map((row) => row.textContent)

/** Opens or closes the **What would help** panel */
export const clickWhatWouldHelp = () =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'What would help' }))
  })

/** Waits until **What would help** has every number. */
export const changesTried = (count: number) =>
  screen.findByText(new RegExp(`^${count} changes? calculated`))

/** The texts of the changes in a group of **What would help**, in order. A row can have a list of its own. */
export const changeRows = (group: string) =>
  [...screen.getByRole('list', { name: group }).children].map((row) =>
    row.textContent.trim()
  )

/** The changes without a gain, which share the last row */
export const noGain = (group: string) =>
  changeRow(group, 'No gain:')
    ?.replace('No gain:', '')
    .split(',')
    .map((label) => label.trim()) ?? []

/** The one that starts with a label, if there is one */
export const changeRow = (group: string, label: string) =>
  changeRows(group).find((row) => row.startsWith(label))!

/** The providers of the app for a page with calculations, and its texts. */
export async function testApp() {
  // Keep the enemy host offline. A 404 also stops missing locale requests
  // from retrying against the next test's fetch mock in a shared worker.
  if (!vi.isMockFunction(globalThis.fetch))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 404 }))
    )
  const i18n = createInstance()
  // Ability hit parameters are looked up outside React by the formula labels.
  formulaI18n.addResourceBundle('en', 'char_Anby_gen', char_Anby_gen)
  formulaI18n.addResourceBundle('en', 'char_Aria_gen', char_Aria_gen)
  formulaI18n.addResourceBundle('en', 'char_Ellen_gen', char_Ellen_gen)
  await i18n.init({
    lng: 'en',
    interpolation: { escapeValue: false },
    resources: {
      en: {
        header,
        page_characters,
        page_home,
        page_plan,
        page_wengine,
        ui,
        upgrades,
        whatWouldHelp,
        page_optimize,
        disc,
        discNames_gen,
        wengineNames_gen,
        charNames_gen,
        bangbooNames_gen,
        bangboo_Knightboo_gen,
        bangboo_Snap_gen,
        char_Anby_gen,
        char_Aria_gen,
        char_Ellen_gen,
        char_Anby,
        char_Aria,
        char_Remielle,
        char_Sunbringer,
        char_Sunna,
        equipment: {
          wengine_SteamOven,
          bangboo_Knightboo,
          bangboo_Snap,
          disc_WhiteWaterBallad,
          wengine_CannonRotor,
          wengine_JoyauDore,
          wengine_OdeOfResurrectedWings,
        },
        sheet,
      },
    },
  })
  return (database: ZzzDatabase, page: ReactNode, address = '/') => (
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[address]}>
        <DatabaseContext.Provider value={testDatabaseContext(database)}>
          <LiveImportProvider>
            {/* As in the app, where a loading sheet hides the page. */}
            <Suspense fallback={null}>{page}</Suspense>
          </LiveImportProvider>
        </DatabaseContext.Provider>
      </MemoryRouter>
    </I18nextProvider>
  )
}

export async function renderOptimize(
  database: ZzzDatabase,
  openBuilds = true
): Promise<RenderResult & { switchDatabase: (next: ZzzDatabase) => void }> {
  const app = await testApp()
  const page = (database: ZzzDatabase) => app(database, <PageOptimize />)
  const view = render(page(database))
  // Cold team sheets can suspend the whole page beyond the default 1s wait.
  const builds = await screen.findByRole('tab', { name: 'Optimize & Builds' })
  if (openBuilds) await openBuildsTab(builds)
  return {
    ...view,
    switchDatabase: (next: ZzzDatabase) => view.rerender(page(next)),
  }
}

export async function openOptimize(filters: Partial<OptConfig> = {}) {
  vi.stubGlobal('Worker', SolverWorker)
  const { database, configId } = setupAnby(filters)
  addSearchDiscs(database, { '6': 'Billy' })
  database.wengines.new(initialWengine('DemaraBatteryMarkII'))
  const view = await renderOptimize(database, true)
  return { database, configId, view }
}

export const optimizeButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: /^optimize$/i })

/** A row of the search settings, by its label. It names what is in use. */
export const settingRow = (label: string) =>
  within(screen.getByRole('region', { name: 'Search controls' })).getByRole(
    'button',
    { name: new RegExp(`^${label}`) }
  )

/** What a row of the search settings says. */
export const settingText = (label: string) =>
  settingRow(label).textContent.replace(/\s+/g, ' ').trim()

/** A value as the results show it. */
export const groupedText = (value: number) =>
  valueString(value).replace(/\d+/, (whole) =>
    Number(whole).toLocaleString('en')
  )

/** Opens a row of the search settings, and returns its editor. */
export async function openSetting(label: string) {
  const row = settingRow(label)
  if (row.getAttribute('aria-expanded') === 'false')
    await act(async () => {
      fireEvent.click(row)
    })
  return within(
    screen.queryByRole('dialog', { name: label }) ??
      document.getElementById(row.getAttribute('aria-controls')!)!
  )
}

/** Opens the editor of a setting, if it isn't open, and returns what is in it. */
export function openSetupRow(
  key:
    | 'teammates'
    | 'enemyStats'
    | 'Conditionals'
    | 'bonusStats'
    | 'anomaly'
    | 'emberburst'
    | 'eq'
    | 'charSheet'
) {
  const row = document.querySelector<HTMLElement>(
    `#opt-section-${key} button[aria-expanded]`
  )!
  if (row.ariaExpanded !== 'true') fireEvent.click(row)
  return within(document.getElementById(row.getAttribute('aria-controls')!)!)
}

/** The Agent that the Optimize page is for, also behind an open dialog. */
export const shownAgent = (name: string) =>
  screen.findByRole('heading', { hidden: true, level: 1, name })

export async function closeSetting() {
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  await focusReturned()
}

/**
 * A closed dialog gives the focus back a moment later. A panel that opens
 * before that closes again.
 */
export const focusReturned = () =>
  waitFor(() => expect(document.activeElement).not.toBe(document.body), {
    interval: 1,
  })

/** The button that equips a result or a saved build. It says what changes. */
export function equipName(build: number | string) {
  const name =
    build === 1
      ? 'the best result'
      : typeof build === 'number'
        ? `build ${build}`
        : build
  return new RegExp(
    `^Equip .+ of ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`
  )
}

/** The button in the open review that equips what it shows */
export const confirmEquip = () =>
  within(screen.getByRole('dialog')).getByRole('button', { name: /^Equip / })

/** The menus of the kit open on a key or a pointer, not on a click alone. */
export const openMenu = (button: HTMLElement) =>
  fireEvent.keyDown(button, { key: 'Enter' })

/** Picks another Agent on the Optimize page, also behind an open dialog. */
export async function switchAgent(from: string, to: string) {
  await shownAgent(from)
  fireEvent.click(
    screen.getByRole('button', { hidden: true, name: 'Change Agent' })
  )
  const picker = within(
    await screen.findByRole('dialog', { name: 'Select Agent' })
  )
  const agent = await picker.findByRole('option', { name: to })
  await act(async () => {
    fireEvent.click(agent)
  })
  await shownAgent(to)
}

/** The one status with a message. Live regions stay mounted while empty. */
export function currentStatus() {
  const messages = screen
    .getAllByRole('status')
    .filter((status) => status.textContent)
  if (messages.length !== 1)
    throw new Error(
      `expected one status, got ${JSON.stringify(messages.map((message) => message.textContent))}`
    )
  return messages[0]
}

export async function openBuildsTab(tab: HTMLElement) {
  fireEvent.click(tab)
  // The first visit imports the Optimize panel before its controls can render.
  await act(async () => {
    await vi.dynamicImportSettled()
  })
  await screen.findByRole('region', { name: 'Search controls' })
}

/**
 * As in a browser, a control that gets hidden only loses the focus with the
 * next frame. A test can go on sooner than that, but no player can.
 */
export const nextFrame = () =>
  act(async () => {
    await new Promise(requestAnimationFrame)
  })

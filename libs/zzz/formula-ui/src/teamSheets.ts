import type { UISheetElement } from '@zenless-companion/game-opt/sheet-ui'
import type {
  BangbooKey,
  CharacterKey,
  DiscSetKey,
  WengineKey,
} from '@zenless-companion/zzz/consts'
import {
  loadFormulaSheets,
  resetFormulaSheets,
  sheetLoader,
  teamSheetLoader,
} from '@zenless-companion/zzz/formula'
import { i18n } from '@zenless-companion/zzz/i18n'
import type { BangbooUISheet } from './bangboo/consts'
import type { CharUISheet } from './char/consts'
import { loadCharacterLabels } from './sheetLocales.mjs'

export let sheetRevision = 0
function onLoad() {
  sheetRevision++
}
const chars = sheetLoader<CharacterKey, CharUISheet>(async (key) => {
  const [sheet] = await Promise.all([
    import(`./char/sheets/${key}.tsx`),
    loadCharacterLabels(key),
  ])
  return sheet
}, onLoad)
const engines = sheetLoader<WengineKey, UISheetElement>(
  (key) => import(`./wengine/sheets/${key}.tsx`),
  onLoad
)
const bangboos = sheetLoader<BangbooKey, BangbooUISheet>(
  (key) => import(`./bangboo/sheets/${key}.tsx`),
  onLoad
)
export const charSheets = chars.sheets
export const wengineUiSheets = engines.sheets
export const bangbooUiSheets = bangboos.sheets

const loadSheets = teamSheetLoader(
  chars.request,
  engines.request,
  bangboos.request,
  loadFormulaSheets
)

// Only full team views render Drive Disc conditions. Load their documents
// alongside the rest of the team and invalidate any roster-only label map.
const discs = sheetLoader(
  async () => ({
    default: (await import('./disc/sheets/index.js')).discUiSheets,
  }),
  onLoad
)
export const loadedDiscs = discs.sheets

export function loadTeamSheets(
  characterKeys: readonly CharacterKey[],
  wengineKeys: readonly WengineKey[],
  bangbooKeys: readonly BangbooKey[] = [],
  discSetKeys: readonly DiscSetKey[] = []
) {
  const members = loadMembers(
    characterKeys,
    wengineKeys,
    bangbooKeys,
    discSetKeys
  )
  const documents = discs.request('disc')
  return documents ? Promise.all([members, documents]) : members
}

/** Clear loaded UI and formula sheets between non-isolated test files while keeping the module cache warm. */
export function resetTeamSheets() {
  chars.reset()
  engines.reset()
  bangboos.reset()
  discs.reset()
  sheetRevision++
  resetFormulaSheets()
}

function loadMembers(
  characterKeys: readonly CharacterKey[],
  wengineKeys: readonly WengineKey[],
  bangbooKeys: readonly BangbooKey[] = [],
  discSetKeys: readonly DiscSetKey[] = []
) {
  const pending = loadSheets(
    characterKeys,
    wengineKeys,
    bangbooKeys,
    discSetKeys
  )
  // Start the whole squad's text alongside the imports. Let useTranslation
  // suspend only consumers that actually need an outstanding response.
  if (pending)
    void i18n.loadNamespaces([
      ...characterKeys.map((key) => `char_${key}_gen`),
      ...wengineKeys.map((key) => `wengine_${key}_gen`),
      ...bangbooKeys.map((key) => `bangboo_${key}_gen`),
    ])
  return pending
}

/** Suspend before exposing a calculator or documents for a partially loaded team. */
export function readTeamSheets(
  characterKeys: readonly CharacterKey[],
  wengineKeys: readonly WengineKey[],
  bangbooKeys?: readonly BangbooKey[],
  discSetKeys?: readonly DiscSetKey[]
) {
  const pending = loadTeamSheets(
    characterKeys,
    wengineKeys,
    bangbooKeys,
    discSetKeys
  )
  if (pending) throw pending
}

/** The roster lists the main Agent's hits and the squad's Abloom sources, each
 * titled by its own Agent's sheet and labels. Teammates' descriptions and
 * equipment documents never render here, so leave those out. */
export function loadRosterSheets(
  characterKeys: readonly CharacterKey[],
  wengineKeys: readonly WengineKey[],
  bangbooKeys?: readonly BangbooKey[],
  discSetKeys?: readonly DiscSetKey[]
) {
  const main = loadMembers(characterKeys.slice(0, 1), [])
  const teammates = loadSheets(characterKeys.slice(1), [])
  const engines = loadFormulaSheets([], wengineKeys, bangbooKeys, discSetKeys)
  return main || teammates || engines
    ? Promise.all([main, teammates, engines])
    : undefined
}

/** Suspend until the roster can title these hits. */
export function readRosterSheets(
  characterKeys: readonly CharacterKey[],
  wengineKeys: readonly WengineKey[],
  bangbooKeys?: readonly BangbooKey[],
  discSetKeys?: readonly DiscSetKey[]
) {
  const pending = loadRosterSheets(
    characterKeys,
    wengineKeys,
    bangbooKeys,
    discSetKeys
  )
  if (pending) throw pending
}

import { cleanup, render } from '@testing-library/react'
import { isTagField, type TagField } from '@zenless-companion/game-opt/sheet-ui'
import {
  allDiscSetKeys,
  allWengineKeys,
  isDiscSetKey,
  isWengineKey,
} from '@zenless-companion/zzz/consts'
import { registeredBuffEntryType } from '@zenless-companion/zzz/formula'
import { i18n } from '@zenless-companion/zzz/i18n'
import { beforeAll, describe, expect, it } from 'vitest'
import { addSourceNames } from './formulaTestUtils'
import {
  gearPassages,
  passivePassages,
  set4Passages,
} from './teammate/gearBuffPassages'
import { fieldsFromDocument } from './teammate/teamBuffDocuments'
import {
  charSheets,
  loadedDiscs,
  loadTeamSheets,
  wengineUiSheets,
} from './teamSheets'

beforeAll(async () => {
  await loadTeamSheets(['Nicole'], allWengineKeys, [], allDiscSetKeys)
}, 30000)

function gearRows() {
  const sections = [
    ...allDiscSetKeys.flatMap((key) => Object.values(loadedDiscs.disc![key]!)),
    ...allWengineKeys.map((key) => wengineUiSheets[key]!),
  ]
  return sections
    .flatMap((section) => section.documents)
    .flatMap(fieldsFromDocument)
    .filter(isTagField)
    .filter(({ fieldRef }) => fieldRef.et === 'display')
}

function titleOf(field: TagField): string {
  const { container } = render(<span>{field.title}</span>)
  const text = container.textContent?.replace(/\s+/g, ' ').trim() ?? ''
  cleanup()
  return text
}

it('links each squad gear buff to a passage at every phase', () => {
  addSourceNames()
  for (const { fieldRef } of gearRows()) {
    const scope = registeredBuffEntryType(fieldRef)
    if (
      scope !== 'teamBuff' &&
      scope !== 'notOwnBuff' &&
      scope !== 'enemyDeBuff'
    )
      continue
    const { sheet, name } = fieldRef
    const label = `${sheet} · ${name}`
    if (isWengineKey(sheet)) {
      const { all, byBuff } = passivePassages(sheet)
      const indices = byBuff ? byBuff[name!] : all
      expect(indices, label).toBeDefined()
      const phases = i18n.getResource(
        'en',
        `wengine_${sheet}_gen`,
        'phaseDescs'
      )
      for (const text of phases)
        for (const index of indices!)
          expect(gearPassages(text)[index], label).toBeTruthy()
    } else if (isDiscSetKey(sheet)) {
      const indices = set4Passages[sheet]
      expect(indices, label).toBeDefined()
      const text = i18n.getResource('en', `disc_${sheet}_gen`, 'desc4')
      for (const index of indices!)
        expect(gearPassages(text)[index], label).toBeTruthy()
    }
  }
})

describe('gear sheet buff row titles name their target scope', () => {
  it.each([
    ['teamBuff', 37, /^Squad /],
    ['notOwnBuff', 1, /^Other squad members’ /],
    ['own', 101, /^(?!(Squad|Other squad members)\b)/i],
    ['enemyDeBuff', 2, /^Enemy /],
  ] as const)('uses the right prefix for %s rows', (scope, minimum, prefix) => {
    const rows = gearRows().filter(
      ({ fieldRef }) => registeredBuffEntryType(fieldRef) === scope
    )
    expect(rows.length).toBeGreaterThanOrEqual(minimum)
    for (const field of rows) {
      const { sheet, name } = field.fieldRef
      const title = titleOf(field)
      expect(title, `${sheet}:${name}`).toMatch(prefix)
      expect(title).not.toMatch(/\bSquad\s+Squad\b/i)
    }
  })

  it('leaves character sheet auto-titled teamBuff rows unchanged', () => {
    const nicole = charSheets['Nicole']
    expect(nicole).toBeDefined()
    const fields = Object.values(nicole!)
      .flatMap((section) => section.documents)
      .flatMap(fieldsFromDocument)
      .filter(isTagField)
    const etherDmg = fields.find(
      (f) => f.fieldRef['name'] === 'ability_ether_dmg_'
    )
    expect(etherDmg).toBeDefined()
    expect(titleOf(etherDmg!)).toBe('Ether DMG Bonus')
  })
})

import { render, waitFor } from '@testing-library/react'
import { SandboxStorage } from '@zenless-companion/common/database'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { initialWengine, ZzzDatabase } from '@zenless-companion/zzz/db'
import type { FormulaRef } from '@zenless-companion/zzz/formula'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { i18n } from '@zenless-companion/zzz/i18n'
import { Suspense } from 'react'
import { expect, it } from 'vitest'
import sheetLabels from '../../../localization/assets/locales/en/sheet.json'
import { OptTargetLabel } from '../OptTargetLabel'
import { AgentTargetProvider } from './AgentTargetProvider'
import { findAgentUpgrades, readAgentChecks } from './agentChecks'

async function expectLabel(
  key: CharacterKey,
  ref: FormulaRef,
  label: string,
  teammates: CharacterKey[] = []
) {
  const database = new ZzzDatabase(1, new SandboxStorage(), validation)
  database.chars.getOrCreate(key)
  database.teams.getOrCreate(key)
  if (key === 'Billy')
    database.wengines.new({ ...initialWengine('CannonRotor'), location: key })
  if (key === 'Remielle') database.chars.set(key, { mindscape: 1 })
  teammates.forEach((member, index) => {
    database.chars.getOrCreate(member)
    database.teams.setTeammate(key, member, index)
  })
  database.teams.setTargetHit(key, ref)
  const check = readAgentChecks(database, [], []).find(
    (check) => check.key === key
  )!
  const work = findAgentUpgrades(check, new AbortController().signal)
  const { value } = await work.next()
  const [agent] = value!
  expect(agent.target.hits[0].ref).toMatchObject(ref)
  const { container } = render(
    <Suspense>
      <AgentTargetProvider agent={agent}>
        <OptTargetLabel target={agent.target} inline />
      </AgentTargetProvider>
    </Suspense>
  )
  await waitFor(() => expect(container.textContent).toContain(label))
}

it('names a W-Engine hit before opening Optimize', async () => {
  await expectLabel(
    'Billy',
    { sheet: 'CannonRotor', name: 'damage', dim: 'standardDmg' },
    'Cannon Rotor Additional DMG'
  )
})

it('loads the name of Cat’s Gaze from Sunna for another Agent', async () => {
  await expectLabel(
    'Soldier11',
    { sheet: 'Soldier11', name: 'catsGaze', dim: 'standardDmg' },
    'Cat’s Gaze (estimate)',
    ['Sunna', 'Piper']
  )
})

it('shows the stored elements of a full-store Luminize target', async () => {
  i18n.addResourceBundle('en', 'sheet', sheetLabels)
  await expectLabel(
    'Remielle',
    {
      sheet: 'Remielle',
      name: 'assist_fullStoreLuminize_dmg',
      dim: 'derivedDmg',
    },
    '3 Electric · Full-store Luminize',
    ['Anby']
  )
})

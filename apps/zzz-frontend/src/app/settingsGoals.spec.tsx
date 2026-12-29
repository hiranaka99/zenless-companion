import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { hitGoalSetup, type ZzzDatabase } from '@zenless-companion/zzz/db'
import { afterEach, expect, it } from 'vitest'
import { openUpload, savedSlot, settings, slotRow } from './settingsTestUtils'

afterEach(() => localStorage.clear())

function track(db: ZzzDatabase, minimum: number) {
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', {
      sheet: 'Anby',
      name: 'BasicAttackTurboVolt_0',
      dim: 'standardDmg',
    }),
    minimum,
  })
}

it('offers a download for a goal-only slot and previews a changed goal before replacing it', async () => {
  track(savedSlot(1), 200)
  settings()
  expect(slotRow(1).getByText('1 watched Agent, 1 goal')).toBeTruthy()
  expect(screen.getByText('Download')).toBeTruthy()
  const confirm = await openUpload(1, (db) => track(db, 500))
  const preview = within(
    screen.getByRole('region', { name: 'Optimization goals' })
  )
  expect(preview.getByText('Replaced goals').textContent).toContain('Anby')
  expect(savedSlot(1).optimizationGoals.get().goals[0].minimum).toBe(200)
  fireEvent.click(confirm)
  await waitFor(() =>
    expect(savedSlot(1).optimizationGoals.get().goals[0].minimum).toBe(500)
  )
})

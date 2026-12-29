import { fireEvent, screen, waitFor } from '@testing-library/react'
import { openUpload, savedSlot, settings, slotRow } from './settingsTestUtils'

afterEach(() => localStorage.clear())

it('can download and restore a watchlist in Settings without any owned gear or Agents', async () => {
  savedSlot(1).discFarming.set({ manual: ['Billy'] })
  settings()
  expect(slotRow(1).getByText('1 watched Agent')).toBeTruthy()
  expect(screen.getByText('Download')).toBeTruthy()
  const confirm = await openUpload(2, (db) =>
    db.discFarming.set({ manual: ['Ellen', 'Anby'] })
  )
  expect(screen.getByText('Watched Agents')).toBeTruthy()
  fireEvent.click(confirm)
  await waitFor(() =>
    expect(slotRow(2).getByText('2 watched Agents')).toBeTruthy()
  )
  expect(savedSlot(2).discFarming.get().manual).toEqual(['Ellen', 'Anby'])
  expect(savedSlot(1).discFarming.get().manual).toEqual(['Billy'])
})

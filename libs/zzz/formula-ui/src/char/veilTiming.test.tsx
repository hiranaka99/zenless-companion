import { fireEvent } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { renderSheet, setupSheets } from './sheetTestUtils'

setupSheets('YeShunguang', 'Zhao')

it('lets the player supply an entry value and switch to ordinary Stun', () => {
  const update = vi.fn()
  const view = renderSheet('YeShunguang', {}, update)
  const field = view.getByLabelText(/Stun DMG Multiplier at Verdict entry/)
  fireEvent.change(field, { target: { value: '175.5' } })
  fireEvent.blur(field)
  expect(update).toHaveBeenCalledWith(
    'YeShunguang',
    'verdictEntry',
    'YeShunguang',
    null,
    175.5
  )
  fireEvent.click(
    view.getByRole('button', { name: /Enemy has no Veil Vulnerability/ })
  )
  expect(update).toHaveBeenCalledWith(
    'YeShunguang',
    'outsideVerdict',
    'YeShunguang',
    null,
    1
  )
})
it('can select Zhao’s lingering bonus independently of Wellspring', () => {
  const update = vi.fn()
  const view = renderSheet('Zhao', {}, update)
  fireEvent.click(
    view.getByRole('button', { name: /ATK bonus is still active/ })
  )
  expect(update).toHaveBeenCalledWith(
    'Zhao',
    'wellspringAtkLingers',
    'Zhao',
    null,
    1
  )
})

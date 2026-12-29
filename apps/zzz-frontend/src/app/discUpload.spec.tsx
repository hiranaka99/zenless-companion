import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { i18n, page } from './inventoryTestUtils'
import { disc, savedSlot, settings } from './settingsTestUtils'

afterEach(() => localStorage.clear())

async function preview(discs: object[]) {
  fireEvent.click(screen.getAllByText('Upload')[0])
  const text = await screen.findByRole('textbox', { name: 'Or paste its text' })
  fireEvent.change(text, {
    target: {
      value: JSON.stringify({ format: 'ZOD', source: 'ZZZ-Fetcher', discs }),
    },
  })
  const confirm = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Update database',
  })
  await waitFor(() => expect(confirm.disabled).toBe(false))
  return { text, confirm }
}

it('leaves Review alone on cancel and explains which copies need fresh decisions on confirmation', async () => {
  const db = savedSlot(1)
  db.discs.new(disc)
  db.discs.new(disc)
  db.discReviews.select(db.discs.keys)
  for (const id of db.discs.keys) db.discReviews.decide(id, 'keep')
  const view = settings()
  const changed = [disc, { ...disc, setKey: 'SwingJazz' }]
  const { text } = await preview(changed)
  fireEvent.keyDown(text, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(savedSlot(1).discReviews.get()).toEqual(db.discReviews.get())
  fireEvent.click((await preview(changed)).confirm)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  view.unmount()
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource(
    'en',
    'disc',
    'review.ambiguousWarning',
    'Check this copy again'
  )
  render(page(savedSlot(1), <PageDiscs />, translations))
  fireEvent.click(screen.getByRole('link', { name: 'Review' }))
  const remaining = within(
    await screen.findByRole('article', { name: /Fanged Metal/ })
  )
  expect(remaining.getByText('Check this copy again')).toBeTruthy()
  expect(
    within(screen.getByRole('article', { name: /Swing Jazz/ })).getByText('New')
  ).toBeTruthy()
  fireEvent.click(remaining.getByRole('button', { name: 'Reviewed' }))
  expect(remaining.queryByText('Check this copy again')).toBeNull()
  fireEvent.click(remaining.getByRole('button', { name: 'Undo' }))
  expect(remaining.getByText('Check this copy again')).toBeTruthy()
})

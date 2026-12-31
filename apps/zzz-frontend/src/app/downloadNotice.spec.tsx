import '@zenless-companion/zzz/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { downloadJSON } from '@zenless-companion/zzz/db-ui'
import { DownloadNotice } from './DownloadNotice'

const invoke = vi.fn()
beforeEach(() => {
  invoke.mockReset().mockResolvedValue(true)
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'real')
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  render(<DownloadNotice />)
})
afterEach(() => vi.unstubAllGlobals())
const download = () => act(async () => downloadJSON('My slot', '{"a":1}'))

it('asks where to save every time and says that it did', async () => {
  await download()
  await screen.findByText('File saved.')
  await download()
  expect(invoke).toHaveBeenCalledTimes(2)
  expect(invoke).toHaveBeenLastCalledWith('save_json', {
    name: expect.stringMatching(/^My_slot_.*\.json$/),
    json: '{"a":1}',
  })
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('alert')).toBeNull()
})

it('says nothing when the player cancels', async () => {
  invoke.mockResolvedValue(false)
  await download()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('says when the file could not be saved', async () => {
  invoke.mockRejectedValue(null)
  await download()
  await screen.findByText(/^The file couldn’t be saved/)
})

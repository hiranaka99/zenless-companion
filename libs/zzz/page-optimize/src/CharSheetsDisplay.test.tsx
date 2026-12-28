import { ThemeProvider } from '@mui/material'
import { render, screen, within } from '@testing-library/react'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { initialCharacterData } from '@zenless-companion/zzz/db'
import { CharacterContext } from '@zenless-companion/zzz/db-ui'
import { incompleteCharSheets } from '@zenless-companion/zzz/formula-ui'
import { theme } from '@zenless-companion/zzz/theme'
import { expect, it, vi } from 'vitest'
import { CharSheetSection } from './CharSheetsDisplay'

// Only the warning above the sheet is under test
vi.mock('@zenless-companion/zzz/formula-ui', async (load) => ({
  ...(await load<typeof import('@zenless-companion/zzz/formula-ui')>()),
  CharMechanicsGroupedDisplay: () => null,
}))

const renderSheet = (key: CharacterKey) =>
  render(
    <ThemeProvider theme={theme}>
      <CharacterContext.Provider
        value={{ ...initialCharacterData(key), key } as never}
      >
        <CharSheetSection />
      </CharacterContext.Provider>
    </ThemeProvider>
  )

it('shows Norma’s note with links to its issues', () => {
  const { note, issues } = incompleteCharSheets.Norma!
  renderSheet('Norma')
  const warning = screen.getByRole('alert')
  expect(warning.textContent).toContain(note)
  expect(
    within(warning)
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')])
  ).toEqual(
    issues.map((issue) => [
      `#${issue}`,
      `https://github.com/hiranaka99/zzz-optimizer/issues/${issue}`,
    ])
  )
})

it('shows no warning for an Agent without a note', () => {
  renderSheet('Seth')
  expect(screen.queryByRole('alert')).toBeNull()
})

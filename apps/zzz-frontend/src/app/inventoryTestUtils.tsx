import { act, screen } from '@testing-library/react'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import { i18n, registerEnglish } from '@zenless-companion/zzz/i18n'
import { DiscInventory } from '@zenless-companion/zzz/ui/disc'
import '@zenless-companion/zzz/i18n/routes'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import wengine_MagneticStormCharlie_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/wengine_MagneticStormCharlie_gen.json'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'

registerEnglish({ wengine_MagneticStormCharlie_gen })

export { i18n }

export function page(
  database: ZzzDatabase,
  children: ReactNode = <DiscInventory onEdit={() => {}} />,
  translations = i18n,
  route = '/discs'
) {
  return (
    <I18nextProvider i18n={translations}>
      <DatabaseContext.Provider value={testDatabaseContext(database)}>
        <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
}

export async function nextFrame() {
  await act(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  )
}

export function inventoryGrid() {
  const grid = screen.getByRole('list')
  const card = (position: number) =>
    grid.querySelector<HTMLElement>(
      `[aria-posinset="${position}"][aria-setsize="100"]`
    )
  return { grid, card }
}

export const rowPitch = (grid: HTMLElement) =>
  Number.parseFloat(grid.style.gridAutoRows) + Number.parseFloat(grid.style.gap)

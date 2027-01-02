import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { getContrastRatio } from '@zenless-companion/common/ui'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import { i18n, registerEnglish } from '@zenless-companion/zzz/i18n'
import PageCharacter from '@zenless-companion/zzz/page-characters'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { vi } from 'vitest'
import page_optimize from '../../../../libs/zzz/localization/assets/locales/en/page_optimize.json'
import page_plan from '../../../../libs/zzz/localization/assets/locales/en/page_plan.json'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'

registerEnglish({ page_optimize, page_plan })

export { i18n }

export function openPicker() {
  fireEvent.click(screen.getByRole('button', { name: 'Add Agent' }))
  return screen.getByRole('textbox')
}

/** The portrait of an Agent in the roster, which opens their page. */
export const agentLink = (name: string) =>
  screen.getByRole('link', { name: `Edit ${name}` })
export const queryAgentLink = (name: string) =>
  screen.queryByRole('link', { name: `Edit ${name}` })

/** The heading of an Agent's own page. */
export const agentPage = (name: string) =>
  screen.findByRole('heading', { level: 1, name })

export async function backToRoster() {
  await act(async () => {
    fireEvent.click(screen.getByRole('link', { name: 'Agents' }))
  })
}

export function renderPage(
  database: ZzzDatabase,
  {
    route = '/characters',
    width = 1440,
    translations = i18n,
    element = <PageCharacter />,
  } = {}
) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width')
      ? width <= Number(query.match(/[\d.]+/)?.[0])
      : width >= Number(query.match(/[\d.]+/)?.[0]),
    addEventListener() {},
    removeEventListener() {},
  }))
  const router = createMemoryRouter([{ path: '*', element }], {
    initialEntries: [route],
  })
  const view = render(
    <I18nextProvider i18n={translations}>
      <DatabaseContext.Provider value={testDatabaseContext(database)}>
        <RouterProvider router={router} />
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
  return { unmount: view.unmount, router }
}

const colors = new Map(
  [
    ...readFileSync('src/styles.css', 'utf8').matchAll(
      /^ {2}--([\w-]+): (#\w+);/gm
    ),
  ].map(([, token, color]) => [token, color])
)

/** The nearest colour that a class sets on the element or around it. */
function tokenOf(element: Element | null, kind: 'text' | 'bg') {
  for (; element; element = element.parentElement) {
    const state = `data-[state=${element.getAttribute('data-state')}]:`
    for (const prefix of [`${state}${kind}-`, `${kind}-`])
      for (const name of element.classList) {
        const color =
          name.startsWith(prefix) && colors.get(name.slice(prefix.length))
        if (color) return color
      }
  }
  return colors.get(kind === 'text' ? 'foreground' : 'background')!
}

/** Tests load no Tailwind, so the contrast comes from the classes and tokens. */
export const tokenContrast = (element: Element) =>
  getContrastRatio(tokenOf(element, 'text'), tokenOf(element, 'bg'))

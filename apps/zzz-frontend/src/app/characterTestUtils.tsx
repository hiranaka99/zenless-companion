import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { getContrastRatio } from '@zenless-companion/common/ui'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import PageCharacter from '@zenless-companion/zzz/page-characters'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeAll, onTestFinished, vi } from 'vitest'
import common from '../../../../libs/common/localization/assets/locales/en/common.json'
import charNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/charNames_gen.json'
import discNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/discNames_gen.json'
import wengineNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/wengineNames_gen.json'
import disc from '../../../../libs/zzz/localization/assets/locales/en/disc.json'
import header from '../../../../libs/zzz/localization/assets/locales/en/header.json'
import page_characters from '../../../../libs/zzz/localization/assets/locales/en/page_characters.json'
import page_optimize from '../../../../libs/zzz/localization/assets/locales/en/page_optimize.json'
import page_plan from '../../../../libs/zzz/localization/assets/locales/en/page_plan.json'
import page_wengine from '../../../../libs/zzz/localization/assets/locales/en/page_wengine.json'
import sheet from '../../../../libs/zzz/localization/assets/locales/en/sheet.json'
import ui from '../../../../libs/zzz/localization/assets/locales/en/ui.json'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'

export const i18n = createInstance()
beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    interpolation: { escapeValue: false },
    resources: {
      en: {
        common,
        charNames_gen,
        discNames_gen,
        wengineNames_gen,
        disc,
        page_characters,
        page_optimize,
        page_plan,
        header,
        page_wengine,
        sheet,
        ui,
      },
    },
  })
})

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
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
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
  for (; element; element = element.parentElement)
    for (const name of element.classList) {
      const color =
        name.startsWith(`${kind}-`) && colors.get(name.slice(kind.length + 1))
      if (color) return color
    }
  return colors.get(kind === 'text' ? 'foreground' : 'background')!
}

/** Tests load no Tailwind, so the contrast comes from the classes and tokens. */
export const tokenContrast = (element: Element) =>
  getContrastRatio(tokenOf(element, 'text'), tokenOf(element, 'bg'))

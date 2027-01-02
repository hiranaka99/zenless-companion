import { fireEvent, render, screen } from '@testing-library/react'
import {
  ConditionalsDisplay,
  DocumentDisplay,
  FieldsDisplay,
} from '@zenless-companion/game-opt/sheet-ui'
import {
  allBangbooKeys,
  allCharacterKeys,
  allDiscSetKeys,
  allWengineKeys,
} from '@zenless-companion/zzz/consts'
import { initialWengine } from '@zenless-companion/zzz/db'
import { own } from '@zenless-companion/zzz/formula'
import { i18n } from '@zenless-companion/zzz/i18n'
import { Translate } from '@zenless-companion/zzz/i18n/translate'
import type { ReactNode } from 'react'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import tooltips from '../../dm-localization/assets/locales/en/tooltips_gen.json'
import { BangbooSheetDisplay } from './bangboo/components/BangbooSheetDisplay'
import { AnomalyTiming } from './char/AnomalyTiming'
import { anomalyDocuments } from './char/anomalyDocuments'
import { CharMechanicsGroupedDisplay } from './char/charMechanicsDisplay'
import { Sheet } from './char/sheetTestUtils'
import { DiscSheetDisplay } from './disc/components/DiscSheetDisplay'
import { addSourceNames, calc } from './formulaTestUtils'
import { loadTeamSheets } from './teamSheets'
import { WengineSheetDisplay } from './wengine/components/WengineSheetDisplay'

const INVALID_DOM_NESTING_SELECTOR =
  'p p, p div, p ul, p ol, p h1, p h2, p h3, p h4, p h5, p h6, span p, button p, button div'

const PARAGRAPH_NESTING_SELECTOR =
  'p p, p div, p ul, p ol, p h1, p h2, p h3, p h4, p h5, p h6'

describe('Conditional and sheet DOM nesting (#814)', () => {
  beforeAll(async () => {
    addSourceNames()
    await loadTeamSheets(
      allCharacterKeys,
      allWengineKeys,
      allBangbooKeys,
      allDiscSetKeys
    )
  }, 60_000)

  const captureErrors = () =>
    vi.spyOn(console, 'error').mockImplementation(() => {})
  let errorSpy: ReturnType<typeof captureErrors>
  beforeEach(() => {
    errorSpy = captureErrors()
  })
  afterEach(() => {
    errorSpy.mockRestore()
  })

  function issuesOf(
    container: Element,
    selector = INVALID_DOM_NESTING_SELECTOR
  ) {
    const errors = errorSpy.mock.calls.map((args) => args.map(String).join(' '))
    errorSpy.mockClear()
    const nested = [...container.querySelectorAll(selector)].map(
      (el) =>
        `${el.parentElement?.tagName.toLowerCase()} > ${el.tagName.toLowerCase()}: "${(el.textContent ?? '').trim().slice(0, 80)}"`
    )
    return [...errors, ...nested]
  }

  it('does not produce DOM nesting errors for slider conditionals or fields with paragraph labels', () => {
    const calculator = calc('Ellen', {})
    const { container } = render(
      <Sheet agent="Ellen" calc={calculator}>
        <ConditionalsDisplay
          conditional={{
            metadata: {
              type: 'num',
              sheet: 'test',
              name: 'slider',
              int_only: true,
              min: 0,
              max: 5,
            },
            label: <p>Paragraph label</p>,
            badge: <p>Paragraph badge</p>,
          }}
        />
        <FieldsDisplay
          fields={[
            {
              title: <p>Text field title</p>,
              fieldValue: <p>Text field value</p>,
            },
            {
              title: <p>Tag field title</p>,
              fieldRef: own.final.atk.tag,
            },
          ]}
        />
      </Sheet>
    )
    expect(issuesOf(container, PARAGRAPH_NESTING_SELECTOR)).toEqual([])
  })

  it('does not nest paragraphs when a LinkedTooltip renders multi-paragraph descriptions', async () => {
    i18n.addResourceBundle('en', 'tooltips_gen', tooltips)
    i18n.addResourceBundle(
      'en',
      'test_tooltip',
      {
        text: '<tooltip ns=tooltips_gen baseKey18=1000009>Top Hat Companion</tooltip>',
      },
      true,
      true
    )
    try {
      render(<Translate ns="test_tooltip" key18="text" />)
      fireEvent.pointerMove(screen.getByText('Top Hat Companion'), {
        pointerType: 'mouse',
      })
      const tooltip = await screen.findByRole('tooltip')
      expect(issuesOf(tooltip, PARAGRAPH_NESTING_SELECTOR)).toEqual([])
    } finally {
      i18n.removeResourceBundle('en', 'test_tooltip')
      i18n.removeResourceBundle('en', 'tooltips_gen')
    }
  })

  it('renders every character sheet without React DOM nesting errors or invalid nesting', () => {
    const issues: string[] = []
    for (const charKey of allCharacterKeys) {
      const calculator = calc(charKey, {
        mindscape: 6,
        potential: 6,
      })
      const { container, unmount } = render(
        <Sheet agent={charKey} calc={calculator}>
          <CharMechanicsGroupedDisplay charKey={charKey} />
        </Sheet>
      )
      issues.push(...issuesOf(container).map((issue) => `${charKey}: ${issue}`))
      unmount()
    }
    expect(issues).toEqual([])
  }, 60_000)

  it('renders every W-Engine, Drive Disc, Bangboo, and Anomaly sheet without DOM nesting errors', () => {
    const issues: string[] = []
    const calculator = calc('Ellen', {
      mindscape: 6,
      potential: 6,
    })
    function check(name: string, children: ReactNode) {
      const { container, unmount } = render(
        <Sheet agent="Ellen" calc={calculator}>
          {children}
        </Sheet>
      )
      issues.push(...issuesOf(container).map((issue) => `${name}: ${issue}`))
      unmount()
    }
    for (const key of allWengineKeys)
      check(key, <WengineSheetDisplay wengine={initialWengine(key)} />)
    for (const key of allDiscSetKeys)
      check(key, <DiscSheetDisplay setKey={key} />)
    for (const key of allBangbooKeys)
      check(
        key,
        <BangbooSheetDisplay
          bangboo={{
            key,
            level: 60,
            activeSkill: 5,
            additionalAbility: 5,
            conditionals: [],
          }}
          members={['Ellen']}
          setConditional={vi.fn()}
        />
      )
    check(
      'Anomaly',
      <>
        {anomalyDocuments.map((doc, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static list
          <DocumentDisplay key={i} document={doc} />
        ))}
        <AnomalyTiming />
      </>
    )
    expect(issues).toEqual([])
  }, 60_000)
})

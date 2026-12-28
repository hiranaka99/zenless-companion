import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  CustomNumberInput,
  NumberInputLazy,
  TextFieldLazy,
} from '@zenless-companion/common/ui'
import { Calculator, indexFormulas } from '@zenless-companion/game-opt/engine'
import { CalcContext, TagContext } from '@zenless-companion/game-opt/formula-ui'
import {
  ConditionalsDisplay,
  ConditionalValuesContext,
  SetConditionalContext,
  type SetConditionalFunc,
} from '@zenless-companion/game-opt/sheet-ui'
import { compileTagMapKeys, constant } from '@zenless-companion/pando/engine'
import { theme } from '@zenless-companion/zzz/theme'
import { type ComponentProps, type PropsWithChildren, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import {
  openBuildsTab,
  openSetupRow,
  renderOptimize,
  setupAnby,
  targetTurboVolt,
} from './optimizeTestUtils'
import { targetRows } from './targetRows'
import { watchElements } from './watchElements'

vi.mock('react/jsx-dev-runtime', async (original) =>
  (await import('./watchElements.js')).watchedRuntime(original)
)

const watchRows = (onRender: () => void) =>
  watchElements((type, props) => {
    if (type === 'li' && 'data-tag-row' in props) onRender()
  })

const renderInput = vi.hoisted(() => vi.fn())
vi.mock('@zenless-companion/zzz/kit/input', async (original) => {
  const { Input } =
    await original<typeof import('@zenless-companion/zzz/kit/input')>()
  return {
    Input: (props: ComponentProps<typeof Input>) => {
      renderInput()
      return <Input {...props} />
    },
  }
})

it('saves edited fields on Enter or blur and skips unchanged or clamped values', () => {
  const save = vi.fn()
  const view = render(
    <ThemeProvider theme={theme}>
      <NumberInputLazy
        value={5}
        onChange={save}
        slotProps={{ htmlInput: { max: 5 } }}
      />
      <CustomNumberInput value={5} onChange={save} inputProps={{ max: 5 }} />
      <TextFieldLazy value="five" onChange={save} />
    </ThemeProvider>
  )
  const fields = Array.from(view.container.querySelectorAll('input'))
  expect(fields).toHaveLength(3)
  fields.forEach((field) => fireEvent.blur(field))
  for (const field of fields.slice(0, 2)) {
    fireEvent.change(field, { target: { value: '6' } })
    fireEvent.blur(field)
    expect(field.value).toBe('5')
  }
  expect(save).not.toHaveBeenCalled()
  fields.forEach((field) => {
    fireEvent.change(field, { target: { value: '4' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.change(field, { target: { value: '3' } })
    fireEvent.blur(field)
  })
  expect(save.mock.calls).toEqual([[4], [3], [4], [3], ['4'], ['3']])
})

it('requests a decimal keypad for fractions and commits a decimal comma on blur', () => {
  const save = vi.fn()
  const view = render(<NumberInputLazy value={0} onChange={save} />)
  const field = screen.getByRole<HTMLInputElement>('textbox')
  expect(field.inputMode).toBe('numeric')
  view.rerender(<NumberInputLazy float value={0} onChange={save} />)
  expect(field.inputMode).toBe('decimal')
  fireEvent.change(field, { target: { value: '1,5' } })
  expect(save).not.toHaveBeenCalled()
  fireEvent.blur(field)
  expect(save.mock.calls).toEqual([[1.5]])
  expect(field.value).toBe('1.5')
})

// #447. `render` and `fireEvent` flush effects, so this renders without them to
// edit the field after it is in the page and before any effect has run.
it.each([{ Input: NumberInputLazy }, { Input: CustomNumberInput }])(
  'keeps a number typed as soon as $Input.name appears, then follows its value',
  async ({ Input }) => {
    const save = vi.fn()
    const container = document.body.appendChild(document.createElement('div'))
    const field = () => container.querySelector('input')
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false)
    const root = createRoot(container)
    const show = (value: number) =>
      root.render(
        <ThemeProvider theme={theme}>
          <Input value={value} onChange={save} />
        </ThemeProvider>
      )
    try {
      const edited = new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
          const input = field()
          if (!input) return
          observer.disconnect()
          fireEvent.change(input, { target: { value: '0' } })
          fireEvent.blur(input)
          resolve()
        })
        observer.observe(container, { childList: true })
      })
      show(100)
      await edited
      await vi.waitFor(() => expect(save.mock.calls).toEqual([[0]]))
      expect(field()?.value).toBe('0')
      flushSync(() => show(0))
      flushSync(() => show(42))
      expect(field()?.value).toBe('42')
    } finally {
      root.unmount()
      container.remove()
      vi.unstubAllGlobals()
    }
  }
)

it('moves the target ring from formula rows to a stat without repainting unrelated fields', async () => {
  const { database } = setupAnby({})
  targetTurboVolt(database)
  const renderRow = vi.fn()
  watchRows(renderRow)
  await renderOptimize(database, false)
  // The stats come last, as only one editor stays open next to the settings.
  for (const row of ['charSheet', 'eq'] as const) {
    openSetupRow(row)
    const hits = targetRows()
    expect(hits).toHaveLength(1)
    expect(hits[0].textContent).toContain('1st-Hit')
  }
  expect(renderRow.mock.calls.length).toBeGreaterThan(10)
  renderRow.mockClear()
  act(() => {
    database.teams.setTargetHit('Anby', {
      sheet: 'stat',
      name: 'pen',
      dim: 'final',
    })
  })
  expect(targetRows().map((row) => row.dataset['stat'])).toEqual(['pen'])
  expect(renderRow.mock.calls.length).toBeLessThanOrEqual(2)
  act(() => {
    database.teams.setTargetHit('Anby', {
      sheet: 'Anby',
      name: 'standardDmgInst',
      dim: 'standardDmg',
    })
  })
  const damage = targetRows()
  expect(damage.length).toBeGreaterThan(0)
  renderRow.mockClear()
  fireEvent.click(
    screen.getByRole('button', { name: 'Aftershock', pressed: false })
  )
  expect(targetRows()).toEqual(damage)
  expect(renderRow.mock.calls.length).toBeLessThanOrEqual(1)
})

it('keeps the enemy editor stable across unrelated conditional edits', async () => {
  const { database } = setupAnby({})
  await renderOptimize(database, false)
  openSetupRow('enemyStats')
  expect(renderInput).toHaveBeenCalled()
  renderInput.mockClear()
  act(() => {
    database.teams.setConditional('Anby', 'enemy', 'isStunned', 'Anby', null, 1)
  })
  expect(renderInput).not.toHaveBeenCalled()
  act(() => {
    database.teams.set('Anby', { enemyDef: 42 })
  })
  expect(screen.getByLabelText<HTMLInputElement>('Enemy DEF').value).toBe('42')
})

it('holds Setup fields and draft notes while conditionals change on Optimize', async () => {
  const { database } = setupAnby({})
  const renderRow = vi.fn()
  targetTurboVolt(database)
  watchRows(renderRow)
  await renderOptimize(database, false)
  openSetupRow('charSheet')
  openSetupRow('bonusStats')
  const hit = () =>
    screen
      .getAllByText(/1st-Hit/)
      .map((text) => text.closest('li')?.textContent)
  const initial = hit()
  const notes = () =>
    screen.getByPlaceholderText<HTMLTextAreaElement>(/Write some notes/)
  fireEvent.change(notes(), { target: { value: 'draft' } })
  await openBuildsTab(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  renderRow.mockClear()
  act(() => {
    database.teams.setConditional('Anby', 'enemy', 'isStunned', 'Anby', null, 1)
  })
  expect(renderRow).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  expect(
    screen.getByRole('tab', { name: 'Setup', selected: true })
  ).toBeTruthy()
  expect(notes().value).toBe('draft')
  expect(hit()).not.toEqual(initial)
  expect(renderRow).toHaveBeenCalled()
})

const keys = compileTagMapKeys([{ category: 'q', values: new Set(['atk']) }])
const anbyTag = { src: 'Anby', dst: 'Anby' }
const calc = new Calculator(
  keys,
  indexFormulas(keys, [{ tag: { q: 'atk' }, value: constant(17) }])
)

function Conditionals({
  condKey,
  value = 1,
  set,
  calculator = calc,
  children,
}: PropsWithChildren<{
  condKey: string
  value?: number
  set?: SetConditionalFunc
  calculator?: Calculator
}>) {
  const values = value
    ? [{ sheet: 'Anby', condKey, src: 'Anby', dst: null, condValue: value }]
    : []
  return (
    <ThemeProvider theme={theme}>
      <CalcContext.Provider value={calculator}>
        <ConditionalValuesContext.Provider value={values}>
          {set ? (
            <TagContext.Provider value={anbyTag}>
              <SetConditionalContext.Provider value={set}>
                {children}
              </SetConditionalContext.Provider>
            </TagContext.Provider>
          ) : (
            children
          )}
        </ConditionalValuesContext.Provider>
      </CalcContext.Provider>
    </ThemeProvider>
  )
}

it('evaluates conditional options only when opened and returns focus on Escape', async () => {
  const label = vi.fn(
    (_: Calculator, index: number) => ['Default', 'Zero', 'One'][index]
  )
  const set = vi.fn()
  function Editor() {
    const [value, setValue] = useState(0)
    return (
      <Conditionals
        condKey="test"
        value={value}
        set={(...args) => {
          set(...args)
          setValue(args[4])
        }}
      >
        <ConditionalsDisplay
          conditional={{
            metadata: {
              sheet: 'Anby',
              name: 'test',
              type: 'list',
              list: ['0', '1'],
            },
            label,
          }}
        />
      </Conditionals>
    )
  }
  render(<Editor />)
  const trigger = screen.getByRole('button', { name: 'Default' })
  expect(label.mock.calls.map(([, index]) => index)).toEqual([0])
  await act(async () => {
    fireEvent.click(trigger)
  })
  const first = screen.getByRole('menuitem', { name: 'Zero' })
  expect(document.activeElement).toBe(first)
  await act(async () => {
    fireEvent.keyDown(first, { key: 'Escape' })
  })
  expect(screen.queryByRole('menu')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  await act(async () => {
    fireEvent.click(trigger)
  })
  await act(async () => {
    fireEvent.click(screen.getByRole('menuitem', { name: 'One' }))
  })
  expect(set).toHaveBeenCalledWith('Anby', 'test', 'Anby', null, 2)
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'One' })
    )
  )
  expect(screen.queryByRole('menu')).toBeNull()
})

it('updates a conditional without repainting sibling controls when the calculator changes', () => {
  const renderSibling = vi.fn()
  watchElements((_, { children }) => {
    if (Array.isArray(children) && children.includes('Sibling')) renderSibling()
  })
  const sibling = {
    metadata: { type: 'bool', sheet: 'Anby', name: 'other' } as const,
    label: 'Sibling',
  }
  const show = (enabled: boolean) => (
    <Conditionals
      condKey="one"
      value={enabled ? 1 : 0}
      calculator={new Calculator(keys)}
    >
      <ConditionalsDisplay conditional={sibling} />
      <ConditionalsDisplay
        conditional={{
          metadata: { type: 'bool', sheet: 'Anby', name: 'one' },
          label: 'First',
        }}
      />
    </Conditionals>
  )
  const view = render(show(false))
  expect(renderSibling).toHaveBeenCalled()
  renderSibling.mockClear()
  view.rerender(show(true))
  expect(renderSibling).not.toHaveBeenCalled()
})

it('keeps an unrelated conditional label stable and applies toggles to the right member', () => {
  const set = vi.fn()
  const label = vi.fn(() => 'After third basic attack')
  const conditional = {
    metadata: {
      type: 'bool',
      sheet: 'Anby',
      name: 'core_after3rdBasic',
    } as const,
    label,
  }
  const show = (condKey: string) => (
    <Conditionals condKey={condKey} set={set}>
      <ConditionalsDisplay conditional={conditional} />
    </Conditionals>
  )
  const view = render(show('m1After4thBasicHit'))
  const toggle = () =>
    fireEvent.click(
      screen.getByRole('button', { name: 'After third basic attack' })
    )
  view.rerender(show('m6ChargeConsumed'))
  expect(label).toHaveBeenCalledOnce()
  toggle()
  expect(set).toHaveBeenLastCalledWith(
    'Anby',
    'core_after3rdBasic',
    'Anby',
    null,
    1
  )
  view.rerender(show('core_after3rdBasic'))
  toggle()
  expect(set).toHaveBeenLastCalledWith(
    'Anby',
    'core_after3rdBasic',
    'Anby',
    null,
    0
  )
})

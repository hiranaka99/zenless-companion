import { act, fireEvent, render, screen } from '@testing-library/react'
import { CalcContext, TagContext } from '@zenless-companion/game-opt/formula-ui'
import type { Conditional } from '@zenless-companion/game-opt/sheet-ui'
import {
  ConditionalsDisplay,
  ConditionalValuesContext,
  DocumentDisplay,
  NumberField,
  SetConditionalContext,
} from '@zenless-companion/game-opt/sheet-ui'
import { own } from '@zenless-companion/zzz/formula'
import type { ReactNode } from 'react'
import { expect, it, onTestFinished, vi } from 'vitest'
import { calc, stubLongText } from './formulaTestUtils'

const tag = { src: 'Anby', dst: 'Anby' }

function Setting({
  conditional,
  value = 0,
  set = vi.fn(),
}: {
  conditional: Conditional
  value?: number
  set?: () => void
}) {
  return (
    <TagContext.Provider value={tag}>
      <ConditionalValuesContext.Provider
        value={[
          {
            sheet: 'Anby',
            condKey: 'test',
            src: 'Anby',
            dst: null,
            condValue: value,
          },
        ]}
      >
        <SetConditionalContext.Provider value={set}>
          <ConditionalsDisplay conditional={conditional} />
        </SetConditionalContext.Provider>
      </ConditionalValuesContext.Provider>
    </TagContext.Provider>
  )
}

it('follows a dragged slider and saves its value once it is let go', () => {
  const set = vi.fn()
  render(
    <Setting
      value={2}
      set={set}
      conditional={{
        metadata: {
          type: 'num',
          sheet: 'Anby',
          name: 'test',
          int_only: true,
          min: 0,
          max: 8,
        },
        label: 'Stacks',
      }}
    />
  )
  const slider = screen.getByRole<HTMLInputElement>('slider', {
    name: 'Stacks',
  })
  fireEvent.input(slider, { target: { value: '5' } })
  expect(screen.getByText('5')).toBeTruthy()
  expect(set).not.toHaveBeenCalled()
  fireEvent.change(slider)
  expect(set.mock.calls).toEqual([['Anby', 'test', 'Anby', null, 5]])
})

const options: Conditional = {
  metadata: { type: 'list', sheet: 'Anby', name: 'test', list: ['one', 'two'] },
  label: (_, value) => ['None', 'One', 'Two'][value],
}

function open(children: ReactNode) {
  render(<CalcContext value={calc('Anby', {})}>{children}</CalcContext>)
  const trigger = screen.getByRole('button', { name: 'None' })
  act(() => trigger.focus())
  fireEvent.click(trigger)
  return screen.getByRole('menu')
}

it('closes an open list on Escape without closing what is around it', () => {
  const onKeyDown = vi.fn()
  const menu = open(
    // biome-ignore lint/a11y/noStaticElementInteractions: stands for a dialog
    <div onKeyDown={onKeyDown}>
      <Setting conditional={options} />
    </div>
  )
  fireEvent.keyDown(menu, { key: 'Escape' })
  expect(screen.queryByRole('menu')).toBeNull()
  expect(onKeyDown).not.toHaveBeenCalled()
})

it('closes an open list on Tab', () => {
  const menu = open(<Setting conditional={options} />)
  fireEvent.keyDown(menu, { key: 'Tab' })
  expect(screen.queryByRole('menu')).toBeNull()
})

it('keeps an expanded description open as formula text appears and changes', () => {
  stubLongText()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  const descriptions = (
    <>
      <DocumentDisplay
        collapse
        document={{ type: 'text', text: 'Description' }}
      />
      <DocumentDisplay
        collapse
        document={{
          type: 'text',
          text: (calc) => `For ${calc.compute(own.char.key).val}`,
        }}
      />
    </>
  )
  const calculator = calc('Anby', { squad: ['Billy'] })
  const sheet = (src?: string) => (
    <CalcContext value={src ? calculator : null}>
      <TagContext value={{ src, dst: src }}>{descriptions}</TagContext>
    </CalcContext>
  )
  const view = render(sheet())
  expect(screen.getByText('Description')).toBeTruthy()
  expect(screen.queryByText(/^For /)).toBeNull()
  const description = screen.getByRole('button', { name: 'Full text' })
  fireEvent.click(description)
  view.rerender(sheet('Anby'))
  expect(screen.getByText('For Anby')).toBeTruthy()
  expect(screen.getByRole('button', { expanded: true })).toBe(description)
  const formula = screen.getByRole('button', { expanded: false })
  fireEvent.click(formula)
  view.rerender(sheet('Billy'))
  expect(screen.getByText('For Billy')).toBeTruthy()
  expect(screen.getAllByRole('button', { expanded: true })).toHaveLength(2)
  view.rerender(sheet())
  expect(screen.getByRole('button', { expanded: true })).toBe(description)
})

it('shows a short text in full, with nothing to open', () => {
  render(
    <CalcContext value={calc('Anby', {})}>
      <TagContext.Provider value={tag}>
        <DocumentDisplay
          collapse
          document={{ type: 'text', text: 'Short text' }}
        />
      </TagContext.Provider>
    </CalcContext>
  )
  expect(screen.getByText('Short text')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Full text' })).toBeNull()
})

it('saves a number on Enter and on leaving the field, within its limits', () => {
  const save = vi.fn()
  render(
    <NumberField aria-label="Uses" value={3} min={0} max={9} onChange={save} />
  )
  const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Uses' })
  fireEvent.change(field, { target: { value: '4' } })
  expect(save).not.toHaveBeenCalled()
  fireEvent.keyDown(field, { key: 'Enter' })
  expect(save.mock.calls).toEqual([[4]])
  fireEvent.change(field, { target: { value: '40' } })
  fireEvent.blur(field)
  expect(save).toHaveBeenLastCalledWith(9)
  fireEvent.change(field, { target: { value: 'x' } })
  expect(field.value).toBe('9')
})

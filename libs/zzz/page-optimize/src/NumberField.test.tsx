import { fireEvent } from '@testing-library/react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { NumberField } from './NumberField'

// #447. `render` and `fireEvent` flush effects, so this renders without them to
// edit the field after it is in the page and before any effect has run.
it('keeps a number typed as soon as the field appears, then follows its value', async () => {
  const save = vi.fn()
  const container = document.body.appendChild(document.createElement('div'))
  const field = () => container.querySelector('input')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false)
  const root = createRoot(container)
  const show = (value: number) =>
    root.render(<NumberField value={value} onChange={save} />)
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
})

import { act, renderHook } from '@testing-library/react'
import { expect, it, onTestFinished, vi } from 'vitest'
import { useUpgradeWork } from './useUpgradeWork'

it('keeps a completed check if another is removed before the next screen update', async () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
  onTestFinished(() => now.mockRestore())
  const first = { name: 'first' }
  const second = { name: 'second' }
  const started: (typeof first)[] = []
  async function* find(input: typeof first, signal: AbortSignal) {
    started.push(input)
    if (input === second) {
      await new Promise<void>((resolve) =>
        signal.addEventListener('abort', () => resolve())
      )
      return
    }
    yield [input.name]
  }
  const { result, rerender } = renderHook(
    (inputs) => useUpgradeWork(inputs, find),
    { initialProps: [first, second] }
  )
  await act(async () => {})
  expect(started).toEqual([first, second])
  expect(result.current.get(first)?.state).toBe('working')
  await act(async () => rerender([first]))
  expect(started).toEqual([first, second])
  expect(result.current.get(first)).toEqual({ state: 'done', found: ['first'] })
})

import { expect, type Page } from '@playwright/test'
import { seed } from './seed.mjs'

/**
 * Every Agent stands about as tall as a 3:4 portrait in the same place, including
 * Pyrois and Remielle, whose art is wider than it is tall.
 */
export async function agentArtWorkflow(page: Page) {
  await page.evaluate(
    (entries) => {
      localStorage.clear()
      for (const [key, value] of Object.entries(entries))
        localStorage.setItem(key, JSON.stringify(value))
    },
    {
      ...seed,
      zzz_dbMeta: { ...(seed.zzz_dbMeta as object), optCharKey: 'Remielle' },
      zzz_character_Remielle: {
        ...(seed.zzz_character_Anby as object),
        key: 'Remielle',
      },
      // Last, where wide art could make the page scroll sideways.
      zzz_namedSquad_0: {
        name: 'Plan',
        agents: ['Anby', 'Pyrois', 'Remielle'],
      },
    }
  )
  for (const [path, count] of [
    ['/', 1],
    ['/characters/Remielle', 1],
    ['/squads', 3],
  ] as const) {
    await page.evaluate((path) => {
      window.location.hash = path
    }, path)
    await page.reload()
    const art = page.locator('[data-slot=agent-art] img')
    await expect(art).toHaveCount(count)
    // Remielle's comes last.
    await expect
      .poll(() =>
        art
          .last()
          .evaluate(
            (image: HTMLImageElement) =>
              image.naturalWidth > image.naturalHeight
          )
      )
      .toBe(true)
    for (const image of await art.all())
      await expect
        .poll(
          () =>
            image.evaluate((image: HTMLImageElement) => {
              const place = image.parentElement!.getBoundingClientRect()
              // `object-contain` limits the art by its width or its height.
              const drawn = (width: number, ratio: number) =>
                Math.min(place.height, width / ratio)
              return (
                drawn(
                  image.getBoundingClientRect().width,
                  image.naturalWidth / image.naturalHeight
                ) / drawn(place.width, 3 / 4)
              )
            }),
          { message: `The art on ${path} should be as tall as a portrait` }
        )
        .toBeGreaterThan(0.72)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      ),
      `${path} should not scroll sideways`
    ).toBeLessThanOrEqual(0)
  }
}

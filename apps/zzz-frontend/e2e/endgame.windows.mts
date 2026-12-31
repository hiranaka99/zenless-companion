import { expect } from '@playwright/test'
import { test } from './desktop.mjs'

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)
const boss = {
  690521: { begin: `${day(-3)} 04:00:00`, end: `${day(5)} 03:59:59` },
}
const rotation = {
  id: 'da-test',
  content: 'Deadly Assault',
  startsAt: `${day(-3)}T04:00:00+08:00`,
}
// Made-up answers in the format of the two sites. Shiyu Defense has none.
const answers: Record<string, object> = {
  'https://static.nanoka.cc/manifest.json': { zzz: { live: '3.4' } },
  'https://static.nanoka.cc/zzz/3.4/boss.json': boss,
  'https://static.nanoka.cc/zzz/3.4/en/boss/690521.json': {
    modes: [
      {
        id: 690521,
        zone_type: 1001,
        zone: {
          69052103: {
            name: 'Girtablullu',
            monster_level: 70,
            layer_room: {
              690521031: {
                monster_list: {
                  11052: {
                    id: 300021,
                    name: 'Girtablullu',
                    image: 'UI/Monster_GuardianPro.png',
                  },
                },
                monster_weakness: { 204: 'Wind' },
                monster_resistance: {},
              },
            },
          },
        },
      },
    ],
  },
  'https://labz55.com/data/performance-explorer/manifest.json': {
    schemaVersion: 1,
    rotations: [rotation],
  },
  'https://labz55.com/data/performance-explorer/rotations/da-test/bootstrap.json':
    {
      schemaVersion: 1,
      rotation,
      teamPages: [
        {
          teams: [
            {
              rotationId: rotation.id,
              boss: 'Girtablullu',
              sourceCount: 4,
              team: ['Hoshimi Miyabi', 'Nicole Demara', 'Billy Kid'].map(
                (agentName) => ({ agentName })
              ),
            },
          ],
        },
      ],
    },
}

// The content security policy applies before a request can be answered here, so
// a site that it leaves out fails as it would for a player.
test('Endgame loads enemies, portraits and teams from their sites', async ({
  desktop,
}) => {
  const { page } = await desktop.open()
  const headers = { 'access-control-allow-origin': '*' }
  await page.route(/^https:\/\/(static\.nanoka\.cc|labz55\.com)\//, (route) => {
    const url = route.request().url()
    if (url.endsWith('.webp'))
      return route.fulfill({ body: pixel, contentType: 'image/png' })
    const json = answers[url]
    return json
      ? route.fulfill({ json, headers })
      : route.fulfill({ status: 404, headers })
  })
  await page.evaluate(() => {
    location.hash = '#/endgame'
  })
  const assault = page.getByRole('region', { name: 'Deadly Assault' })
  await expect(
    assault.getByRole('heading', { name: 'Girtablullu' })
  ).toBeVisible()
  await expect
    .poll(() =>
      assault
        .locator('img[src^="https://static.nanoka.cc/"]')
        .evaluate((img: HTMLImageElement) => img.naturalWidth)
    )
    .toBe(1)
  await expect(assault.getByText('Recommended by 4 sources')).toBeVisible()
})

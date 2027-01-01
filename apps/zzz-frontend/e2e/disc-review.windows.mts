import { expect } from '@playwright/test'
import { test } from './desktop.mjs'
import { discs, seed } from './seed.mjs'

// Synthetic PEN target, as in discRules.spec. Only a fourth line of PEN
// can improve on the equipped copy, and it needs at least one upgrade.
const inventory = {
  zzz_db_ver: seed.zzz_db_ver,
  zzz_dbIndex: seed.zzz_dbIndex,
  zzz_dbMeta: seed.zzz_dbMeta,
  zzz_character_Anby: seed.zzz_character_Anby,
  zzz_team_Anby: {
    teammates: [{ characterKey: 'Anby', optConfigId: 'zzz_optConfig_0' }],
    frames: [
      {
        ref: { sheet: 'stat', name: 'pen', dim: 'final' },
        multiplier: 1,
        critMode: 'avg',
        bonusStats: [],
        conditionals: [],
        enemyStats: [],
      },
    ],
  },
  zzz_optConfig_0: { allowRainbow: true },
  zzz_disc_0: {
    ...discs[0],
    level: 0,
    substats: ['atk', 'atk_', 'crit_'].map((key) => ({ key, upgrades: 1 })),
  },
  zzz_disc_1: {
    ...discs[1],
    level: 0,
    location: 'Anby',
    substats: discs[1].substats.map(({ key }) => ({ key, upgrades: 1 })),
  },
  zzz_discFarming: {
    manual: ['Anby'],
    rules: [
      {
        agent: 'Anby',
        name: 'PEN upgrade',
        enabled: true,
        future: false,
        sets: ['SwingJazz'],
        slots: ['1'],
        mains: {},
        required: [],
        preferred: [],
        starting: 0,
        chance: 11,
      },
    ],
  },
}

const unfinished = {
  ...inventory,
  // One worn disc can't meet these, whichever disc replaces it.
  zzz_optConfig_0: { setFilter4: ['SwingJazz'] },
}

test('Disc Review shows the range and best fourth substat while Watchlist uses the average', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  await expect(page.getByRole('banner')).toBeVisible()
  for (const target of [page, (await desktop.open()).page]) {
    await target.evaluate((entries) => {
      localStorage.clear()
      for (const [key, value] of Object.entries(entries))
        localStorage.setItem(key, JSON.stringify(value))
      history.replaceState(null, '', '#/discs?view=farming')
    }, inventory)
    await target.reload()
    await target.getByRole('link', { name: 'Disc Review' }).click()
    await expect(
      target.getByRole('heading', { name: 'No discs to review' })
    ).toBeVisible()
    await target.getByRole('link', { name: 'Open Inventory' }).click()
    await target.getByRole('button', { name: 'Select discs' }).click()
    await target.getByRole('checkbox', { name: /Select Swing Jazz/ }).check()
    await target.getByRole('button', { name: 'Send to Disc Review' }).click()
    const row = target.getByRole('article')
    await expect(row).toContainText('Lock in game · Anby', {
      useInnerText: true,
    })
    await expect(row).toContainText('0%–68% upgrade chance', {
      useInnerText: true,
    })
    await expect(row).toContainText('Best fourth substat · PEN', {
      useInnerText: true,
    })
    await row
      .getByRole('button', {
        name: /Details & Optimize · Swing Jazz · Slot 1 · Copy/,
      })
      .click()
    await expect(row).toContainText(/11\.39% average.*meets.*11%/, {
      useInnerText: true,
    })
    await expect(
      row.getByRole('button', {
        name: /^(Keep|Try leveling|Review later|Reviewed)$/,
      })
    ).toHaveCount(0)
    await target.getByRole('link', { name: 'Watchlist' }).click()
    await target.getByRole('button', { name: 'Edit PEN upgrade' }).click()
    const name = target.getByRole('textbox', { name: 'Rule name' })
    await name.fill('Draft')
    await target.getByRole('link', { name: /^Disc Review/ }).click()
    await target.getByRole('link', { name: 'Watchlist' }).click()
    await expect(name).toHaveValue('Draft')
    await target.getByRole('button', { name: 'Remove rule' }).click()
    await target.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(
      target.getByRole('button', { name: 'Edit PEN upgrade' })
    ).toBeVisible()
  }
})

test('Disc Review shows the odds for an Agent without complete sets', async ({
  comparison,
  desktop,
  page,
}) => {
  await page.goto(comparison.url)
  await expect(page.getByRole('banner')).toBeVisible()
  for (const target of [page, (await desktop.open()).page]) {
    await target.evaluate((entries) => {
      localStorage.clear()
      for (const [key, value] of Object.entries(entries))
        localStorage.setItem(key, JSON.stringify(value))
      history.replaceState(null, '', '#/discs')
    }, unfinished)
    await target.reload()
    await target.getByRole('button', { name: 'Select discs' }).click()
    await target.getByRole('checkbox', { name: /Select Swing Jazz/ }).check()
    await target.getByRole('button', { name: 'Send to Disc Review' }).click()
    await expect(target.getByRole('article')).toContainText(
      '0%–68% upgrade chance',
      { useInnerText: true }
    )
  }
})

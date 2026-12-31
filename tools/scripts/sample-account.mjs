// A made-up account with 30 Agents, gear, items, channels and pulls, as the
// entries that the app stores. For screenshots and trying out pages:
// `node tools/scripts/sample-account.mjs > sample.json`. Never real data.
import { readFileSync } from 'node:fs'
import { sampleAccount as generate } from '../../apps/zzz-frontend/sampleAccount.mts'

const recommendations = JSON.parse(
  readFileSync(
    new URL(
      '../../libs/zzz/stats/src/recommendedDiscs_gen.json',
      import.meta.url
    ),
    'utf8'
  )
)
const materialIds = [
  ...readFileSync(
    new URL('../../libs/zzz/stats/src/upgradeItems.ts', import.meta.url),
    'utf8'
  ).matchAll(/^ {2}(\d{4,}):/gm),
].map(([, id]) => Number(id))

export function sampleAccount(now) {
  return generate(materialIds, (agent) => recommendations[agent], now)
}

if (import.meta.main) console.log(JSON.stringify(sampleAccount()))

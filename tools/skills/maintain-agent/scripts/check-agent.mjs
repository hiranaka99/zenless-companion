// Run from a Companion checkout. No dependencies or writes, including in audit mode.
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const all = args.length === 1 && args[0] === '--all'
if (
  !all &&
  (!args.length || args.some((k) => !/^[A-Za-z][A-Za-z0-9]*$/.test(k)))
) {
  console.error(
    'Usage: node check-agent.mjs CharacterKey [CharacterKey ...] | --all'
  )
  process.exit(2)
}
const root = join(process.cwd(), 'libs/zzz')
const exists = (path) =>
  statSync(join(root, path), { throwIfNoEntry: false })?.size > 0
const read = (path) =>
  readFileSync(join(root, path), 'utf8').replace(/^\uFEFF/, '')
const json = (path) => JSON.parse(read(path))
const locale = 'dm-localization/assets/locales/en'
const issues = []
const review = []
const problem = (key, message) => issues.push(`${key} — ${message}`)

// Older releases key expanded steps by Agent. Newer builds share tables
// and address the three costs by the Agent's position in allCharacterKeys.
function hasCosts(costs, key, index) {
  const { agents, tables, patterns } = costs
  if (!Array.isArray(agents)) {
    return ['promotion', 'skill', 'core'].every(
      (kind) => agents[key]?.[kind]?.length
    )
  }
  const refs = agents[index]
  return (
    refs?.length === 3 &&
    refs.every((ref) => {
      const [pattern, ...items] = tables?.[ref] ?? []
      const steps = patterns?.[pattern]
      return (
        steps?.length &&
        steps.every(
          (step) =>
            step.length &&
            step.every(
              ([position, amount]) =>
                items[position] != null && Number.isFinite(amount)
            )
        )
      )
    })
  )
}

function check() {
  const block = read('consts/src/character.ts').match(
    /\ballCharacterKeys\s*=\s*\[([^\]]+)\]/
  )
  const keys = Array.from(
    block?.[1].matchAll(/['"]([a-zA-Z0-9]+)['"]/g) ?? [],
    (m) => m[1]
  )
  if (!keys.length)
    throw Error(
      'Cannot read allCharacterKeys. Check the working directory and branch layout.'
    )
  const ids = json('dm/src/dm/character/characterIdMap.json')
  const rows = json('stats/src/characterMeta_gen.json').rows
  const costs = json('stats/src/upgradeCosts_gen.json')
  const discs = json('stats/src/recommendedDiscs_gen.json')
  const names = json(`${locale}/charNames_gen.json`)
  const generator = read(
    'dm-localization/src/executors/gen-locale/lib/dumpChars.ts'
  )
  const full = generator.includes('charFullNames_gen.json')
    ? json(`${locale}/charFullNames_gen.json`)
    : null
  const reasons = json(
    'localization/assets/locales/en/page_optimize.json'
  ).recommendedReason
  const synergy = exists('synergy/src/index.ts')
  const requirements = synergy
    ? json(`${locale}/charRequirements_gen.json`)
    : null
  const targets = read('formula/src/recommendedTarget.ts')
  const index = read('formula/src/data/char/index.ts')
  const meta = read('formula/src/meta/char/index.ts')
  const sheets = read('formula/src/meta/targetIndex.ts')
  const importer = read('dm/src/executors/gen-hakushin/hakushin.ts').match(
    /const VERSION = ['"]([^'"]+)/
  )?.[1]
  if (!importer) throw Error('Could not establish importer version.')
  if (synergy) {
    const version = read('synergy/src/index.ts').match(
      /const mechanicsVersion = ['"]([^'"]+)/
    )?.[1]
    if (version !== importer)
      problem(
        'Synergy',
        `Review rules and evidence for ${importer} (currently ${version ?? 'unknown'})`
      )
  } else
    review.push(
      'This checkout has no shared synergy evaluator. Review team effects separately.'
    )
  if (rows.length !== keys.length)
    problem('Roster', 'Metadata row count differs from allCharacterKeys')
  const selected = new Set(all ? keys : args)
  for (const key of selected) {
    const fail = (message) => problem(key, message)
    const i = keys.indexOf(key)
    if (i === -1) {
      fail('Unregistered CharacterKey')
      continue
    }
    if (i !== keys.lastIndexOf(key)) fail('Duplicate CharacterKey')
    const statsPath = `stats/Data/Characters/${key}.json`
    const textPath = `${locale}/char_${key}_gen.json`
    const map = `stats/src/mappedStats/char/maps/${key}.ts`
    const sheet = `formula/src/data/char/sheets/${key}.ts`
    const ui = `formula-ui/src/char/sheets/${key}.tsx`
    const desc = `formula/src/meta/char/${key}.ts`
    for (const path of [statsPath, textPath, map, sheet, ui, desc]) {
      if (!exists(path)) fail(`Missing or empty ${path}`)
    }
    if (!index.includes(`'./sheets/${key}'`) || !meta.includes(`'./${key}'`))
      fail('Check sheet and metadata barrel exports')
    if (!new RegExp(`^\\s*${key}:`, 'm').test(sheets))
      fail('Missing target index entry')
    if (!new RegExp(`^\\s*${key}:`, 'm').test(targets) || !reasons[key])
      fail('Check Optimize default and reason')
    if (!hasCosts(costs, key, i)) fail('Missing or broken upgrade cost tables')
    if (!discs[key]) fail('Missing Disc recommendations')
    if (
      exists(sheet) &&
      /\b(boolConditional|listConditional|numConditional)\b/.test(read(sheet))
    )
      fail('Formula generator sample conditionals remain')
    if (exists(ui) && read(ui).includes('TODO: Cleanup'))
      fail('UI sheet still contains generated cleanup markers')
    if (exists(desc) && !read(desc).includes(`sheet: '${key}'`))
      fail('Check generated formula metadata for empty scaffold')
    for (const kind of ['circle', 'full', 'interknot', 'select']) {
      const path = `assets/src/gen/chars/${key}/${kind}.png`
      if (
        !exists(path) ||
        !readFileSync(join(root, path))
          .subarray(0, 8)
          .equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      )
        fail(`Missing or invalid PNG ${path}`)
      if (
        kind !== 'interknot' &&
        !read(`assets/src/gen/chars/${kind}/index.ts`).includes(
          `/${key}/${kind}.png`
        )
      )
        fail(`Missing ${kind} image import`)
    }
    if (!exists(statsPath) || !exists(textPath)) continue
    try {
      const stats = json(statsPath)
      const text = json(textPath)
      if (ids[stats.id] !== key) fail('Stats ID does not map back to this key')
      if (
        ['id', 'rarity', 'attribute', 'specialty', 'faction'].some(
          (field, j) => !stats[field] || rows[i]?.[j] !== stats[field]
        )
      )
        fail(`Metadata does not match stats at roster position ${i}`)
      if (
        !names[key] ||
        !text.fullName ||
        names[key] !== text.name ||
        (full && full[key] !== text.fullName)
      )
        fail('Name tables disagree with skill text')
      if (
        !text.core ||
        !text.ability?.desc ||
        ![1, 2, 3, 4, 5, 6].every((n) => text.mindscapes?.[n])
      )
        fail('Incomplete Core, ability or Mindscape text')
      if (requirements) {
        const ability = text.ability?.desc
        const first = typeof ability === 'string' ? ability : ability?.[0]
        if (
          !requirements[key] ||
          requirements[key] !== first?.replace(/<[^>]*>/g, '').trim()
        )
          fail('Missing or stale Additional Ability requirement')
      }
      for (const family of ['basic', 'dodge', 'special', 'chain', 'assist']) {
        const skills = Object.entries(stats.skillParams?.[family] ?? {})
        if (!skills.length) fail(`No skills in ${family}`)
        for (const [name, hits] of skills) {
          if (!Array.isArray(hits) || !text[family]?.[name])
            fail(`Check stats and localized skill ${family}.${name}`)
          else if (hits.length !== (text[family][name].params?.length ?? 0))
            review.push(
              `${key} — ${name} has differing stat and label counts (${hits.length} vs ${text[family][name].params?.length ?? 0}). Verify the breakdown.`
            )
        }
      }
    } catch (error) {
      fail(error.message)
    }
  }
  console.log(
    `Importer ${importer} | ${selected.size} keys checked | ${issues.length} structural issues`
  )
  for (const item of issues) console.error(`FAIL ${item}`)
  for (const item of review) console.log(`REVIEW ${item}`)
  console.log(
    'Manually verify multipliers, conditions, interactions and defaults against source data and tests.'
  )
  if (issues.length) process.exitCode = 1
}

try {
  check()
} catch (error) {
  console.error(
    'Check could not finish. Use the root of a compatible Companion checkout.',
    error.message
  )
  process.exitCode = 2
}

import type { AttributeKey } from '@zenless-companion/zzz/consts'
import table from './enemies_gen.json'

// Load this module only on demand: the table is large and few pages need it.

/** Both are needed: some variant IDs belong to more than one monster. */
export type EnemyId = { monsterId: number; variantId: number }

/** The data has no RES for Lumiflux. The order is that of the table. */
export const enemyAttributes = [
  'physical',
  'fire',
  'ice',
  'electric',
  'ether',
  'wind',
] as const satisfies AttributeKey[]
export type EnemyAttribute = (typeof enemyAttributes)[number]

export const enemyResKeys = ['res_', 'dazeRes_', 'anomBuildupRes_'] as const
export type EnemyResKey = (typeof enemyResKeys)[number]

/** All in percent, except for DEF. */
export type EnemyValues = {
  def: number
  stunMultiplier: number
} & Record<EnemyResKey, Record<EnemyAttribute, number>>

export type EnemyChoice = EnemyId & {
  /** The same for variants of a name that have the same values. */
  key: string
  name: string
  /** File name of the game's BossCard artwork, when available. */
  image?: string
  /** Whether the game tags a variant with this name as a boss of any kind. */
  boss: boolean
  values: EnemyValues
}

export type Enemy = Pick<EnemyChoice, 'name' | 'boss'> & {
  /** One for each different set of values. The first variant stands for it. */
  choices: EnemyChoice[]
}

/** The generated file. */
export type EnemyTable = {
  /** DEF in 1/100 of the base DEF from level 1 on. The last value stays. */
  defCurve: number[]
  /** Base DEF, Stun damage ratio, then per kind of RES each Attribute's. */
  values: number[][]
  /** Monster ID to BossCard file name. A name can have several portraits. */
  images: Record<number, string>
  /** Name, whether it is a boss, then monster ID, variant ID and values. */
  enemies: [name: string, boss: 0 | 1, variants: [number, number, number][]][]
}

const { defCurve, values, images }: Omit<EnemyTable, 'enemies'> = table
const enemies = table.enemies as EnemyTable['enemies']

/**
 * The enemy's Stun DMG Multiplier in percent, from the ratio in the data.
 * Confirmed in game for a ratio of 10,000, which gives 200% (#738).
 */
function stunMultiplier(stunDamageTakenRatio: number) {
  return 100 + stunDamageTakenRatio / 100
}

/**
 * DEF at a level, or at the highest one. ZZZ 3.4:
 * - Base DEF: https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/MonsterSubTemplateTb.json#L99066-L99070
 * - Curve 1000: https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/LevelCurveTemplateTb.json#L3
 */
function defAt(base: number, level = defCurve.length) {
  const index = Math.min(Math.max(level, 1), defCurve.length) - 1
  return Math.round((base * defCurve[index]) / 100)
}

type Row = EnemyTable['enemies'][number]
type Variant = Row[2][number]

function resistances(row: number[], kind: number) {
  const offset = 2 + kind * enemyAttributes.length
  const result = {} as Record<EnemyAttribute, number>
  for (let i = 0; i < enemyAttributes.length; i++)
    result[enemyAttributes[i]] = row[offset + i] / 100
  return result
}

function toChoice(
  [name, boss]: Row,
  [monsterId, variantId, index]: Variant,
  level?: number
): EnemyChoice {
  const row = values[index]
  const [baseDef, stunRatio] = row
  return {
    monsterId,
    variantId,
    key: `${name}:${index}`,
    name,
    image: images[monsterId],
    boss: !!boss,
    values: {
      def: defAt(baseDef, level),
      stunMultiplier: stunMultiplier(stunRatio),
      res_: resistances(row, 0),
      dazeRes_: resistances(row, 1),
      anomBuildupRes_: resistances(row, 2),
    },
  }
}

function indexEnemies() {
  const monsters = new Map<number, Map<number, [Row, Variant]>>()
  for (const enemy of enemies)
    for (const variant of enemy[2]) {
      const [monsterId, variantId] = variant
      let variants = monsters.get(monsterId)
      if (!variants) {
        variants = new Map()
        monsters.set(monsterId, variants)
      }
      if (!variants.has(variantId)) variants.set(variantId, [enemy, variant])
    }
  return monsters
}

let byMonster: ReturnType<typeof indexEnemies> | undefined

/**
 * The enemy with this monster and variant ID, if the table has it. Its DEF is
 * that of `level`, or of level 60 and above without one.
 */
export function getEnemy(
  { monsterId, variantId }: EnemyId,
  level?: number
): EnemyChoice | undefined {
  byMonster ??= indexEnemies()
  const match = byMonster.get(monsterId)?.get(variantId)
  return match && toChoice(match[0], match[1], level)
}

let all: Enemy[] | undefined
/** Every enemy by name, at level 60 and above. */
export function getAllEnemies(): readonly Enemy[] {
  all ??= enemies.map((enemy) => {
    const [name, boss, variants] = enemy
    const choices = new Map<number, EnemyChoice>()
    for (const variant of variants)
      if (!choices.has(variant[2]))
        choices.set(variant[2], toChoice(enemy, variant))
    return { name, boss: !!boss, choices: [...choices.values()] }
  })
  return all
}

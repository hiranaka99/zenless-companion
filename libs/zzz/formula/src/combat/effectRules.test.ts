import { readFileSync } from 'node:fs'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getConditional } from '../conditionalUtil'
import type { Sheet } from '../data/util'
import { formulaCatalog } from '../meta/formulaCatalog'
import { damageRef } from './damageRef'
import {
  discRules,
  type EffectRule,
  enemyRules,
  wengineRules,
} from './effectRules'
import { kitFollowUps, kitRules, kitStates, ruleFor } from './kitRules'

const locale = (name: string) =>
  JSON.parse(
    readFileSync(
      `${__dirname}/../../../dm-localization/assets/locales/en/${name}_gen.json`,
      'utf8'
    )
  )
const plain = (text: unknown) => JSON.stringify(text).replace(/<[^>]*>/g, '')
const seconds = (ms: number) =>
  new RegExp(`(^|[^\\d.])${`${ms / 1000}`.replace('.', '\\.')}( seconds|s\\b)`)
const list = (rules: object): [Sheet, string, EffectRule][] =>
  Object.entries(rules).flatMap(([sheet, own]) =>
    Object.entries(own as Record<string, EffectRule>).map(
      ([condition, rule]): [Sheet, string, EffectRule] => [
        sheet as Sheet,
        condition,
        rule,
      ]
    )
  )
const gear = [
  ...list(discRules).map((r) => [...r, locale(`disc_${r[0]}`).desc4] as const),
  ...list(wengineRules).map(
    (r) => [...r, locale(`wengine_${r[0]}`).phaseDescs] as const
  ),
]

it.each([...list(discRules), ...list(wengineRules), ...list(kitRules)])(
  'fits the setting of %s %s',
  (sheet, condition, rule) => {
    const setting = getConditional(sheet, condition)
    expect(setting).toBeDefined()
    // A list says which Anomaly it is, and the replay fills that in.
    if ('while' in rule)
      return expect(setting!.type).toBe(
        condition === 'chromaticTint' ? 'list' : 'bool'
      )
    // Those of `fullMs` belong to another setting.
    const max = rule.fullMs ? 1 : (rule.max ?? 1)
    expect(max).toBe(setting!.type === 'num' ? setting!.max : 1)
    const choices = setting!.type === 'list' ? setting!.list.length : 1
    expect(rule.level ?? 1).toBeLessThanOrEqual(choices)
  }
)

it.each(gear)('states the times of %s %s', (_, __, rule, text) => {
  if ('while' in rule) {
    for (const ms of [rule.lingerMs, rule.lingerEveryMs])
      if (ms) expect(plain(text)).toMatch(seconds(ms))
    return
  }
  // Every Phase of a W-Engine has the same times.
  for (const phase of [text].flat()) {
    const effect = plain(phase)
    if (rule.ms === 'stun') expect(effect).toMatch(/recovers from Stun/)
    else expect(effect).toMatch(seconds(rule.ms as number))
    if (rule.everyMs)
      expect(effect).toMatch(
        new RegExp(`every ${`${rule.everyMs / 1000}`.replace('.', '\\.')}s`)
      )
    if (rule.fullMs) expect(effect).toMatch(seconds(rule.fullMs))
    if (rule.growEveryMs) expect(effect).toMatch(seconds(rule.growEveryMs))
    if (rule.oncePerAction)
      expect(effect).toMatch(
        /once (per|during each)|uses an EX Special Attack and deals|deals Physical DMG with an EX/i
      )
    if (rule.timers === 'separate')
      expect(effect).toMatch(/calculated separately/)
    else if (/calculated separately/.test(effect))
      // Kaboom the Cannon also limits stacks to one per member, and Woodpecker
      // Electro to one per kind of attack.
      expect(['member', 'trigger', undefined]).toContain(rule.timers)
  }
})

type On = Extract<EffectRule, { on: unknown }>
const kits = [...list(kitRules), ...list(kitStates)].flatMap(
  ([key, condition, rule]) =>
    'on' in rule ? [[key as CharacterKey, condition, rule] as const] : []
)
const triggersOf = ({ on, prolong, end }: On) => [
  ...on,
  ...(prolong ? [prolong.on] : []),
  ...(end?.on ?? []),
]

it.each(kits)('starts %s %s with existing rows', (key, _, rule) => {
  const names = Object.keys(formulaCatalog[key] ?? {})
  for (const trigger of triggersOf(rule)) {
    if ('row' in trigger)
      for (const row of trigger.row)
        expect(
          names.some((n) => n === row || n.replace(/_\d+$/, '') === row),
          row
        ).toBe(true)
    if (trigger.with)
      expect({ ...kitRules[key], ...kitStates[key] }).toHaveProperty(
        trigger.with
      )
  }
})

/**
 * Times that follow from others in the text, or that only recordings show.
 * kitRules.ts explains them.
 */
const derived = new Set([
  'Aria fandomPower',
  'Cissia venom',
  'Corin charge',
  'Grace exSpecialHit',
  'Harumasa electro_blitz',
  'Jane passion',
  'JuFufu tigers_roar_hit',
  'Burnice exSpecial_active',
  'Kafka no_electric_anomaly',
  'Koleda charge',
  'Manato consumingHp_consecutiveStrikes',
  'Manato moltenEdge',
  'Miyabi fallen_frost',
  'NangongYu preciseCharging',
  'Norma topHat',
  'PanYinhu depleted_qi',
  'Rina minions_onField',
  'Robin accentBeat',
  'Robin guardianAria',
  'Soldier11 charge_consumed',
  'StarlightBilly turbocharged',
  'Yidhari etherVeil',
  'Yuzuha sweet_scare',
])
it.each(kits.filter(([key, condition]) => !derived.has(`${key} ${condition}`)))(
  'states the times of %s %s',
  (key, _, rule) => {
    const text = plain(locale(`char_${key}`))
    const times = [
      rule.ms,
      rule.everyMs,
      rule.prolong?.ms,
      rule.end?.lingerMs,
      rule.extend && 'capMs' in rule.extend ? rule.extend.capMs : undefined,
      ...rule.on.map(({ ms, mindscape }) =>
        // A Mindscape can state only what it adds.
        mindscape &&
        typeof ms === 'number' &&
        typeof rule.ms === 'number' &&
        !seconds(ms).test(text)
          ? ms - rule.ms
          : ms
      ),
    ]
    expect(
      times.filter(
        (ms) => typeof ms === 'number' && ms && !seconds(ms).test(text)
      )
    ).toEqual([])
  }
)

it.each(Object.entries(kitFollowUps))(
  'starts attacks of %s that exist',
  (name, all) => {
    const key = name as CharacterKey
    for (const followUp of all) {
      const owner =
        'on' in followUp && followUp.dealtByTrigger ? 'Soldier11' : key
      expect(() => damageRef(owner, followUp.row)).not.toThrow()
      const needs =
        'on' in followUp ? followUp.on.map((t) => t.with) : [followUp.while]
      for (const need of needs)
        if (typeof need === 'string')
          expect({ ...kitRules[key], ...kitStates[key] }).toHaveProperty(need)
      if ('stunRow' in followUp && followUp.stunRow) {
        const { stunRow } = followUp
        expect(() => damageRef(key, stunRow)).not.toThrow()
      }
    }
  }
)

it('times what Anomalies do to the enemy', () => {
  for (const { condition, rule } of enemyRules) {
    const setting = getConditional('anomaly', condition)!
    const state = 'while' in rule && rule.while
    const choices =
      typeof state === 'object' && 'contaminatedBy' in state
        ? state.contaminatedBy
        : []
    // An attribute that the setting lacks would switch on another one.
    expect(setting.type === 'list' ? setting.list : []).toEqual(choices)
  }
})

it('leaves an effect to the player if the kit is not what causes it', () => {
  // Anyone can stand behind the enemy, but only Nekomata counts as doing so.
  const behind = wengineRules.SteelCushion!['hit_behind']
  expect(ruleFor('Corin', behind)).toBeUndefined()
  expect(ruleFor('Nekomata', behind)).toBe(behind)
  // Only kits activate an Ether Veil.
  const veil = discRules.WhiteWaterBallad
  for (const rule of Object.values(veil!))
    expect(ruleFor('Corin', rule)).toBe(rule)
})

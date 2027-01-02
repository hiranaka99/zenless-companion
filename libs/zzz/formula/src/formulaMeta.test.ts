import { describe, expect, it } from 'vitest'
import { formulaMetaKey, parseAbilityHitFromName } from './formulaMeta'

describe('formulaMetaKey', () => {
  it('builds colon keys only when ambiguous', () => {
    expect(formulaMetaKey('BasicAttack_0', 'standardDmg', true)).toBe(
      'BasicAttack_0:standardDmg'
    )
  })

  it('returns the name unchanged without siblings or for other dimensions', () => {
    expect(formulaMetaKey('m6_dmg', 'standardDmg', false)).toBe('m6_dmg')
    expect(formulaMetaKey('anomalyDmgInst', 'anomalyDmg', true)).toBe(
      'anomalyDmgInst'
    )
  })
})

describe('parseAbilityHitFromName', () => {
  it('splits numeric hit suffix', () => {
    expect(parseAbilityHitFromName('BasicAttack_3')).toEqual({
      abilityKey: 'BasicAttack',
      hitIndex: '3',
    })
  })

  it('strips aftershock name suffix before resolving ability key', () => {
    expect(parseAbilityHitFromName('UltimateVoidstrike_aftershock0')).toEqual({
      abilityKey: 'UltimateVoidstrike',
    })
  })
})

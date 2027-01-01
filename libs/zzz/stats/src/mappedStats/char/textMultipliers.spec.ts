import alice, { data_gen as aliceText } from './maps/Alice'
import anton, { data_gen as antonText } from './maps/Anton'
import { data_gen as ariaText } from './maps/Aria'
import burnice, { data_gen as burniceText } from './maps/Burnice'
import vivian, { data_gen as vivianText } from './maps/Vivian'
import aria from './team/Aria'

// The maps hold these multipliers from the game data, because the skill text
// can show the same damage in two ways: as a share of the original Anomaly, as
// in 3.4, or as a multiplier of ATK. These tests fail if an update changes a
// value in the text. Then check the game data before changing the map.

/** Anomaly multipliers in the order of the skill text */
const anomalies = [
  ['ether', 0.625],
  ['electric', 1.25],
  ['fire', 0.5],
  ['physical', 7.13],
  ['ice', 5],
  ['wind', 12.5],
] as const

/** Whether the text shows `mult`, either way. It rounds shares by up to 7%. */
function shows(text: number, mult: number, anomaly: number) {
  const near = (value: number) => Math.abs(value / mult - 1) < 0.07
  return near(text) || near(text * anomaly)
}

describe('Multipliers held apart from the skill text', () => {
  it.each(anomalies.map(([attribute, mult], i) => ({ attribute, mult, i })))(
    'match Vivian’s $attribute Abloom',
    ({ attribute, mult, i }) => {
      // Per 10 Anomaly Proficiency
      vivian.core.abloom[attribute].forEach((perPoint, level) => {
        const text = vivianText.coreParams[i][level]
        expect(shows(text, perPoint * 10, mult), `${level}: ${text}`).toBe(true)
      })
    }
  )

  it('match Aria’s Abloom', () => {
    // The first number is her Anomaly Proficiency, the last two are the Mastery
    // step and the bonus against Stunned enemies
    const texts = ariaText.coreParams.slice(1, -2)
    expect([1, anomalies.length]).toContain(texts.length)
    expect(new Set(ariaText.coreParams.at(-2))).toEqual(new Set([10]))
    texts.forEach((text, i) => {
      aria.core.abloom.forEach((perPoint, level) => {
        expect(
          shows(text[level], perPoint * 10, anomalies[i][1]),
          `${i}, ${level}: ${text[level]}`
        ).toBe(true)
      })
    })
  })

  it('match Burnice’s Mindscape 6 Burn', () => {
    const text = burniceText.mindscapeParams[5][3]
    expect(shows(text, burnice.m6.additional_burn_dmg, 0.5)).toBe(true)
  })

  // Shares of the original Anomaly in the text and in the game data
  it('match Alice’s and Anton’s shares', () => {
    expect(aliceText.coreParams[1]).toEqual(Array(7).fill(alice.core.dmg))
    expect(antonText.abilityParams[1]).toBe(anton.ability.dmg)
  })
})

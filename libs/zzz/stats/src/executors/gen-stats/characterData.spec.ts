import { getCharactersDetailedJSONData } from '@zenless-companion/zzz/dm'
import aria from '../../mappedStats/char/maps/Aria'
import harumasa from '../../mappedStats/char/maps/Harumasa'
import miyabi from '../../mappedStats/char/maps/Miyabi'
import sunna from '../../mappedStats/char/maps/Sunna'
import { getCharactersData } from './src/characterData'

const text = {
  fandomPower: ['Aria', 'Basic', 'Basic Attack: Perfect Pitch'],
  ariaVeil: ['Aria', 'Chain', 'Ultimate: 100% Energy'],
  sunnaVeil: [
    'Sunna',
    'Special',
    'EX Special Attack: Special Photography Technique',
  ],
  chordination: ['Sunna', 'Special', 'EX Special Attack: Bubblegum Barrage'],
  // HakushinData c89ce79, character/1591.json:271–272,1040–1041.
  tempered: ['Sigrid', 'Chain', 'Chain Attack: Encroaching Ice'],
  block: ['Sigrid', 'Basic', 'Basic Attack: Converging Spear'],
} as const

it.each([
  ['fandomPower', /[\s\S]+/, '', /Aria.*Fandom Power/],
  ['fandomPower', /10%/, '15%', /Aria.*Fandom Power/],
  ['ariaVeil', /[\s\S]+/, '', /Aria.*Ether Veil/],
  ['ariaVeil', /[\s\S]+/, '$&$&', /Aria.*Ether Veil/],
  ['ariaVeil', /50 ATK/, '51 ATK', /Aria.*Ether Veil/],
  ['sunnaVeil', /[\s\S]+/, '', /Sunna.*Ether Veil/],
  ['sunnaVeil', /[\s\S]+/, '$&$&', /Sunna.*Ether Veil/],
  ['sunnaVeil', /50 ATK/, '51 ATK', /Sunna.*Ether Veil/],
  ['chordination', /[\s\S]+/, '', /Sunna.*Angelic Chord-ination/],
  ['chordination', /[\s\S]+/, '$&$&', /Sunna.*Angelic Chord-ination/],
  ['tempered', /[\s\S]+/, '', /Sigrid: missing or ambiguous bonus/],
  ['tempered', /[\s\S]+/, '$&$&', /Sigrid: missing or ambiguous bonus/],
  ['block', /\d+% more Daze/, '99% more Daze', /Sigrid: .* disagrees with/],
] as const)(
  'rejects changed %s text (%s to "%s")',
  (name, pattern, replacement, error) => {
    const characters = structuredClone(getCharactersDetailedJSONData())
    const [key, skill, title] = text[name]
    const description = characters[key].skills[skill].Description.find(
      ({ Name, Desc }) => Name === title && Desc
    )!
    description.Desc = description.Desc!.replace(pattern, replacement)
    expect(() => getCharactersData(characters)).toThrow(error)
  }
)

// The formula tests read only some levels of these. ZZZ 3.4, HakushinData c89ce79
it('reads every Core and Potential level', () => {
  // character/1501.json, Core Passive
  expect(aria.core.stunnedAbloomBonus).toEqual(Array(7).fill(0.5))
  // character/1201.json:2119-2160, "Potential Awakening: Focus"
  expect(harumasa.potential).toEqual({
    atk_: [0, 0, 0.04, 0.06, 0.08, 0.1, 0.12],
    electric_resIgn_: [0, 0, 0.05, 0.075, 0.1, 0.125, 0.15],
  })
  // character/1091.json:1708-1792
  expect(miyabi.core.anomBuildup_).toEqual([
    0.14, 0.15, 0.16, 0.17, 0.18, 0.19, 0.2,
  ])
  // character/1491.json:1569-1653
  expect(sunna.core).toMatchObject({
    max_atk: [525, 615, 705, 795, 885, 975, 1050],
    catsGazeAttack: [1.5, 1.75, 2, 2.25, 2.5, 2.75, 3],
    catsGazeAnomaly: [2.4, 2.8, 3.2, 3.6, 4, 4.4, 4.8],
    catsGazeCritDmg_: [0.8, 0.9, 1, 1.2, 1.3, 1.4, 1.5],
  })
})

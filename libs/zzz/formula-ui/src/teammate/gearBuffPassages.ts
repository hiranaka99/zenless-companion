import type { DiscSetKey, WengineKey } from '@zenless-companion/zzz/consts'
import type * as engines from '@zenless-companion/zzz/formula/meta/wengine/index'

// Zero-based sentences in dm-localization/assets/locales/en/{wengine,disc}_*_gen.json
// (HakushinData c89ce79, ZZZ 3.4). A phase can also have explicit paragraphs.
// Use the same positions across phases, independent of the numbers in the text.
type Sentences = number[]
type ByBuff = Record<string, Sentences>
const passives: Partial<Record<WengineKey, Sentences | ByBuff>> = {
  BashfulDemon: [1],
  BlazingLaurel: [2],
  ChiefSidekick: [2],
  CrimsonMoonCasket: [2],
  DreamlitHearth: [1],
  ElegantVanity: [2],
  HalfSugarBunny: {
    passive_atk_: [1],
    passive_hp_: [1],
    cond_crit_dmg_: [3],
  },
  IceJadeTeapot: [3],
  IridescentStarsong: {
    cond_laceration_dmg_: [1],
    cond_common_dmg_: [4],
  },
  JoyauDore: [4],
  KaboomTheCannon: [0],
  Metanukimorphosis: [1],
  NeonFantasies: [1],
  OdeOfResurrectedWings: [1, 2],
  ReverbMarkI: [0],
  ReverbMarkII: [0],
  ReverbMarkIII: [0],
  RoaringFurnace: [1],
  SpectralGaze: [0],
  SpringEmbrace: [1, 2],
  TheVault: [0],
  Thoughtbop: { team_common_dmg_: [1], team_atk_: [3] },
  TusksOfFury: [1],
  UnfetteredGameBall: [0],
  WeepingCradle: [1, 2],
  YesterdayCalls: [2],
} satisfies {
  [K in WengineKey]?:
    | Sentences
    | Partial<Record<keyof (typeof engines)[K]['buffs'], Sentences>>
}

export const set4Passages: Partial<Record<DiscSetKey, Sentences>> = {
  AstralVoice: [2],
  BloodwingNocturne: [1],
  BunnyInWonderland: [0],
  FreedomBlues: [0],
  KingOfTheSummit: [0],
  MoonlightLullaby: [0],
  ProtoPunk: [0],
  SwingJazz: [0],
}

export function passivePassages(key: WengineKey) {
  const passages = passives[key]
  if (!passages || Array.isArray(passages)) return { all: passages }
  return { all: Object.values(passages).flat(), byBuff: passages }
}

export function gearPassages(text: string | Record<string, string>) {
  // A decimal point inside a phase value never starts a new sentence.
  return typeof text === 'string'
    ? text.split(/(?<=\.)\s+/)
    : Object.values(text)
}

import {
  cmpGE,
  min,
  prod,
  subscript,
  sum,
} from '@zenless-companion/pando/engine'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import dm, { data_gen } from '@zenless-companion/zzz/stats/char/Sunna'
import {
  allBoolConditionals,
  allNumConditionals,
  customHeal,
  enemyDebuff,
  initialStatGrant,
  own,
  ownBuff,
  percent,
  register,
  registerBuff,
  team,
  teamBuff,
} from '../../util'
import { delusionRepriseAtk } from '../delusionReprise'
import { squadEtherVeilOn } from '../squadEtherVeil'
import { focused, focusedGazeBonus } from '../sunnaCatsGaze'
import {
  atSkillLevel,
  entriesForChar,
  registerAllDmgDazeAndAnom,
  summonHitOverride,
} from '../util'

const key: CharacterKey = 'Sunna'
const {
  angelicChordination,
  etherVeil,
  daydreamersCounterpoint,
  otherEtherVeil,
  afterUltimate,
} = allBoolConditionals(key)
const { catsGazeStacks } = allNumConditionals(key, true, 0, dm.m1.max_stacks)

// M2 grants ATK in any Veil, independently of the Cat's Gaze upgrade.
// `otherEtherVeil` stands for any Ether Veil without a toggle of its own.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/9989e32a43348f6d56f28f64a71b1eb9d0b0930a/Data/_unsorted/Summer_Talent_02.json#L81-L172
const inVeil = squadEtherVeilOn(otherEtherVeil)

// property(Attack) reads initial ATK. The grant remains fractional up to the cap.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/9989e32a43348f6d56f28f64a71b1eb9d0b0930a/Data/_unsorted/Summer_UniqueSkill.json#L215-L224
const { amount: coreAtk, objective } = initialStatGrant({
  stat: 'atk',
  grant: 'atk',
  cap: subscript(own.char.core, dm.core.max_atk),
  scale: percent(subscript(own.char.core, dm.core.atk_)),
})

// Focused Creation! reads property(Attack) and forces CRIT on Sunna’s hits.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/9989e32a43348f6d56f28f64a71b1eb9d0b0930a/Data/_unsorted/Summer_Talent_04.json#L66-L134
const focusedCritDmg = min(
  percent(dm.m6.max_crit_dmg_),
  prod(own.initial.atk, percent(dm.m6.crit_dmg_per_atk_))
)

// Sunna counts once for her faction. A hit inside Delusion Reprise refreshes
// the enemy debuff, which can outlast the Veil.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/9989e32a43348f6d56f28f64a71b1eb9d0b0930a/Data/_unsorted/Summer_MathSkill.json#L209-L237
const counterpoint = cmpGE(
  sum(
    team.common.count.withSpecialty('attack'),
    team.common.count.withFaction(data_gen.faction)
  ),
  2,
  // It counts for Veil Vulnerability without a Stun too: with it, 335 recorded
  // hits on an enemy that wasn't Stunned had 210% inside the Verdict, not 180%.
  // https://assets.analytics.moe/runs/run_1796128096227_twcqjxi/combat-log.json
  daydreamersCounterpoint.ifOn(percent(dm.ability.stun_))
)

const sheet = register(
  key,
  entriesForChar(data_gen),
  objective,
  ...registerAllDmgDazeAndAnom(
    key,
    dm,
    // Bubblegum deals this hit and inherits Sunna's initial ATK, so combat ATK
    // buffs on the squad's Agents don't reach it. It has no CRIT Rate or DMG Bonus
    // either: none of its 2,031 hits in 16 combat logs of the 3.3.4 to 3.5.3
    // betas was critical, and none had a bonus of hers. Her Special and EX Special
    // hits stay on final ATK: Bubblegum's part of them is sent back to Sunna and
    // plays as her own attack events.
    // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L278
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/_unsorted/Summer_SummonCat_Normal.json#L5-L12
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/_unsorted/Summer_Cat_AttackCostManager.json#L5-L261
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/_unsorted/Summer_AttackManager.json#L5-L172
    summonHitOverride(
      dm,
      'basic',
      'BasicAttackNaughtyCatSpotted',
      0,
      { attribute: data_gen.attribute, damageType1: 'basic' },
      { atk: own.initial.atk }
    )
  ),
  // Heals the whole squad. The formula's shape is from the dump, whose numbers
  // are placeholders; the skill text has the real ones.
  // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1206-L1207
  // https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/_unsorted/Summer_ExQTE_RecoverHP.json#L30-L44
  customHeal(
    'ultimate_heal',
    atSkillLevel(own.char.chain, { base: -50, perLevel: 250 })
  ),
  registerBuff(
    'core_atk',
    teamBuff.combat.atk.add(angelicChordination.ifOn(coreAtk))
  ),
  registerBuff(
    'etherVeil_atk',
    teamBuff.combat.atk.add(
      delusionRepriseAtk(key, etherVeil, dm.etherVeil.atk)
    )
  ),
  registerBuff('ability_stun_', enemyDebuff.common.stun_.add(counterpoint)),
  registerBuff(
    'm1_defRed_',
    enemyDebuff.common.defRed_.add(
      cmpGE(
        own.char.mindscape,
        1,
        prod(min(catsGazeStacks, dm.m1.max_stacks), percent(dm.m1.defRed_))
      )
    )
  ),
  registerBuff(
    'm2_atk_',
    teamBuff.combat.atk_.add(
      cmpGE(own.char.mindscape, 2, cmpGE(inVeil, 1, percent(dm.m2.atk_)))
    ),
    cmpGE(own.char.mindscape, 2, 'infer', '')
  ),
  registerBuff(
    'm4_common_dmg_',
    teamBuff.combat.common_dmg_.add(
      cmpGE(
        own.char.mindscape,
        4,
        afterUltimate.ifOn(percent(dm.m4.common_dmg_))
      )
    )
  ),
  ownBuff.common.guaranteedCrit.add(focused),
  registerBuff(
    'm6_crit_dmg_',
    ownBuff.combat.crit_dmg_.add(prod(focused, focusedCritDmg))
  ),
  // Display the squad bonus here. Only the named hits in catsGaze apply it.
  registerBuff(
    'm6_catsGazeDmg_',
    teamBuff.combat.common_dmg_.add(focusedGazeBonus),
    cmpGE(own.char.mindscape, 6, 'infer', ''),
    true,
    false
  )
)
export default sheet

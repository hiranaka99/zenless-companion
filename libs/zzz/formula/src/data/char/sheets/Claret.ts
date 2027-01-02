import {
  cmpEq,
  cmpGE,
  prod,
  subscript,
  sum,
} from '@zenless-companion/pando/engine'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import dm, { data_gen } from '@zenless-companion/zzz/stats/char/Claret'
import {
  allBoolConditionals,
  allNumConditionals,
  own,
  ownBuff,
  percent,
  register,
  registerBuff,
  type TagMapNodeEntries,
  target,
  team,
  teamBuff,
} from '../../util'
import {
  dmgDazeAndAnomOverride,
  entriesForChar,
  getBaseTag,
  listHitBonus,
  registerAllDmgDazeAndAnom,
} from '../util'

const key: CharacterKey = 'Claret'
const baseTag = getBaseTag(data_gen)

const { char } = own

const {
  crimsonInscription,
  lacerationTriggered,
  leapDodge,
  remnantEdge,
  subduingAxeDodge,
} = allBoolConditionals(key)

// Each dodge listener removes its own bonus. In the matched Hati trials
// (#12 Q6) neither window boosted the consecutive slashes. A late retreat
// left earlier axe hits unchanged. Weight the total by the remaining hits
// using the eight equal shares in combat/actions/Claret_gen.json (Starforging2ndHit).
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1611.json#L2102
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/1be2b6eb2629aa62fca00dced05bb6f3e299f070/Data/_unsorted/Claret_UniqueSkill.json#L21-L58
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/1be2b6eb2629aa62fca00dced05bb6f3e299f070/Data/_unsorted/Claret_UniqueSkill.json#L223-L247
const axeHits = 8
const { retreatHits } = allNumConditionals(key, true, 0, axeHits)
const core_retreat_dmg_ = ownBuff.combat.dmg_.addWithDmgType(
  'basic',
  prod(retreatHits, percent(dm.core.dmg_ / axeHits))
)
const core_leap_dmg_ = ownBuff.combat.dmg_.addWithDmgType(
  'basic',
  leapDodge.ifOn(percent(dm.core.dmg_))
)
const core_subduingAxe_dmg_ = ownBuff.combat.dmg_.addWithDmgType(
  'basic',
  subduingAxeDodge.ifOn(percent(dm.core.dmg_))
)
const m4_basic_dmg_ = ownBuff.combat.dmg_.addWithDmgType(
  'basic',
  cmpGE(char.mindscape, 4, percent(dm.m4.dmg_))
)
const m4_chain_dmg_ = ownBuff.combat.dmg_.addWithDmgType(
  'chain',
  cmpGE(char.mindscape, 4, percent(dm.m4.dmg_))
)
const m4_ult_dmg_ = ownBuff.combat.dmg_.addWithDmgType(
  'ult',
  cmpGE(char.mindscape, 4, percent(dm.m4.dmg_))
)

const starforging = (hit: number, ...bonuses: TagMapNodeEntries) =>
  dmgDazeAndAnomOverride(
    dm,
    'basic',
    'BasicAttackBloodbloomOathStarforging',
    hit,
    { ...baseTag, damageType1: 'basic' },
    'def',
    ...bonuses
  )

const sheet = register(
  key,
  entriesForChar(data_gen),

  ...registerAllDmgDazeAndAnom(
    key,
    dm,
    starforging(1, ...core_retreat_dmg_),
    starforging(2, ...m4_basic_dmg_),
    starforging(3, ...m4_basic_dmg_, ...core_leap_dmg_),
    dmgDazeAndAnomOverride(
      dm,
      'basic',
      'BasicAttackBloodbloomOathSubduingAxe',
      0,
      { ...baseTag, damageType1: 'basic' },
      'def',
      ...core_subduingAxe_dmg_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'special',
      'SpecialAttackBloodbloomOathCleavingGoldAndIron',
      2,
      { ...baseTag, damageType1: 'maim' },
      'def'
    ),
    dmgDazeAndAnomOverride(
      dm,
      'chain',
      'ChainAttackBloodbloomOathResonantBloodPact',
      0,
      { ...baseTag, damageType1: 'chain' },
      'def',
      ...m4_chain_dmg_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'chain',
      'UltimateBloodbloomOathTrialAfterTrial',
      0,
      { ...baseTag, damageType1: 'ult' },
      'def',
      ...m4_ult_dmg_
    )
  ),

  registerBuff(
    'core_initial_crit_',
    ownBuff.initial.crit_.add(
      prod(
        own.initial.crit_dmg_,
        1 / dm.core.initial_crit_dmg_,
        percent(dm.core.initial_crit_)
      )
    )
  ),
  registerBuff(
    'core_crit_',
    ownBuff.combat.crit_.add(
      crimsonInscription.ifOn(percent(subscript(char.core, dm.core.crit_)))
    )
  ),
  registerBuff(
    'core_gashBuildup_',
    ownBuff.combat.gashBuildup_.add(
      crimsonInscription.ifOn(
        percent(subscript(char.core, dm.core.gashBuildup_))
      )
    )
  ),
  listHitBonus('core_retreat_dmg_', core_retreat_dmg_),
  listHitBonus('core_leap_dmg_', core_leap_dmg_),
  listHitBonus('core_subduingAxe_dmg_', core_subduingAxe_dmg_),
  // "all Armorer Agents in the squad enter Remnant Edge". The game checks the
  // specialty of each squad member, not only of Claret:
  // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1611.json#L2103
  // https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/_unsorted/Claret_MathSkill.json#L100-L158
  registerBuff(
    'ability_laceration_dmg_',
    teamBuff.combat.laceration_dmg_.add(
      cmpGE(
        sum(
          team.common.count.withSpecialty('stun'),
          team.common.count.withSpecialty('armorer'),
          team.common.count.electric
        ),
        3,
        remnantEdge.ifOn(
          cmpEq(
            target.char.specialty,
            'armorer',
            percent(dm.ability.laceration_dmg_)
          )
        )
      )
    )
  ),
  registerBuff(
    'm1_gashBuildup_',
    ownBuff.combat.gashBuildup_.add(
      cmpGE(
        char.mindscape,
        1,
        lacerationTriggered.ifOn(percent(dm.m1.gashBuildup_))
      )
    )
  ),
  registerBuff(
    'm1_maim_mult_',
    ownBuff.dmg.mv_mult_.addWithDmgType(
      'maim',
      cmpGE(char.mindscape, 1, percent(dm.m1.maim_mult_))
    )
  ),
  // Ignores Electric RES in `OnHitOther`, see libs/zzz/docs/res-and-def-ignore.md:
  // https://git.mero.moe/dimbreath/ZenlessData/src/commit/5683b7f2533e61560378ff27aef418c88034064c/Data/_unsorted/Claret_Talent_02.json#L34-L62
  registerBuff(
    'm2_electric_resIgn_',
    ownBuff.combat.direct_resIgn_.electric.add(
      cmpGE(
        char.mindscape,
        2,
        crimsonInscription.ifOn(percent(dm.m2.electric_resIgn_))
      )
    )
  ),
  listHitBonus('m4_basic_dmg_', m4_basic_dmg_),
  listHitBonus('m4_chain_dmg_', m4_chain_dmg_),
  listHitBonus('m4_ult_dmg_', m4_ult_dmg_)
)
export default sheet

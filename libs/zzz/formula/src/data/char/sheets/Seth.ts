import {
  cmpGE,
  min,
  prod,
  subscript,
  sum,
} from '@zenless-companion/pando/engine'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import dm, { data_gen } from '@zenless-companion/zzz/stats/char/Seth'
import {
  allBoolConditionals,
  customShield,
  enemyDebuff,
  hitBuffs,
  namedEntries,
  own,
  ownBuff,
  percent,
  register,
  registerBuff,
  team,
  teamBuff,
} from '../../util'
import { partBuffsOverride } from '../partDmg'
import {
  dmgDazeAndAnomOverride,
  entriesForChar,
  listHitBonus,
  registerAllDmgDazeAndAnom,
} from '../util'

const key: CharacterKey = 'Seth'
const baseTag = { attribute: data_gen.attribute }

const { char } = own

const { shield_active, chain_finish_hit } = allBoolConditionals(key)

const m2_basic_electric_anomBuildup_ =
  ownBuff.combat.anomBuildup_.electric.addWithDmgType(
    'basic',
    cmpGE(char.mindscape, 2, percent(dm.m2.electric_anomBuildup_))
  )
const m4_defensiveAssist_dazeInc_ = ownBuff.combat.dazeInc_.addWithDmgType(
  'defensiveAssist',
  cmpGE(char.mindscape, 4, percent(dm.m4.dazeInc_))
)

// M2 covers three consecutive strikes and both finishing hits. Only 02_02
// gains 500% combat ATK, guaranteed CRIT and 60% CRIT DMG at M6.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/1be2b6eb2629aa62fca00dced05bb6f3e299f070/Data/JsonBytes/NewAbility/AvatarAbility/SethAbility/Seth_Talent_02.json#L24-L41
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/1be2b6eb2629aa62fca00dced05bb6f3e299f070/Data/JsonBytes/NewAbility/AvatarAbility/SethAbility/Seth_Talent_04.json#L16-L69
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1271.json#L1615
// Training (#12 Q39), Basic Lv. 5: 3 × 176, then 117 and 2,034 CRIT.
// 117 / (3 × 176) × 522 / 578.6 ≈ 20% of the base finisher. Assume the
// same split for growth. Integer damage cannot establish exact shares.
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1271.json#L487-L525
const [strikes, finish] = dm.basic.BasicAttackLightningStrikeElectrified
const parts = [0.2, 0.8].map((share) => ({
  ...finish,
  DamagePercentage: finish.DamagePercentage * share,
  DamagePercentageGrowth: finish.DamagePercentageGrowth * share,
}))
const m6_finishingMove_addlMult_ = ownBuff.combat.addlMult_.add(
  cmpGE(char.mindscape, 6, percent(dm.m6.dmg))
)
const guaranteedCrit = cmpGE(char.mindscape, 6, percent(1))
const m6_crit_ = ownBuff.combat.crit_.add(guaranteedCrit)
const m6_crit_dmg_ = ownBuff.combat.crit_dmg_.add(
  cmpGE(char.mindscape, 6, percent(dm.m6.crit_dmg_))
)

const sheet = register(
  key,
  entriesForChar(data_gen),

  ...registerAllDmgDazeAndAnom(
    key,
    dm,
    // Basic attack lightning strike hits 1-3 are physical
    ...[0, 1, 2].map((hit) =>
      dmgDazeAndAnomOverride(
        dm,
        'basic',
        'BasicAttackLightningStrike',
        hit,
        { damageType1: 'basic' },
        'atk'
      )
    ),
    // Dash attack is electric
    dmgDazeAndAnomOverride(
      dm,
      'dodge',
      'DashAttackThunderAssault',
      0,
      { damageType1: 'dash' },
      'atk'
    ),
    dmgDazeAndAnomOverride(
      dm,
      'basic',
      'BasicAttackLightningStrikeElectrified',
      0,
      { ...baseTag, damageType1: 'basic' },
      'atk',
      ...m2_basic_electric_anomBuildup_
    ),
    partBuffsOverride(
      {
        ...dm,
        basic: {
          BasicAttackLightningStrikeElectrified: [
            strikes,
            { ...finish, parts },
          ],
        },
      },
      'basic',
      'BasicAttackLightningStrikeElectrified',
      1,
      { ...baseTag, damageType1: 'basic' },
      1,
      m6_finishingMove_addlMult_,
      ...namedEntries(
        'm6_crit_',
        ownBuff.common.guaranteedCrit.add(guaranteedCrit)
      ),
      m6_crit_dmg_
    ),
    ...[0, 1, 2].map((hit) =>
      dmgDazeAndAnomOverride(
        dm,
        'assist',
        'DefensiveAssistThundershield',
        hit,
        { ...baseTag, damageType1: 'defensiveAssist' },
        'atk',
        ...m4_defensiveAssist_dazeInc_
      )
    )
  ),

  hitBuffs(
    'BasicAttackLightningStrikeElectrified_1',
    m2_basic_electric_anomBuildup_
  ),

  // The shield scales on initial ATK (`property(Attack)`):
  // https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/JsonBytes/NewAbility/AvatarAbility/SethAbility/Seth_UniqueSkill.json#L48-L63
  // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1271.json#L1565
  ...customShield(
    'core_shield',
    prod(
      min(
        dm.core.max_shield,
        prod(own.initial.atk, percent(subscript(char.core, dm.core.shield)))
      ),
      cmpGE(
        char.mindscape,
        1,
        sum(percent(dm.m1.shield_), percent(1)),
        percent(1)
      )
    )
  ),

  registerBuff(
    'core_anomProf',
    teamBuff.combat.anomProf.add(
      shield_active.ifOn(percent(subscript(char.core, dm.core.anomProf)))
    )
  ),
  registerBuff(
    'ability_anomBuildupRes_',
    enemyDebuff.common.anomBuildupRes_.add(
      cmpGE(
        sum(
          team.common.count.electric,
          team.common.count.withFaction(
            'CriminalInvestigationSpecialResponseTeam'
          )
        ),
        3,
        chain_finish_hit.ifOn(percent(-dm.ability.anomBuildupRes_))
      )
    )
  ),
  listHitBonus(
    'm2_basic_electric_anomBuildup_',
    m2_basic_electric_anomBuildup_
  ),
  listHitBonus('m4_defensiveAssist_dazeInc_', m4_defensiveAssist_dazeInc_),
  listHitBonus('m6_finishingMove_addlMult_', m6_finishingMove_addlMult_, 6),
  listHitBonus('m6_crit_', m6_crit_, 6),
  listHitBonus('m6_crit_dmg_', m6_crit_dmg_, 6)
)
export default sheet

import {
  cmpGE,
  type NumNode,
  prod,
  subscript,
  sum,
  sumfrac,
} from '@zenless-companion/pando/engine'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import dm, { data_gen } from '@zenless-companion/zzz/stats/char/Corin'
import type { SkillParam } from '@zenless-companion/zzz/stats/character'
import { isStunned } from '../../common/enemy'
import {
  allBoolConditionals,
  allNumConditionals,
  enemyDebuff,
  hitDmgMult,
  hitDmgPart,
  namedEntries,
  own,
  ownBuff,
  percent,
  register,
  registerBuff,
  team,
} from '../../util'
import {
  dmgDazeAndAnomOverride,
  entriesForChar,
  listHitBonus,
  partShare,
  registerAllDmgDazeAndAnom,
} from '../util'

const key: CharacterKey = 'Corin'

const { char } = own

const { chain_ult_hit } = allBoolConditionals(key)
const { exSpecial_chain_ult_hits } = allNumConditionals(
  key,
  true,
  0,
  dm.m2.stacks
)
const { charge } = allNumConditionals(key, true, 0, dm.m6.stacks)

const extended_slash_dmg_ = percent(
  subscript(char.core, dm.core.extended_slash_dmg_)
)
const core_common_dmg_ = ownBuff.combat.common_dmg_.add(extended_slash_dmg_)

/**
 * The part of these rows that is the extended slash. HakushinData only has their
 * totals, so it comes from which hits had the Core Passive in three recorded
 * fights. Their DMG Multipliers add up to the totals.
 */
const slashShares = {
  BasicAttackWipeout_4: 5 / 6,
  DashAttackOopsyDaisy_0: 0.9,
  ChainAttackSorry_0: 0.275,
  UltimateVeryVerySorry_0: 0.525,
  AssistFollowUpQuickSweep_0: 0.44,
}
const coreOn = (row: keyof typeof slashShares) =>
  namedEntries(
    'core_common_dmg_',
    ownBuff.combat.common_dmg_.add(
      prod(extended_slash_dmg_, percent(slashShares[row]))
    )
  )

// The game adds this ATK to the Base DMG of the chainsaw detonations
// (`Actor_AddedAttackDelta`), so it takes each hit's attribute, damage type and
// bonuses:
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/JsonBytes/NewAbility/AvatarAbility/CorinAbility/Corin_Talent_04.json#L105-L168
// The sixth hit listed there, `Branch_03`, matches none of the skills Mindscape 6
// names. It appears to come from a card, so it is left out:
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/JsonBytes/NewAbility/AvatarAbility/CorinAbility/Corin_Card_S_02.json#L272-L286
// The 3% and 40 stacks are from HakushinData:
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1061.json#L1738
const m6_charge_mult = cmpGE(
  char.mindscape,
  6,
  prod(hitDmgMult(dm.m6.dmg), hitDmgPart('chargeCount', charge))
)
const m6_detonation_addlMult_ = ownBuff.combat.addlMult_.add(m6_charge_mult)

/**
 * The Core Passive on a hit row that also has the detonation. In her own skills
 * the game gives it to the slashes only, so none of it may reach the Charge DMG
 * that `m6_detonation_addlMult_` adds to the same row:
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/JsonBytes/NewAbility/AvatarAbility/CorinAbility/Corin_UniqueSkill.json#L24-L80
 * @param share What part of the row's DMG Multiplier the slash is
 */
const coreWithDetonation = (
  row: SkillParam,
  skill: 'dodge' | 'assist',
  share: number | NumNode
) => {
  const rowMult = sum(
    percent(row.DamagePercentage),
    prod(sum(char[skill], -1), percent(row.DamagePercentageGrowth))
  )
  return ownBuff.combat.common_dmg_.add(
    prod(extended_slash_dmg_, share, sumfrac(rowMult, m6_charge_mult))
  )
}

// These rows add up two skills. In the same fights, the first one was the
// extended slash (#466).
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1061.json
const dodgeCounter = dm.dodge.DodgeCounterNope[0]
const core_dodgeCounter_common_dmg_ = coreWithDetonation(
  dodgeCounter,
  'dodge',
  partShare(dodgeCounter, 0, 'dmg', 'dodge')
)
const quickAssist = dm.assist.QuickAssistEmergencyMeasures[0]
const core_quickAssist_common_dmg_ = coreWithDetonation(
  quickAssist,
  'assist',
  partShare(quickAssist, 0, 'dmg', 'assist')
)
const core_assistFollowUp_common_dmg_ = coreWithDetonation(
  dm.assist.AssistFollowUpQuickSweep[0],
  'assist',
  percent(slashShares.AssistFollowUpQuickSweep_0)
)

const sheet = register(
  key,
  entriesForChar(data_gen),

  ...registerAllDmgDazeAndAnom(
    key,
    dm,
    dmgDazeAndAnomOverride(
      dm,
      'basic',
      'BasicAttackWipeout',
      2,
      { damageType1: 'basic' },
      'atk',
      core_common_dmg_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'basic',
      'BasicAttackWipeout',
      4,
      { damageType1: 'basic' },
      'atk',
      ...coreOn('BasicAttackWipeout_4')
    ),
    dmgDazeAndAnomOverride(
      dm,
      'dodge',
      'DashAttackOopsyDaisy',
      0,
      { damageType1: 'dash' },
      'atk',
      ...coreOn('DashAttackOopsyDaisy_0')
    ),
    dmgDazeAndAnomOverride(
      dm,
      'dodge',
      'DodgeCounterNope',
      0,
      { damageType1: 'dodgeCounter' },
      'atk',
      core_dodgeCounter_common_dmg_,
      m6_detonation_addlMult_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'special',
      'SpecialAttackCleanSweep',
      1,
      { damageType1: 'special' },
      'atk',
      core_common_dmg_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'special',
      'SpecialAttackCleanSweep',
      2,
      { damageType1: 'special' },
      'atk',
      m6_detonation_addlMult_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'special',
      'EXSpecialAttackSkirtAlert',
      1,
      { damageType1: 'exSpecial' },
      'atk',
      core_common_dmg_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'special',
      'EXSpecialAttackSkirtAlert',
      2,
      { damageType1: 'exSpecial' },
      'atk',
      m6_detonation_addlMult_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'chain',
      'ChainAttackSorry',
      0,
      { damageType1: 'chain' },
      'atk',
      ...coreOn('ChainAttackSorry_0')
    ),
    dmgDazeAndAnomOverride(
      dm,
      'chain',
      'UltimateVeryVerySorry',
      0,
      { damageType1: 'ult' },
      'atk',
      ...coreOn('UltimateVeryVerySorry_0')
    ),
    dmgDazeAndAnomOverride(
      dm,
      'assist',
      'QuickAssistEmergencyMeasures',
      0,
      { damageType1: 'quickAssist' },
      'atk',
      core_quickAssist_common_dmg_,
      m6_detonation_addlMult_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'assist',
      'AssistFollowUpQuickSweep',
      0,
      { damageType1: 'assistFollowUp' },
      'atk',
      core_assistFollowUp_common_dmg_,
      m6_detonation_addlMult_
    )
  ),

  listHitBonus('core_common_dmg_', core_common_dmg_),
  listHitBonus('core_dodgeCounter_common_dmg_', core_dodgeCounter_common_dmg_),
  listHitBonus('core_quickAssist_common_dmg_', core_quickAssist_common_dmg_),
  listHitBonus(
    'core_assistFollowUp_common_dmg_',
    core_assistFollowUp_common_dmg_
  ),
  registerBuff(
    'ability_common_dmg_',
    ownBuff.combat.common_dmg_.add(
      cmpGE(
        sum(
          team.common.count.physical,
          team.common.count.withFaction('VictoriaHousekeepingCo')
        ),
        3,
        isStunned.ifOn(percent(dm.ability.common_dmg_))
      )
    )
  ),
  registerBuff(
    'm1_common_dmg_',
    ownBuff.combat.common_dmg_.add(
      cmpGE(char.mindscape, 1, chain_ult_hit.ifOn(percent(dm.m1.common_dmg_)))
    )
  ),
  registerBuff(
    'm2_physical_resRed_',
    enemyDebuff.common.resRed_.physical.add(
      cmpGE(
        char.mindscape,
        2,
        prod(exSpecial_chain_ult_hits, percent(dm.m2.physical_resRed_))
      )
    )
  ),
  listHitBonus('m6_detonation_addlMult_', m6_detonation_addlMult_, 6)
)
export default sheet

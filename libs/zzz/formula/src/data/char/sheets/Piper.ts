import {
  cmpGE,
  min,
  prod,
  subscript,
  sum,
} from '@zenless-companion/pando/engine'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import dm, { data_gen } from '@zenless-companion/zzz/stats/char/Piper'
import {
  allNumConditionals,
  namedEntries,
  own,
  ownBuff,
  percent,
  register,
  registerBuff,
  team,
  teamBuff,
} from '../../util'
import {
  dmgDazeAndAnomOverride,
  entriesForChar,
  listHitBonus,
  registerAllDmgDazeAndAnom,
} from '../util'

const key: CharacterKey = 'Piper'

const { char } = own

const { power } = allNumConditionals(key, true, 0, dm.core.stacks + 10) // extra stacks from M1

const powerStacks = min(
  power,
  cmpGE(char.mindscape, 1, dm.core.stacks + 10, dm.core.stacks)
)
const m2_smash_dmg = cmpGE(
  char.mindscape,
  2,
  sum(
    percent(dm.m2.physical_dmg_),
    prod(powerStacks, percent(dm.m2.extra_physical_dmg_))
  )
)
const m2_physical_dmg_ = ownBuff.combat.dmg_.physical.add(m2_smash_dmg)
// The game limits it to the last four hits of the Ultimate, events 05 to 07_02.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/ClaraAbility/Clara_Talent_02.json#L46-L76
// Their parts of the DMG Multiplier are the `hit_split` of a recorded fight
// (3.3.4 beta), where they were the same for all three Ultimates.
// https://assets.analytics.moe/runs/run_1791770115104_r4uc9j0/combat-log.json
const ultSmashShare = 0.05848 + 0.070175 + 0.11696 + 0.1462
const ult_physical_dmg_ = namedEntries(
  'm2_physical_dmg_',
  ownBuff.combat.dmg_.physical.add(prod(m2_smash_dmg, percent(ultSmashShare)))
)

const sheet = register(
  key,
  entriesForChar(data_gen),

  ...registerAllDmgDazeAndAnom(
    key,
    dm,
    ...[0, 1, 2].map((hit) =>
      dmgDazeAndAnomOverride(
        dm,
        'special',
        'SpecialAttackOneTrillionTons',
        hit,
        { damageType1: 'special' },
        'atk',
        m2_physical_dmg_
      )
    ),
    dmgDazeAndAnomOverride(
      dm,
      'special',
      'EXSpecialAttackReallyHeavy',
      0,
      { damageType1: 'exSpecial' },
      'atk',
      m2_physical_dmg_
    ),
    dmgDazeAndAnomOverride(
      dm,
      'chain',
      'UltimateHoldOnTight',
      0,
      { damageType1: 'ult' },
      'atk',
      ...ult_physical_dmg_
    )
  ),

  registerBuff(
    'core_physical_anomBuildup_',
    ownBuff.combat.anomBuildup_.physical.add(
      prod(
        powerStacks,
        percent(subscript(char.core, dm.core.physical_anomBuildup_))
      )
    )
  ),
  registerBuff(
    'ability_common_dmg_',
    teamBuff.combat.common_dmg_.add(
      cmpGE(
        sum(
          team.common.count.withSpecialty('anomaly'),
          team.common.count.physical,
          team.common.count.withFaction('SonsOfCalydon')
        ),
        4,
        cmpGE(powerStacks, dm.ability.stack_threshold, dm.ability.common_dmg_)
      )
    )
  ),
  listHitBonus('m2_physical_dmg_', m2_physical_dmg_)
)
export default sheet

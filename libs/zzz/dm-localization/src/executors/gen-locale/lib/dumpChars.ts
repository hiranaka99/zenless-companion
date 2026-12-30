import { dumpFile } from '@zenless-companion/common/pipeline'
import { nameToKey } from '@zenless-companion/common/util'
import {
  type CharacterKey,
  graceHeaderOnlyAbilities,
  juFufuHeaderOnlyAbilities,
  sigridHeaderOnlyAbilities,
} from '@zenless-companion/zzz/consts'
import type { CharacterData } from '@zenless-companion/zzz/dm'
import {
  filterUnbuffedKits,
  getCharactersDetailedJSONData,
  getHitRows,
} from '@zenless-companion/zzz/dm'
import { processText } from './util'

export function dumpChars(fileDir: string) {
  const charNames = {} as Record<CharacterKey, string>
  const requirements = {} as Record<CharacterKey, string>
  const capabilities: Partial<
    Record<
      CharacterKey,
      { baseRequirement?: string; defensiveAssist?: boolean }
    >
  > = {}
  const fullNames = {} as Record<CharacterKey, string>

  Object.entries(getCharactersDetailedJSONData()).forEach(
    ([charKey, charData]) => {
      charNames[charKey] = charData.name
      fullNames[charKey] = charData.fullname
      const skills = getSkillStrings(charKey, charData.skills)
      // Row 1561021 has one unnamed total. Label its damage breakdown for
      // both the calculator and saved Optimize targets in formula index order.
      // https://github.com/hiranaka99/zzz-optimizer/issues/278#issuecomment-7871199967
      if (charKey === 'Velina')
        skills['special']['CondensedCyclone'].params = [
          'Total (6 ticks and finisher)',
          'Single tick',
          'Finisher',
        ]
      // The game shows this row as skill 1181018 / 29 without a name
      // (HakushinData c89ce79, character/1181.json). "Per throw" is our own
      // label, read from the divisor.
      if (charKey === 'Grace')
        skills['special']['SpecialAttackObstructionRemovalCycle'].params = [
          'Per throw',
        ]

      // The squad picker needs every lineup gate without loading every skill.
      const ability = getAbilityStrings(charData.cores)
      const gate =
        typeof ability.desc === 'string' ? ability.desc : ability.desc[0]
      requirements[charKey] = (gate ?? '').replace(/<[^>]*>/g, '').trim()
      // The skill text above normally picks the enhanced kit. Keep a
      // distinct base gate when Potential changes who can activate it.
      const base = Object.values(charData.cores.Level)
        .find((level) => level.Potential.includes(0))
        ?.Desc[1]?.split('\n')[0]
        .replace(/<[^>]*>/g, '')
        .trim()
      const headers = Object.keys(skills['assist'])
      const defensive = headers.some((k) => k.startsWith('DefensiveAssist'))
      const evasive = headers.some((k) => k.startsWith('EvasiveAssist'))
      capabilities[charKey] = {
        baseRequirement:
          base && base !== requirements[charKey] ? base : undefined,
        defensiveAssist: defensive === evasive ? undefined : defensive,
      }
      dumpFile(`${fileDir}/char_${charKey}_gen.json`, {
        name: charData.name,
        fullName: charData.fullname,
        ...skills,
        core: getCoreStrings(charData.cores),
        ability,
        mindscapes: getMindscapeStrings(charData.mindscapes),
        potential: getPotentialStrings(charData.potential),
      })
    }
  )
  dumpFile(`${fileDir}/charCapabilities_gen.json`, capabilities)
  dumpFile(`${fileDir}/charNames_gen.json`, charNames)
  dumpFile(`${fileDir}/charRequirements_gen.json`, requirements)
  dumpFile(`${fileDir}/charFullNames_gen.json`, fullNames)
}

const skillExceptions = new Set([
  'StanceJougen',
  'StanceKagen',
  ...graceHeaderOnlyAbilities,
  ...juFufuHeaderOnlyAbilities,
  'BasicAttackFallingPetalsDownfallFirstForm',
  'BasicAttackFallingPetalsDownfallSecondForm',
  'ChasingThunder',
  'SweepingCyclone',
  'CondensedCyclone',
  ...sigridHeaderOnlyAbilities,
])

function getSkillStrings(charKey: CharacterKey, data: CharacterData['skills']) {
  return Object.fromEntries(
    Object.entries(data).map(([key, { Description }]) => {
      // Headers and hit rows can be separate entries. Normalize each name
      // once, since Corin's Defensive Assist garbles the dash on the header.
      const headers = new Map<string, (typeof Description)[number]>()
      const rows = new Map<string, typeof Description>()
      for (const ability of Description) {
        if (!filterUnbuffedKits(ability)) continue
        const name = nameToKey(ability.Name)
        if (ability.Desc || skillExceptions.has(name))
          headers.set(name, ability)
        if (ability.Param) {
          const group = rows.get(name)
          if (group) group.push(ability)
          else rows.set(name, [ability])
        }
      }
      return [
        `${key.charAt(0).toLowerCase()}${key.slice(1)}`,
        Object.fromEntries(
          Array.from(headers, ([name, ability]) => [
            name,
            {
              name:
                [ability, ...(rows.get(name) ?? [])].find(
                  ({ Name }) => !Name.includes('\ufffd')
                )?.Name ?? ability.Name,
              desc: processText(ability.Desc || ''),
              params: (rows.get(name) ?? [])
                .flatMap((row) => getHitRows(charKey, row))
                .map(({ label }) => `${label} `),
            },
          ])
        ),
      ]
    })
  )
}

function getCoreStrings(data: CharacterData['cores']) {
  return {
    name: Object.values(data.Level).filter(filterUnbuffedKits)[1].Name[0],
    desc: Object.values(data.Level)
      .filter(filterUnbuffedKits)
      .map((level) => processText(level.Desc[0])),
  }
}

function getAbilityStrings(data: CharacterData['cores']) {
  return {
    name: Object.values(data.Level).filter(filterUnbuffedKits)[1].Name[1],
    desc: processText(
      Object.values(data.Level).filter(filterUnbuffedKits)[1].Desc[1]
    ),
  }
}

function getMindscapeStrings(data: CharacterData['mindscapes']) {
  return Object.fromEntries(
    Object.values(data).map((ms) => [
      ms.Level,
      {
        name: ms.Name,
        desc: processText(ms.Desc),
        flavor: processText(ms.Desc2),
      },
    ])
  )
}

function getPotentialStrings(data: CharacterData['potential']) {
  if (Object.keys(data).length === 0) {
    return {}
  }
  const desc = Object.values(data).map((pot) => processText(pot.Desc))
  desc.unshift('')
  return {
    name: Object.values(data).filter((_, i) => i > 0)[0].Name,
    desc,
  }
}

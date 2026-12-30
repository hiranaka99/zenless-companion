import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { createContext, useCallback, useContext } from 'react'
import { useDatabaseContext } from './context'

// CNPRODWin3.4.0_R21614404_S21467143_D21614404. Routine Cleanup quest IDs
// and drops, checked against the handbook and dm/src/dm/disc/discIdMap.json.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/DoubleEliteQuestTemplateTb.json#L1-L413
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/HBEquipBreakMaterialTemplateTb.json#L81-L320
const version = '3.4'

export { version as discLocationVersion }
export type DiscStage = {
  id: string
  sets: readonly [DiscSetKey, DiscSetKey]
}
export const DiscStages = createContext<readonly DiscStage[]>([
  { id: '12251001', sets: ['SwingJazz', 'ChaoticMetal'] },
  { id: '12251002', sets: ['HormonePunk', 'FangedMetal'] },
  { id: '12251003', sets: ['ShockstarDisco', 'ThunderMetal'] },
  { id: '12251004', sets: ['WoodpeckerElectro', 'SoulRock'] },
  { id: '12251005', sets: ['PufferElectro', 'InfernoMetal'] },
  { id: '12251006', sets: ['FreedomBlues', 'PolarMetal'] },
  { id: '12251007', sets: ['ChaosJazz', 'ProtoPunk'] },
  { id: '12251008', sets: ['BranchBladeSong', 'AstralVoice'] },
  { id: '12251009', sets: ['ShadowHarmony', 'PhaethonsMelody'] },
  { id: '12251010', sets: ['YunkuiTales', 'KingOfTheSummit'] },
  { id: '12251011', sets: ['DawnsBloom', 'MoonlightLullaby'] },
  { id: '12251012', sets: ['WhiteWaterBallad', 'ShiningAria'] },
  { id: '12251013', sets: ['BunnyInWonderland', 'NotesFromTheChained'] },
  { id: '12251014', sets: ['WutheringSalon', 'TheSkyAblaze'] },
  { id: '12251015', sets: ['FeatheredFate', 'ThornedRose'] },
  { id: '12251016', sets: ['MonumentOfTheStar', 'BloodwingNocturne'] },
])

export function pairedDiscSet({ sets }: DiscStage, set: DiscSetKey) {
  return sets[0] === set ? sets[1] : sets[0]
}

type DiscLocations = {
  version: string
  locations: DiscStage[]
  issue?: 'unknown' | 'stale' | 'conflict'
}

export function useDiscLocations() {
  const { database } = useDatabaseContext()
  const stages = useContext(DiscStages)
  const gameVersion = useDataEntryBase(
    database.accountData,
    (data) => data.gameVersion
  )
  return useCallback(
    (set: DiscSetKey): DiscLocations => {
      const matches = new Map(
        stages
          .filter((stage) => stage.sets.includes(set))
          .map((stage) => [stage.id, stage])
      )
      if (!matches.size) return { version, locations: [], issue: 'unknown' }
      // Accounts without version metadata see the explicit scope of the source.
      if (gameVersion !== undefined && gameVersion !== version)
        return { version, locations: [], issue: 'stale' }
      // A second stage for a set is fine. Multiple sources for the same
      // quest must agree on its drops, including rows that omit this set.
      let issue: DiscLocations['issue']
      for (const { id, sets } of stages) {
        const match = matches.get(id)
        if (!match || match.sets === sets) continue
        if (
          sets.some((key) => !match.sets.includes(key)) ||
          match.sets.some((key) => !sets.includes(key))
        ) {
          issue = 'conflict'
          matches.delete(id)
        }
      }
      return { version, locations: [...matches.values()], issue }
    },
    [gameVersion, stages]
  )
}

import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { createContext, useCallback, useContext } from 'react'
import type pagePlan from '../../localization/assets/locales/en/page_plan.json'
import { useDatabaseContext } from './context'

// CNPRODWin3.4.0_R21487683_S21467143_D21467143. Routine Cleanup quest IDs
// and drops, checked against the handbook and dm/src/dm/disc/discIdMap.json.
// The English stage names in page_plan.discLocations come from the TextMap.
// Quest 12251016 (Monument of the Star, Bloodwing Nocturne) has no English
// name there. Leave that destination unresolved.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/DoubleEliteQuestTemplateTb.json#L1-L413
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/HBEquipBreakMaterialTemplateTb.json#L81-L320
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/TextMap/TextMap_ENTemplateTb.json#L122902-L122916
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/QuestConfigTemplateTb.json#L176900-L177231
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/TeleportConfigTemplateTb.json#L3491-L3761
const version = '3.4'

export { version as discLocationVersion }
export type DiscStage = {
  id: keyof typeof pagePlan.discLocations.stages
  sets: readonly DiscSetKey[]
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
])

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

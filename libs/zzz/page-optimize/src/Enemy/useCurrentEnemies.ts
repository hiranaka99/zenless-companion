import { type EndgameMode, endgameModes } from '@zenless-companion/zzz/db'
import {
  type FightBuff,
  type Period,
  useCurrentPeriods,
  useEnemies,
} from '@zenless-companion/zzz/db-ui'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { EnemyOption, EnemySection, UnknownEnemy } from './EnemyOption'

type Enemies = NonNullable<ReturnType<typeof useEnemies>['enemies']>

/** One section per mode, its hardest fights first. */
function toSection(
  mode: EndgameMode,
  title: string,
  { fights }: Period,
  { getEnemy }: Enemies,
  levelText: (level: number) => string
): EnemySection {
  // Fights share enemies, and some enemies have several IDs.
  const options = new Map<string, EnemyOption>()
  const unknown = new Map<string, UnknownEnemy>()
  const sorted = [...fights].sort((a, b) => b.level - a.level)
  const top = sorted[0]?.level
  const sameLevel = sorted.every(({ level }) => level === top)
  for (const { name, level, enemies } of sorted)
    for (const id of enemies) {
      const enemy = getEnemy(id, level)
      const key = `${enemy?.key ?? id.name}:${level}`
      const known = options.get(key) ?? unknown.get(key)
      const fight = known?.fight ?? {
        ...(!sameLevel && { level }),
        names: [],
        portrait: id.portrait,
      }
      if (name && name !== id.name && !fight.names.includes(name))
        fight.names.push(name)
      if (known) continue
      if (!enemy) unknown.set(key, { name: id.name, fight })
      else {
        // The DEF only depends on the level in the easier fights.
        const sameDef = getEnemy(id)?.values.def === enemy.values.def
        options.set(key, { enemy, fight, ...(!sameDef && { level }) })
      }
    }
  const all = [...options.values()]
  return {
    id: mode,
    title: sameLevel && fights.length ? `${title} · ${levelText(top)}` : title,
    options: all,
    unknown: [...unknown.values()],
    shown: sameLevel
      ? all.length
      : all.filter(({ fight }) => fight?.level === top).length,
  }
}

export type CurrentEnemies = {
  /** Without those that are missing. Undefined until the table is there. */
  sections?: EnemySection[]
  modeBuffs: { mode: EndgameMode; title: string; buffs: FightBuff[] }[]
  loading: boolean
  /** The names of the modes that could not be loaded. */
  missing: string[]
}

/** The enemies of the current Deadly Assault and Shiyu Defense. */
export function useCurrentEnemies(open: boolean): CurrentEnemies {
  const { t, i18n } = useTranslation('page_optimize')
  const { enemies } = useEnemies(open)
  const periods = useCurrentPeriods(open)
  return useMemo(() => {
    const dates = new Intl.DateTimeFormat(i18n.language, {
      dateStyle: 'medium',
    })
    const nameOf = (mode: EndgameMode) => t(`enemyPicker.modes.${mode}`)
    const current = endgameModes.flatMap((mode) => {
      const period = periods[mode]
      return period ? { mode, period } : []
    })
    return {
      sections:
        enemies &&
        current.map(({ mode, period }) =>
          toSection(
            mode,
            `${nameOf(mode)} · ${dates.formatRange(period.begin, period.end)}`,
            period,
            enemies,
            (level) => t('enemyPicker.level', { level })
          )
        ),
      modeBuffs: current
        .filter(({ period }) => period.buffs.length)
        .map(({ mode, period: { buffs } }) => ({
          mode,
          title: nameOf(mode),
          buffs,
        })),
      loading: endgameModes.some((mode) => periods[mode] === undefined),
      missing: endgameModes
        .filter((mode) => periods[mode] === null)
        .map(nameOf),
    }
  }, [enemies, periods, t, i18n.language])
}

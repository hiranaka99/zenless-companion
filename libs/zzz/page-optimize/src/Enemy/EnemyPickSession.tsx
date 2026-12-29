import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  defaultTeam,
  getTeamEnemy,
  type TeamEnemy,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  pickEnemy,
  useDatabaseContext,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { NoticeSnackbar } from '@zenless-companion/zzz/ui/components'
import {
  createContext,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  enemyPickerId,
  focusSelectedTab,
  settingButton,
  tabId,
} from '../optimizeSections'
import type { EnemyOption } from './EnemyOption'
import { addRecentEnemy } from './recentEnemies'

type LastPick = {
  database: ZzzDatabase
  characterKey: CharacterKey
  name: string
  before: TeamEnemy
  after: TeamEnemy
}

const same = (a: TeamEnemy | undefined, b: TeamEnemy) =>
  JSON.stringify(a) === JSON.stringify(b)
const savedEnemy = ({ database, characterKey }: LastPick) => {
  const team = database.teams.get(characterKey)
  return team && getTeamEnemy(team)
}

/** Fills in the values of an enemy for the Agent of the page. */
export const PickEnemyContext = createContext<(option: EnemyOption) => void>(
  () => {}
)

/**
 * Offers to undo the last pick, on both tabs. Undo is only for the squad that
 * the enemy was picked for, as long as it still has exactly that enemy. So it
 * never replaces a later edit, or the enemy of another Agent.
 */
export function EnemyPickSession({
  characterKey,
  children,
}: {
  characterKey: CharacterKey
  children: ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const enemy = useTeamSlice(characterKey, getTeamEnemy)
  const [last, setLast] = useState<LastPick>()
  const [restored, setRestored] = useState(false)
  if (
    last &&
    (last.database !== database ||
      last.characterKey !== characterKey ||
      !same(enemy, last.after))
  )
    setLast(undefined)

  const pick = useCallback(
    ({ enemy, level }: EnemyOption) => {
      const { teams } = database
      const before = getTeamEnemy(
        teams.get(characterKey) ?? defaultTeam(characterKey)
      )
      const { name } = enemy
      // An outdated tab doesn't save, and the app already shows why.
      if (!teams.setEnemy(characterKey, pickEnemy(before, enemy, level))) return
      const after = getTeamEnemy(teams.get(characterKey)!)
      // Undo keeps it there. It brings back this squad's values, and the player
      // may still want the enemy for another Agent.
      if (after.enemyPreset) addRecentEnemy(after.enemyPreset)
      setRestored(false)
      if (!same(before, after))
        setLast({ database, characterKey, name, before, after })
    },
    [database, characterKey]
  )
  const undo = (last: LastPick) => {
    setLast(undefined)
    if (!same(savedEnemy(last), last.after)) return
    if (last.database.teams.setEnemy(last.characterKey, last.before))
      setRestored(true)
  }
  // Undo takes its own button away.
  useEffect(() => {
    if (!restored) return
    // The editor is in a portal and can still hold focus after Setup hides.
    const builds = document.getElementById(tabId('optimize'))
    if (builds?.ariaSelected === 'true') {
      builds.focus({ preventScroll: true })
      return
    }
    const button =
      document.getElementById(enemyPickerId) ?? settingButton('enemyStats')
    button?.focus({ preventScroll: true })
    focusSelectedTab()
  }, [restored])

  return (
    <PickEnemyContext.Provider value={pick}>
      {children}
      {(last || restored) && (
        <NoticeSnackbar
          // Start the time over for the second message.
          key={restored ? 'restored' : 'picked'}
          autoHideDuration={restored ? 6000 : null}
          // Above the editor, but below the list when it opens again.
          // Next to the settings, or above the search button on narrow windows.
          className="z-45 [--notice-bottom:88px] min-[1024px]:left-[calc(50%+14.5rem)] min-[1024px]:[--notice-bottom:24px]"
          severity="success"
          onClose={() => {
            setLast(undefined)
            setRestored(false)
          }}
        >
          {last
            ? t('enemyPicker.picked', { name: last.name })
            : t('enemyPicker.restored')}
          {last && (
            <Button
              variant="ghost"
              onClick={() => undo(last)}
              className="ml-2 min-h-11 font-bold"
            >
              {t('enemyPicker.undo')}
            </Button>
          )}
        </NoticeSnackbar>
      )}
    </PickEnemyContext.Provider>
  )
}

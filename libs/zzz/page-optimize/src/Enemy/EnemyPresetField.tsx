import { getTeamEnemy } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  usePickedEnemy,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { SearchIcon } from 'lucide-react'
import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { enemyPickerId } from '../optimizeSections'
import { EnemyPicker } from './EnemyPicker'
import { PickEnemyContext } from './EnemyPickSession'

/** The picked enemy by name, and the button to pick one. */
export function EnemyPresetField() {
  const { t } = useTranslation('page_optimize')
  const { key } = useCharacterContext()!
  const picked = usePickedEnemy(useTeamSlice(key, getTeamEnemy))
  const pick = useContext(PickEnemyContext)
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      {picked && (
        <div className="min-w-0">
          <p className="font-semibold text-lg [overflow-wrap:anywhere]">
            {picked.choice.name}
          </p>
          {picked.changed && (
            <p className="text-muted-foreground text-sm">
              {t('enemyPicker.changed')}
            </p>
          )}
        </div>
      )}
      <Button
        id={enemyPickerId}
        variant="outline"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="min-h-11 lg:min-h-9"
      >
        <SearchIcon />
        {t(picked ? 'enemyPicker.change' : 'enemyPicker.choose')}
      </Button>
      <EnemyPicker
        open={open}
        onClose={() => setOpen(false)}
        picked={picked?.choice}
        onPick={(option) => {
          pick(option)
          setOpen(false)
        }}
      />
    </div>
  )
}

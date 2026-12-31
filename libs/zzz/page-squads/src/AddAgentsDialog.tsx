import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useNames } from './useNames'
import { useReturnFocus } from './useReturnFocus'

export function AddAgentsDialog({
  agents,
  simulate,
  onClose,
}: {
  agents: CharacterKey[]
  simulate?: string
  onClose: () => void
}) {
  const { t } = useTranslation('page_squads')
  const { database } = useDatabaseContext()
  const locked = useInventoryLocked()
  const names = useNames()
  const navigate = useNavigate()
  const returnFocus = useReturnFocus()
  const [failed, setFailed] = useState(false)
  function add() {
    if (!database.canEditInventory()) return setFailed(true)
    database.dbMeta.batchEdits(() => {
      for (const key of agents) database.chars.getOrCreate(key)
    })
    if (agents.some((key) => !database.chars.get(key))) return setFailed(true)
    onClose()
    navigate(simulate ? `/simulate/${simulate}` : `/characters/${agents[0]}`)
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card"
        onCloseAutoFocus={returnFocus}
      >
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="font-display font-normal text-3xl text-heading">
            {t('squad.addNamed', { name: names.list(agents.map(names.agent)) })}
          </DialogTitle>
          <DialogDescription>
            {t(simulate ? 'squad.beforeSimulate' : 'squad.beforeOpen')}
          </DialogDescription>
        </DialogHeader>
        {(locked || failed) && <p role="alert">{t('squad.cannotAdd')}</p>}
        <DialogFooter>
          <Button variant="ghost" className="h-11 md:h-9" onClick={onClose}>
            {t('editor.cancel')}
          </Button>
          <Button className="h-11 md:h-9" disabled={locked} onClick={add}>
            {t(simulate ? 'squad.addSimulate' : 'squad.addOpen')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

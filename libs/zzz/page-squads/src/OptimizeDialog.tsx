import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedNamedSquad } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import {
  RadioGroup,
  RadioGroupItem,
} from '@zenless-companion/zzz/kit/radio-group'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { AgentPortrait } from './AgentPortrait'
import { applyToOptimize, planOptimize } from './squads'
import { useNames } from './useNames'
import { useReturnFocus } from './useReturnFocus'

/** Sets the squad of an Agent in Optimize, after saying what it replaces. */
export function OptimizeDialog({
  squad,
  onClose,
}: {
  squad: ICachedNamedSquad
  onClose: () => void
}) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const navigate = useNavigate()
  const { database } = useDatabaseContext()
  const [agent, setAgent] = useState<CharacterKey>(squad.agents[0])
  const [failed, setFailed] = useState(false)
  const id = useId()
  const returnFocus = useReturnFocus()
  const { teammates, bangboo, changesTeammates, changesBangboo } = planOptimize(
    database,
    squad,
    agent
  )
  const name = names.agent(agent)
  const changes = changesTeammates || changesBangboo
  const missing = squad.agents.filter((key) => !database.chars.get(key))

  const agentList = (keys: CharacterKey[]) =>
    names.list(keys.map(names.agent)) || t('use.none')
  const replacesTeammates = changesTeammates && !!teammates.before.length

  function confirm() {
    if (changes && !applyToOptimize(database, squad, agent)) {
      setFailed(true)
      return
    }
    onClose()
    navigate(optimizeAddress(agent))
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-card" onCloseAutoFocus={returnFocus}>
        <DialogHeader className="text-left">
          <DialogTitle className="font-display font-normal text-3xl text-heading">
            {t('use.title')}
          </DialogTitle>
          <DialogDescription>{t('use.description')}</DialogDescription>
        </DialogHeader>
        <div>
          <h3 id={`${id}agent`} className="mb-1 font-medium text-sm">
            {t('use.agent')}
          </h3>
          <RadioGroup
            value={agent}
            aria-labelledby={`${id}agent`}
            className="gap-0"
            onValueChange={(key) => {
              const next = squad.agents.find((other) => other === key)
              if (next) setAgent(next)
            }}
          >
            {squad.agents.map((key) => (
              // biome-ignore lint/a11y/noLabelWithoutControl: the radio is a button inside
              <label
                key={key}
                className="flex min-h-14 cursor-pointer items-center gap-3 rounded-md px-2 py-1 hover:bg-accent"
              >
                <RadioGroupItem value={key} />
                <AgentPortrait agent={key} className="size-11" />
                {names.agent(key)}
              </label>
            ))}
          </RadioGroup>
        </div>
        {(replacesTeammates || changesBangboo) && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-t pt-4 text-sm">
            {replacesTeammates && (
              <>
                <dt className="text-muted-foreground">{t('use.teammates')}</dt>
                <dd>
                  {t('use.replaces', {
                    before: agentList(teammates.before),
                    after: agentList(teammates.after),
                  })}
                </dd>
              </>
            )}
            {changesBangboo && bangboo.after && (
              <>
                <dt className="text-muted-foreground">{t('use.bangboo')}</dt>
                <dd>
                  {bangboo.before
                    ? t('use.replaces', {
                        before: names.bangboo(bangboo.before),
                        after: names.bangboo(bangboo.after),
                      })
                    : names.bangboo(bangboo.after)}
                </dd>
              </>
            )}
          </dl>
        )}
        {!changes && (
          <p className="border-t pt-4 text-sm">{t('use.same', { name })}</p>
        )}
        {changes && !!missing.length && (
          <p className="text-sm">
            {t('use.addsAgents', { names: agentList(missing) })}
          </p>
        )}
        {failed && (
          <p role="alert" className="text-destructive text-sm">
            {t('use.failed')}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" className="h-11 md:h-9" onClick={onClose}>
            {t('editor.cancel')}
          </Button>
          <Button className="h-11 whitespace-normal md:h-9" onClick={confirm}>
            {changes ? t('use.confirm', { name }) : t('use.open')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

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
import { keepRecovery } from './recovery'
import { applyToOptimize, planOptimize } from './squads'
import { useNames } from './useNames'
import { useReturnFocus } from './useReturnFocus'

/** Sets the squad of an Agent in Optimize, after saying what it replaces. */
export function OptimizeDialog({
  squad,
  initialAgent,
  onClose,
}: {
  initialAgent?: CharacterKey
  squad: ICachedNamedSquad
  onClose: () => void
}) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const navigate = useNavigate()
  const { database } = useDatabaseContext()
  const [agent, setAgent] = useState<CharacterKey>(
    initialAgent ?? squad.agents[0]
  )
  const [failed, setFailed] = useState<'recoverable' | 'unavailable'>()
  const id = useId()
  const returnFocus = useReturnFocus()
  const { teammates, bangboo, changesTeammates, changesBangboo } = planOptimize(
    database,
    squad,
    agent
  )
  const name = names.agent(agent)
  const missing = squad.agents.filter((key) => !database.chars.get(key))

  const changes = changesTeammates || changesBangboo || !!missing.length
  const retained = !squad.bangboo && bangboo.before
  const agentList = (keys: CharacterKey[]) =>
    names.list(keys.map(names.agent)) || t('use.none')
  const replacesTeammates = changesTeammates && !!teammates.before.length

  function close() {
    keepRecovery(database)
    onClose()
  }

  function confirm() {
    if (changes && !applyToOptimize(database, squad, agent)) {
      setFailed(
        keepRecovery(database, { optimize: squad.id, agent })
          ? 'recoverable'
          : 'unavailable'
      )
      return
    }
    close()
    navigate(optimizeAddress(agent))
  }

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] grid-rows-[minmax(0,1fr)_auto] gap-3 bg-card p-4 sm:p-6 [@media(max-height:500px)]:p-4"
        onCloseAutoFocus={returnFocus}
      >
        <div className="-m-1 grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-1 [@media(max-height:500px)]:gap-2">
          <DialogHeader className="pr-7 text-left">
            <DialogTitle className="font-display font-normal text-3xl text-heading">
              {t('use.title')}
            </DialogTitle>
            <DialogDescription>
              {changes ? t('use.description') : t('use.same', { name })}
            </DialogDescription>
          </DialogHeader>
          <div>
            <h3 id={`${id}agent`} className="mb-1 font-medium text-sm">
              {t('use.agent')}
            </h3>
            <RadioGroup
              value={agent}
              aria-labelledby={`${id}agent`}
              className="gap-0 [@media(min-width:560px)_and_(max-height:500px)]:grid-cols-3"
              onValueChange={(key) => {
                const next = squad.agents.find((other) => other === key)
                if (next) {
                  if (failed) keepRecovery(database)
                  setFailed(undefined)
                  setAgent(next)
                }
              }}
            >
              {squad.agents.map((key) => (
                // biome-ignore lint/a11y/noLabelWithoutControl: the radio is a button inside
                <label
                  key={key}
                  className="flex min-h-14 min-w-0 cursor-pointer items-center gap-2 text-sm [overflow-wrap:anywhere] rounded-md px-2 py-1 hover:bg-accent"
                >
                  <RadioGroupItem value={key} />
                  <AgentPortrait
                    agent={key}
                    className="size-11 [@media(max-height:500px)]:size-8"
                  />
                  {names.agent(key)}
                </label>
              ))}
            </RadioGroup>
          </div>
          {(replacesTeammates || changesBangboo) && (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-t pt-4 text-sm">
              {replacesTeammates && (
                <>
                  <dt className="text-muted-foreground">
                    {t('use.teammates')}
                  </dt>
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
          {retained && (
            <p className="border-t pt-4 text-sm">
              {t('use.keeps', { name: names.bangboo(retained) })}
            </p>
          )}
          {!!missing.length && (
            <p className="text-sm">
              {t('use.addsAgents', { names: agentList(missing) })}
            </p>
          )}
          {failed && (
            <p role="alert" className="text-destructive text-sm">
              {t(failed === 'recoverable' ? 'use.failed' : 'use.unavailable')}
              {failed === 'recoverable' && (
                <Button
                  variant="outline"
                  className="ml-2 h-11 md:h-9"
                  onClick={() => window.location.reload()}
                >
                  {t('editor.reload')}
                </Button>
              )}
            </p>
          )}
        </div>
        <DialogFooter className="flex-row justify-end">
          <Button variant="ghost" className="h-11 md:h-9" onClick={close}>
            {t('editor.cancel')}
          </Button>
          <Button
            className="h-auto min-h-11 shrink whitespace-normal md:min-h-9"
            onClick={confirm}
          >
            {changes ? t('use.confirm', { name }) : t('use.open')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

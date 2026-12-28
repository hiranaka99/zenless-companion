import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { useDatabaseContext, useOutdated } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { PlusIcon } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type NavigateOptions, useNavigate } from 'react-router-dom'
import { AgentPicker } from './AgentPicker'
import { chooseAgentState } from './useShownAgent'

/** Goes to the Agent who was picked, and adds them if they are new. */
export function useChooseAgent() {
  const { database } = useDatabaseContext()
  const navigate = useNavigate()
  return (key: CharacterKey | null, options?: NavigateOptions) => {
    if (!key) return
    // An outdated tab would add them to its roster in memory only.
    if (database.isCurrent()) database.chars.getOrCreate(key)
    navigate(optimizeAddress(key), options)
  }
}

function NoAgent({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-5 py-10">
      <PageHeading>{title}</PageHeading>
      {children}
    </div>
  )
}

/** Shown when the address names no Agent and there is none to go on to. */
export function AgentChoice() {
  const { t } = useTranslation('page_optimize')
  const [show, setShow] = useState(true)
  const chooseAgent = useChooseAgent()
  return (
    <NoAgent title={t('agentChoice.title')}>
      <Button onClick={() => setShow(true)} className="h-11">
        {t('agentChoice.open')}
      </Button>
      <AgentPicker
        open={show}
        onClose={() => setShow(false)}
        onSelect={(key) => chooseAgent(key, { replace: true })}
      />
    </NoAgent>
  )
}

/** Shown for the address of an Agent who isn't in the roster. */
export function AddAgent({ characterKey }: { characterKey: CharacterKey }) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const navigate = useNavigate()
  const chooseAgent = useChooseAgent()
  const outdated = useOutdated()
  const agent = t(`charNames_gen:${characterKey}`)
  return (
    <NoAgent title={t('agentChoice.addTitle', { agent })}>
      <p>{t('agentChoice.addText')}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={outdated}
          onClick={() => chooseAgent(characterKey, { replace: true })}
          className="h-11"
        >
          <PlusIcon />
          {t('agentChoice.add', { agent })}
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            navigate(optimizeAddress(), {
              replace: true,
              state: chooseAgentState(),
            })
          }
          className="h-11"
        >
          {t('agentChoice.other')}
        </Button>
      </div>
    </NoAgent>
  )
}

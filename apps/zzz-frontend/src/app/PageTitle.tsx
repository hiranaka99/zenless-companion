import { agentInAddress, discView } from '@zenless-companion/zzz/util'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useMatch, useSearchParams } from 'react-router-dom'
import { titledPages } from './Header'

// The Agents' names arrive with the first page that needs them. Until then the
// title does without, rather than load them a second time.
const withLateNames = { bindI18nStore: 'added' }

/**
 * Names the open page in the browser tab. It only goes by the address, so that
 * a page which is loading or has failed is named too.
 */
export function PageTitle() {
  const { t } = useTranslation('header', withLateNames)
  const { page, '*': rest } = useMatch('/:page/*')?.params ?? {}
  const agent = agentInAddress(rest)
  const [params] = useSearchParams()
  const tab =
    page === 'discs'
      ? discView(params)
      : titledPages.find((name) => name === page)
  const exists =
    agent === undefined ||
    // The rest of its address is a squad.
    page === 'simulate' ||
    (agent && (page === 'optimize' || page === 'characters'))

  const names = [t('ui:pageTitle')]
  if (tab && exists) {
    if (agent) names.unshift(t(`charNames_gen:${agent}`, { defaultValue: '' }))
    names.unshift(t(`tabs.${tab}`))
  }
  const title = names.filter(Boolean).join(' - ')
  useEffect(() => {
    document.title = title
  }, [title])
  return null
}

import {
  AriaAbloomStatus,
  OptTargetLabel,
  OrdinaryLuminizeStatus,
  SetupOwnerTag,
  useResolvedOptTarget,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { useTranslation } from 'react-i18next'
import { useEditHits, useHitIssues } from '../OptTargetRow/useTargetHits'
import { focusSearchControls } from '../optimizeSections'
import { useTargetAgent } from '../targetChoice'
import { Notice } from './Notice'

/** Names the hits of several that add nothing to the total. */
export function HitWarnings({
  sourceStatus,
}: {
  /** Remielle's Voidflare sources make one of the hits unavailable. */
  sourceStatus: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const { hits, available } = useResolvedOptTarget()
  const editHits = useEditHits()
  // Another Agent's hits are only edited on their own page.
  const own = !useTargetAgent()
  const { issues, missing } = useHitIssues()
  const withIssue = (issue: 'unavailable' | 'zero') =>
    hits.filter((_, i) => issues[i] === issue)
  // Without any available hit, the panel already says what a search needs.
  const unavailable = available ? withIssue('unavailable') : []
  const zero = withIssue('zero')
  return (
    <SetupOwnerTag>
      {!!unavailable.length && (
        <Notice>
          {t('unavailableHits', { count: unavailable.length })}
          <OptTargetLabel target={{ hits: unavailable, several: true }} />
          {sourceStatus && <OrdinaryLuminizeStatus />}
          {unavailable.some(
            ({ ref }) => ref?.name === 'perfectPitchAbloomDmg'
          ) && <AriaAbloomStatus />}
        </Notice>
      )}
      {!!zero.length && (
        <Notice>
          {t('zeroHits', { count: zero.length })}
          <OptTargetLabel target={{ hits: zero, several: true }} />
        </Notice>
      )}
      {!!missing && (
        <Notice
          action={
            own && (
              <Button
                variant="outline"
                className="h-11 md:h-9"
                onClick={() => {
                  // Saves the ones that are left.
                  editHits((hits) => hits)
                  focusSearchControls()
                }}
              >
                {t('dropMissingHits', { count: missing })}
              </Button>
            )
          }
        >
          {t('missingHits', { count: missing })}
        </Notice>
      )}
    </SetupOwnerTag>
  )
}

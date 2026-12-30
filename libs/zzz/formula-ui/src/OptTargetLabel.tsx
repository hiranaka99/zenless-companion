import { getUnitStr } from '@zenless-companion/common/util'
import type { TargetHit } from '@zenless-companion/zzz/db'
import { useTranslation } from 'react-i18next'
import type { ResolvedOptTarget, ResolvedTargetHit } from './agentCalculator'
import { OptTargetSelectedLabel } from './optTargetDisplay'

/** The text for what a target measures, in `page_optimize` */
export const targetMetricKey = ({
  several,
  ref,
}: {
  several: boolean
  ref?: { dim: string }
}) => (several ? 'metric.total' : `metric.${ref?.dim}`)

/** The unit of a target's value. Several hits add up to DMG, which has none. */
export const targetUnit = ({
  several,
  tag,
}: Pick<ResolvedOptTarget, 'several' | 'tag'>) =>
  getUnitStr((!several && tag?.q) || '')

/** One hit of a target. The attribute can depend on the squad. */
export function TargetHitLabel({
  hit: { ref, tag },
  inline = false,
}: {
  hit: Partial<Pick<ResolvedTargetHit, 'ref' | 'tag'>>
  inline?: boolean
}) {
  return (
    ref && (
      <OptTargetSelectedLabel
        formulaRef={ref}
        attribute={tag?.attribute}
        inline={inline}
      />
    )
  )
}

/**
 * Tells hits with a Stunned enemy from the others, if a target has both. The
 * same hit can be in it once for each.
 */
export function HitStunned({
  hit: { stunned },
}: {
  hit: Pick<TargetHit, 'stunned'>
}) {
  const { t } = useTranslation('page_optimize')
  return stunned === undefined
    ? null
    : t(stunned ? 'hitStunned' : 'hitNotStunned')
}

/** Names a target: its hit, or every one of several hits with its count. */
export function OptTargetLabel({
  target: { hits, several },
  inline = false,
  shares,
}: {
  target: Pick<ResolvedOptTarget, 'hits' | 'several'>
  inline?: boolean
  /** How much of the total each of several hits adds, from `shareTexts` */
  shares?: readonly (string | undefined)[]
}) {
  const { t } = useTranslation('page_optimize')
  if (!several) return <TargetHitLabel hit={hits[0]} inline={inline} />
  return (
    <ul>
      {hits.map((hit, i) => (
        <li
          key={`${i}:${hit.ref?.name}`}
          className="flex items-center gap-1.5 text-sm"
        >
          <TargetHitLabel hit={hit} inline={inline} />
          {hit.count !== 1 && (
            <strong className="shrink-0 text-heading">
              {t('hitCount', { value: hit.count })}
            </strong>
          )}
          {hit.stunned !== undefined && (
            <span className="shrink-0 text-muted-foreground">
              <HitStunned hit={hit} />
            </span>
          )}
          {hit.available && shares?.[i] && (
            <span className="ml-auto shrink-0">{shares[i]}</span>
          )}
          {!hit.available && (
            <span className="text-rank-s">{t('unavailableTarget')}</span>
          )}
        </li>
      ))}
    </ul>
  )
}

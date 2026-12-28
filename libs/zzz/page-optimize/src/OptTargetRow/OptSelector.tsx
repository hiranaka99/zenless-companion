import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  HitStunned,
  OptTargetDebugHelp,
  TargetHitLabel,
  useResolvedOptTarget,
  useSetupOwner,
} from '@zenless-companion/zzz/formula-ui'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { ChevronRightIcon, TriangleAlertIcon } from 'lucide-react'
import {
  Fragment,
  type Ref,
  Suspense,
  useContext,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { targetButtonId } from '../optimizeSections'
import { PickerBody, PickerDialog } from '../PickerDialog'
import { settingButtonStyle } from '../SettingRow'
import { TargetChoiceContext } from '../targetChoice'
import { TargetPicker } from './TargetPicker'
import { useHitIssues, useTargetName } from './useTargetHits'

/** Between the hits in the label of a target */
export const hitSeparator = ' + '

export type OptTargetHandle = {
  focus(): void
  click(): void
  /** Names the target, with the counts and Stunned states of several hits */
  getLabel(): string | undefined
}

/**
 * Opens the picker for one hit, but the list for several. For the target of
 * another Agent, it opens the choice between those of the squad.
 */
export function OptSelector({
  ref,
  agent,
  onEditHits,
  onChooseAgent,
}: {
  ref?: Ref<OptTargetHandle>
  /** Whose target the player chose, if not the Agent's own. */
  agent?: CharacterKey
  onEditHits: () => void
  onChooseAgent: () => void
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen', 'ui'])
  const { database } = useDatabaseContext()
  const key = useSetupOwner()!
  const target = useResolvedOptTarget()
  const { ref: currentRef, recommended, hits, several } = target
  // What is resolved is then the own target, which isn't the one chosen.
  const lost = !!useContext(TargetChoiceContext).issue
  const available = target.available && !lost
  const issues = useHitIssues()
  const name = useTargetName()
  const id = targetButtonId
  const button = useRef<HTMLButtonElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  useImperativeHandle(
    ref,
    () => ({
      focus: () => button.current?.focus(),
      click: () => button.current?.click(),
      getLabel: () => label.current?.textContent.trim(),
    }),
    []
  )
  const [picking, setPicking] = useState(false)
  function open() {
    if (agent) onChooseAgent()
    else if (several) onEditHits()
    else {
      // Not every browser focuses a button on click, and the picker goes back.
      button.current?.focus()
      setPicking(true)
    }
  }

  return (
    <>
      <button
        ref={button}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={picking}
        onClick={open}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return
          event.preventDefault()
          open()
        }}
        className={settingButtonStyle}
      >
        {currentRef || lost ? (
          <>
            <span className="text-muted-foreground [overflow-wrap:anywhere]">
              {agent
                ? t('targetAgent.of', { agent: t(`charNames_gen:${agent}`) })
                : t(
                    !available
                      ? 'unavailableTarget'
                      : recommended
                        ? 'recommended'
                        : 'target'
                  )}
            </span>{' '}
            <span className="flex min-w-0 items-center gap-2 font-semibold [overflow-wrap:anywhere]">
              {(!available || !!issues.count) && (
                <TriangleAlertIcon
                  {...(available
                    ? {
                        role: 'img',
                        'aria-label': t('hitsNotCounted', {
                          count: issues.count,
                        }),
                      }
                    : { 'aria-hidden': true })}
                  className="size-4 shrink-0 text-destructive"
                />
              )}
              <span className="min-w-0">
                {agent && !available && (
                  <span className="block">{t('unavailableTarget')}</span>
                )}
                {lost ? null : several ? (
                  <>
                    {name ? (
                      <>
                        <span>{name}</span>{' '}
                        <span className={detail}>
                          {t('hits', { count: hits.length })}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className={hitLabel}>
                          <TargetHitLabel hit={target} inline />
                        </span>{' '}
                        <span className={detail}>
                          {t('hitCount', { value: target.count })}{' '}
                          {target.stunned !== undefined && (
                            <>
                              <HitStunned hit={target} />{' '}
                            </>
                          )}
                          {t('moreHits', { count: hits.length - 1 })}
                        </span>
                      </>
                    )}
                    <span ref={label} hidden>
                      {hits.map((hit, i) => (
                        <Fragment key={i}>
                          {!!i && hitSeparator}
                          <TargetHitLabel hit={hit} inline />{' '}
                          {t('hitCount', { value: hit.count })}
                          {hit.stunned !== undefined && ' '}
                          <HitStunned hit={hit} />
                        </Fragment>
                      ))}
                    </span>
                  </>
                ) : (
                  <>
                    <span ref={label} className={hitLabel}>
                      <TargetHitLabel hit={target} inline />
                    </span>
                    {target.tag && (
                      <OptTargetDebugHelp
                        tag={target.tag}
                        calcRead={target.calcRead}
                      />
                    )}
                  </>
                )}
              </span>
            </span>
          </>
        ) : (
          <>
            <span className="text-muted-foreground">{t('target')}</span>{' '}
            <span className="font-semibold">{t('selectTarget')}</span>
          </>
        )}
        <ChevronRightIcon
          aria-hidden
          className="size-4 text-muted-foreground group-hover:text-foreground"
        />
      </button>
      <PickerDialog
        open={picking}
        onClose={() => setPicking(false)}
        title={t('chooseTarget')}
        closeLabel={t('ui:close')}
        fullHeight
      >
        <PickerBody className="flex flex-col gap-3 overflow-hidden">
          <Suspense fallback={<Skeleton className="h-60" />}>
            <TargetPicker
              currentRef={currentRef}
              listClassName="min-h-0 flex-1"
              onSelect={(ref) => {
                database.teams.setTargetHit(key, ref)
                setPicking(false)
              }}
            />
          </Suspense>
        </PickerBody>
      </PickerDialog>
    </>
  )
}

// The label is made for one line. Here, a long one goes on in the next.
const hitLabel =
  '[&>div]:block! [&_img]:mr-1.5 [&_img]:inline-block! [&_img]:align-[-0.25em] [&_span]:inline! [&_span]:max-w-none! [&_span]:whitespace-normal!'
const detail = 'block font-normal text-muted-foreground text-sm'

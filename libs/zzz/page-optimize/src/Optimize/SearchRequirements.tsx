import { getUnitStr } from '@zenless-companion/common/util'
import type { CharacterKey, DiscSlotKey } from '@zenless-companion/zzz/consts'
import {
  anyDiscRules,
  type ICachedDisc,
  type ICachedWengine,
} from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useCharacterContext,
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  getEligibleEquipment,
  type LimitCheck,
} from '@zenless-companion/zzz/solver'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { type ReactNode, type RefObject, useContext, useMemo } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { searchFeedbackClass, searchRequirementsId } from '../optimizeSections'
import { AllowAnyDiscs } from './RecommendedDiscs'
import { openSetting } from './settings'
import { reachableText, statLimitLabel } from './statLimits'
import type { useSearchedGear } from './useSearchedGear'

function Requirement({ children }: { children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2">{children}</li>
  )
}

const actionStyle = 'h-11 md:h-9'

export function NoMatchingBuilds({
  limits,
}: {
  limits: LimitCheck[] | 'checking' | undefined
}) {
  const { t } = useTranslation('page_optimize')
  const { optConfig } = useContext(OptConfigContext)
  const { setFilter2, setFilter4, allowRainbow, statFilters } = optConfig
  const anyRules = anyDiscRules()
  const restrictedSets = !!(setFilter2.length || setFilter4.length)
  const restrictedDiscs =
    restrictedSets ||
    (['slot4', 'slot5', 'slot6'] as const).some(
      (slot) => optConfig[slot].length < anyRules[slot].length
    )
  const limitedStats = statFilters.some(({ disabled }) => !disabled)
  if (Array.isArray(limits))
    return (
      <div
        data-result-start=""
        role="status"
        className="flex flex-col items-start gap-2"
      >
        <BlockingLimits limits={limits} editable />
        {restrictedDiscs && <AllowAnyDiscs />}
      </div>
    )
  return (
    <div
      data-result-start=""
      role="status"
      className="flex flex-col items-start gap-2"
    >
      <p>{t('noBuilds')}</p>
      {limitedStats && (
        <p>
          {t(limits === 'checking' ? 'checkingLimits' : 'reviewStatLimits')}
        </p>
      )}
      {restrictedSets && <p>{t('reviewSets')}</p>}
      {!allowRainbow && <p>{t('reviewRainbow')}</p>}
      <div className="flex flex-wrap gap-2">
        {restrictedDiscs && <AllowAnyDiscs />}
        {(restrictedSets || !allowRainbow || !limitedStats) && (
          <Button
            variant="outline"
            className={actionStyle}
            onClick={() => openSetting('sets')}
          >
            {t('adjustDiscFilters')}
          </Button>
        )}
      </div>
    </div>
  )
}

export function BlockingLimits({
  limits,
  editable = false,
}: {
  limits: LimitCheck[]
  editable?: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const blocking = limits.some(({ blocks }) => blocks)
  return (
    <>
      <p>{t(blocking ? 'limitsBlock' : 'limitsConflict')}</p>
      <ul className="flex flex-col gap-2">
        {limits
          .filter(({ blocks }) => blocks || !blocking)
          .map((check) => (
            <BlockingLimit
              key={check.index}
              check={check}
              editable={editable}
            />
          ))}
      </ul>
    </>
  )
}

function BlockingLimit({
  check,
  editable,
}: {
  check: LimitCheck
  editable: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { optConfigId } = useContext(OptConfigContext)
  const { filter } = check
  const { tag, isMax, value } = filter
  const stat = statLimitLabel(tag)
  return (
    <Requirement>
      <p>
        <StatLabel statKey={tag.attribute ?? tag.q}>
          <Trans
            t={t}
            i18nKey={isMax ? 'limitTooLow' : 'limitTooHigh'}
            values={{
              stat,
              limit: `${value}${getUnitStr(tag.q)}`,
              best: reachableText(check),
            }}
          />
        </StatLabel>
      </p>
      {editable && (
        <Button
          variant="outline"
          className={actionStyle}
          aria-label={t('disableNamedLimit', { stat })}
          onClick={() =>
            database.optConfigs.set(optConfigId, ({ statFilters }) => ({
              // Its position can have changed: deleting a limit that is switched
              // off doesn't outdate the check.
              statFilters: statFilters.map((limit) =>
                JSON.stringify(limit) === JSON.stringify(filter)
                  ? { ...limit, disabled: true }
                  : limit
              ),
            }))
          }
        >
          {t('disableLimit')}
        </Button>
      )}
    </Requirement>
  )
}

export function SearchRequirements({
  targetRef,
  targetMessage,
  squad,
  gear,
  openSetup,
}: {
  targetRef: RefObject<Pick<HTMLButtonElement, 'focus' | 'click'> | null>
  targetMessage: ReactNode
  squad: readonly CharacterKey[]
  gear: ReturnType<typeof useSearchedGear>
  openSetup: (section: string) => void
}) {
  const { discs, wengines, keepsGear, eligible, excluded, absent, widen } = gear
  const { t } = useTranslation('page_optimize')
  const { filters: optConfig } = gear
  const { key } = useCharacterContext()!
  const locked = useInventoryLocked()
  // What the same filters would allow if nobody's gear were left out.
  const needDiscs = !!excluded.length
  const needWengine = !eligible.wengines.length && optConfig.optWengine
  const withHeldGear = useMemo(
    () =>
      getEligibleEquipment(
        key,
        [],
        optConfig,
        needDiscs ? discs : [],
        needWengine ? wengines : []
      ),
    [key, optConfig, discs, wengines, needDiscs, needWengine]
  )
  /** Who wears the gear, as the end of the message's translation key. */
  function heldBy(gear: readonly (ICachedDisc | ICachedWengine)[]) {
    if (!gear.length) return undefined
    // The squad's gear stays out even without the protection.
    const inSquad = gear.filter(
      ({ location }) => location && squad.includes(location)
    ).length
    if (!inSquad) return 'Protected'
    return inSquad === gear.length ? 'Squad' : 'SquadOrProtected'
  }
  const slotsHeldBy = (holder: ReturnType<typeof heldBy>) =>
    excluded.filter((slot) => heldBy(withHeldGear.discsBySlot[slot]) === holder)
  const filteredOut = slotsHeldBy(undefined)
  // Other filters, such as the disc level, may be what excludes them.
  const allowAnyHelps = useMemo(() => {
    if (!needDiscs) return () => false
    const filters = { ...optConfig, ...anyDiscRules() }
    const { discsBySlot } = getEligibleEquipment(
      key,
      keepsGear,
      filters,
      discs,
      []
    )
    return (slot: DiscSlotKey) => !!discsBySlot[slot].length
  }, [key, keepsGear, optConfig, discs, needDiscs])
  const wengineHolder = heldBy(withHeldGear.wengines)
  const wornWengineHelps = useMemo(() => {
    if (!needWengine) return false
    const filters = { ...optConfig, useEquippedWengine: true }
    return !!getEligibleEquipment(key, [], filters, [], wengines).wengines
      .length
  }, [key, optConfig, wengines, needWengine])
  return (
    <div
      role="status"
      id={searchRequirementsId}
      tabIndex={-1}
      className={searchFeedbackClass}
    >
      <ul className="flex flex-col gap-3">
        {targetMessage && (
          <Requirement>
            <div>{targetMessage}</div>
            <Button
              variant="outline"
              className={actionStyle}
              onClick={() => {
                // Keeps the focus even if the requirement disappears.
                targetRef.current?.focus()
                targetRef.current?.click()
              }}
            >
              {t('chooseTarget')}
            </Button>
          </Requirement>
        )}
        {!eligible.wengines.length && (
          <Requirement>
            {!wengines.length ? (
              <>
                <p>{t('emptyWengines')}</p>
                <Button asChild variant="outline" className={actionStyle}>
                  <Link to="/wengines">{t('wengineInventory')}</Link>
                </Button>
              </>
            ) : optConfig.optWengine ? (
              <>
                <p>{t(`missingWengine${wengineHolder ?? ''}`)}</p>
                <Button
                  variant="outline"
                  className={actionStyle}
                  onClick={() =>
                    openSetting(wornWengineHelps ? 'keepGear' : 'wengine')
                  }
                >
                  {t('adjustWengineFilters')}
                </Button>
              </>
            ) : (
              <>
                <p>{t('equipWengine')}</p>
                <Button
                  variant="outline"
                  className={actionStyle}
                  onClick={() => openSetup('eq')}
                  disabled={locked}
                >
                  {t('editEquipment')}
                </Button>
              </>
            )}
          </Requirement>
        )}
        {!!absent.length && (
          <Requirement>
            <p>
              {t('emptyDiscs', {
                count: absent.length,
                slots: absent.join(', '),
              })}
            </p>
            <Button asChild variant="outline" className={actionStyle}>
              <Link to="/discs">{t('discInventory')}</Link>
            </Button>
          </Requirement>
        )}
        {!!excluded.length && (
          <Requirement>
            {!!filteredOut.length && (
              <p>
                {t('missingDisc', {
                  count: filteredOut.length,
                  slots: filteredOut.join(', '),
                })}
              </p>
            )}
            {(['Squad', 'Protected', 'SquadOrProtected'] as const).map(
              (holder) => {
                const slots = slotsHeldBy(holder)
                return (
                  !!slots.length && (
                    <p key={holder}>
                      {t(`missingDisc${holder}`, {
                        count: slots.length,
                        slots: slots.join(', '),
                      })}
                    </p>
                  )
                )
              }
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                className={actionStyle}
                onClick={() => widen && openSetting(widen)}
              >
                {t('adjustDiscFilters')}
              </Button>
              {excluded.some(allowAnyHelps) && <AllowAnyDiscs />}
            </div>
          </Requirement>
        )}
      </ul>
    </div>
  )
}

import { otherBangbooIcon } from '@zenless-companion/zzz/assets/bangboos'
import { allBangbooKeys, elementalData } from '@zenless-companion/zzz/consts'
import {
  type AttackingBangboo,
  attackingBangboos,
  bangbooAttacks,
} from '@zenless-companion/zzz/formula'
import { getCollator } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Progress } from '@zenless-companion/zzz/kit/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import type { SquadSetup } from '@zenless-companion/zzz/simulation'
import { bangbooNames } from '@zenless-companion/zzz/stats/inventory'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { type ReactNode, type Ref, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useNames } from '../useNames'
import { useFormats } from './format'
import { Options } from './Options'
import { type Running, type SearchOptions, searches } from './useSimulation'

const noBangboo = 'none'
// The others also raise the squad's damage, so they are saved with it.
const bangbooChoices = attackingBangboos.filter(
  (key) => !allBangbooKeys.some((saved) => saved === key)
)

export function SimulationSettings({
  setup,
  draft,
  onChange,
  startButton,
  progress,
  gearWarning,
  isAgain,
  running,
  onStart,
  onFinish,
  onCancel,
}: {
  setup: SquadSetup
  draft: SearchOptions
  onChange: (options: SearchOptions) => void
  startButton: Ref<HTMLButtonElement>
  progress: Ref<HTMLDivElement>
  gearWarning: ReactNode
  isAgain: boolean
  running?: Running
  onStart: () => void
  onFinish: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('page_simulate')
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="font-medium text-sm">{t('length')}</h2>
        <Options
          label={t('length')}
          value={draft.durationMs}
          options={[1, 2, 3].map((count) => [
            count * 60000,
            t('minutes', { count }),
          ])}
          disabled={!!running}
          onChange={(durationMs) => onChange({ ...draft, durationMs })}
        />
      </div>
      <div className="space-y-2">
        <h2 className="font-medium text-sm">{t('search.title')}</h2>
        <Options
          label={t('search.title')}
          value={draft.tries}
          options={[
            [searches.quick, t('search.quick')],
            [searches.thorough, t('search.thorough')],
          ]}
          disabled={!!running}
          onChange={(tries) => onChange({ ...draft, tries })}
        />
        <p className="text-muted-foreground text-sm">{t('search.hint')}</p>
      </div>
      {!setup.inputs.squad.bangboo && (
        <BangbooChoice
          value={draft.bangboo}
          disabled={!!running}
          onChange={(bangboo) => onChange({ ...draft, bangboo })}
        />
      )}
      {running ? (
        <div
          ref={progress}
          tabIndex={-1}
          className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
        >
          <RunProgress
            running={running}
            onFinish={onFinish}
            onCancel={onCancel}
          />
        </div>
      ) : (
        <div className="space-y-2">
          {gearWarning}
          <Button
            ref={startButton}
            className="h-11 w-full md:h-9"
            onClick={onStart}
          >
            {t(isAgain ? 'again' : 'start')}
          </Button>
        </div>
      )}
      <Enemy setup={setup} />
    </div>
  )
}

function BangbooChoice({
  value,
  disabled,
  onChange,
}: {
  value?: AttackingBangboo
  disabled: boolean
  onChange: (value?: AttackingBangboo) => void
}) {
  const { t, i18n } = useTranslation(['page_simulate', 'page_squads'])
  const id = useId()
  const { compare } = getCollator(i18n.language)
  const options = bangbooChoices
    .map((key) => ({
      key,
      icon: otherBangbooIcon(bangbooAttacks[key].id),
      name: bangbooNames[Number(bangbooAttacks[key].id)] ?? key,
    }))
    .sort((a, b) => compare(a.name, b.name))
  return (
    <div className="space-y-2">
      <h2 id={id} className="font-medium text-sm">
        {t('bangboo.title')}
      </h2>
      <Select
        value={value ?? noBangboo}
        disabled={disabled}
        onValueChange={(key) =>
          onChange(bangbooChoices.find((other) => other === key))
        }
      >
        <SelectTrigger
          aria-labelledby={id}
          aria-describedby={`${id}hint`}
          className="w-full data-[size=default]:h-11 md:data-[size=default]:h-9"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value={noBangboo}>
            {t('page_squads:squad.noBangboo')}
          </SelectItem>
          {options.map(({ key, icon, name }) => (
            <SelectItem key={key} value={key}>
              <img src={icon} alt="" className="size-6" />
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p id={`${id}hint`} className="text-muted-foreground text-sm">
        {t('bangboo.hint')}
      </p>
    </div>
  )
}

function Enemy({
  setup: {
    settingsOf,
    inputs: { squad },
  },
}: {
  setup: SquadSetup
}) {
  const { t } = useTranslation('page_simulate')
  const names = useNames()
  const res = squad.settings.enemyStats.filter(({ tag }) => tag.q === 'res_')
  return (
    <section className="space-y-2 border-t pt-5 text-sm">
      <h2 className="font-medium">{t('enemy.title')}</h2>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">{t('enemy.def')}</dt>
        <dd className="text-right">{squad.enemyDef}</dd>
        <dt className="text-muted-foreground">{t('enemy.stun')}</dt>
        <dd className="text-right">{squad.enemyStunMultiplier}%</dd>
        {res.map(({ tag, value }) => (
          <div key={JSON.stringify(tag)} className="contents">
            <dt className="text-muted-foreground">
              {t('enemy.res', {
                attribute: tag.attribute ? elementalData[tag.attribute] : '',
              }).trim()}
            </dt>
            <dd className="text-right">{value}%</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground">
        {t('enemy.from', { name: names.agent(settingsOf) })}{' '}
        <Link
          to={optimizeAddress(settingsOf)}
          className="flex min-h-11 w-fit items-center text-primary underline-offset-4 hover:underline md:min-h-0 md:pt-1"
        >
          {t('enemy.change')}
        </Link>
      </p>
      <p className="text-muted-foreground">{t('enemy.behavior')}</p>
    </section>
  )
}

function RunProgress({
  running: { type, progress, total, finishing },
  onFinish,
  onCancel,
}: {
  running: Running
  onFinish: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('page_simulate')
  const { damage } = useFormats()
  const isChecking = finishing || (!!progress && progress.done >= total)
  const text =
    type === 'replay'
      ? t('running.replaying')
      : !progress
        ? t('running.loading')
        : isChecking
          ? t('running.finishing')
          : t('running.tried', { done: progress.done, total })
  return (
    <div className="space-y-3">
      <div className="space-y-2 text-sm">
        <p
          id="simulation-progress"
          aria-live={progress && !isChecking ? 'off' : 'polite'}
        >
          {text}
        </p>
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {progress && !isChecking
            ? t('running.percent', {
                count: Math.floor((progress.done / total) * 4) * 25,
              })
            : null}
        </span>
        {type === 'search' && (
          <Progress
            aria-labelledby="simulation-progress"
            value={
              isChecking ? 100 : (100 * (progress?.done ?? 0)) / (total || 1)
            }
          />
        )}
        {progress && (
          <p className="text-muted-foreground">
            {t('running.best', { damage: damage(progress.best) })}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {type === 'search' && (
          <Button
            variant="outline"
            className="h-11 md:h-9"
            disabled={!progress || isChecking}
            onClick={onFinish}
          >
            {t('running.finish')}
          </Button>
        )}
        <Button variant="ghost" className="h-11 md:h-9" onClick={onCancel}>
          {t('running.cancel')}
        </Button>
      </div>
    </div>
  )
}

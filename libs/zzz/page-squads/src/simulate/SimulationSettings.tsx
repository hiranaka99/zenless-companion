import { elementalData } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Progress } from '@zenless-companion/zzz/kit/progress'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@zenless-companion/zzz/kit/toggle-group'
import type { SquadSetup } from '@zenless-companion/zzz/simulation'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useNames } from '../useNames'
import { useFormats } from './format'
import type { Running, SearchOptions } from './useSimulation'

const lengths = [1, 2, 3]
const searches = { quick: 40, thorough: 120 }
type Search = keyof typeof searches

export function SimulationSettings({
  setup,
  last,
  isAgain,
  running,
  onStart,
  onFinish,
  onCancel,
}: {
  setup: SquadSetup
  /** The options behind the result on the page */
  last?: SearchOptions
  isAgain: boolean
  running?: Running
  onStart: (options: SearchOptions) => void
  onFinish: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('page_simulate')
  const [minutes, setMinutes] = useState(last ? last.durationMs / 60000 : 2)
  const [search, setSearch] = useState<Search>(
    last?.tries === searches.quick ? 'quick' : 'thorough'
  )
  return (
    <div className="space-y-6">
      <Choice
        title={t('length')}
        value={`${minutes}`}
        options={lengths.map((count) => [`${count}`, t('minutes', { count })])}
        disabled={!!running}
        onChange={(value) => setMinutes(Number(value))}
      />
      <Choice
        title={t('search.title')}
        value={search}
        options={[
          ['quick', t('search.quick')],
          ['thorough', t('search.thorough')],
        ]}
        disabled={!!running}
        onChange={(value) => setSearch(value as Search)}
      >
        <p className="text-muted-foreground text-sm">{t('search.hint')}</p>
      </Choice>
      {running ? (
        <RunProgress
          running={running}
          onFinish={onFinish}
          onCancel={onCancel}
        />
      ) : (
        <Button
          className="h-11 w-full md:h-9"
          onClick={() =>
            onStart({ durationMs: minutes * 60000, tries: searches[search] })
          }
        >
          {t(isAgain ? 'again' : 'start')}
        </Button>
      )}
      <Enemy setup={setup} />
    </div>
  )
}

function Choice({
  title,
  value,
  options,
  disabled,
  onChange,
  children,
}: {
  title: string
  value: string
  options: [string, string][]
  disabled: boolean
  onChange: (value: string) => void
  children?: ReactNode
}) {
  const id = useId()
  return (
    <div className="space-y-2">
      <h2 id={id} className="font-medium text-sm">
        {title}
      </h2>
      <ToggleGroup
        type="single"
        variant="outline"
        aria-labelledby={id}
        className="w-full"
        value={value}
        disabled={disabled}
        // Clicking the chosen one again would clear it.
        onValueChange={(value) => value && onChange(value)}
      >
        {options.map(([value, label]) => (
          <ToggleGroupItem
            key={value}
            value={value}
            className="h-11 flex-1 md:h-9"
          >
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {children}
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
          className="text-primary underline-offset-4 hover:underline"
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
        <p id="simulation-progress">{text}</p>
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

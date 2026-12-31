import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { Translate } from '@zenless-companion/zzz/i18n/translate'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  abilityGate,
  changesBetween,
  type Interaction,
  type InteractionChange,
  interactions,
  mechanicsVersion,
  type Progression,
  teammateOptions,
} from '@zenless-companion/zzz/synergy'
import { ChevronDown, ExternalLink, Plus, Waypoints } from 'lucide-react'
import { Suspense, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import synergy from '../../localization/assets/locales/en/synergy.json'

registerEnglish({ synergy })

function useSynergy() {
  const { t } = useTranslation(['synergy', 'charNames_gen'])
  const name = (key: CharacterKey) => t(`charNames_gen:${key}`)
  return { t, name }
}

export function MechanicChanges({
  changes,
}: {
  changes: readonly InteractionChange[]
}) {
  const { t, name } = useSynergy()
  if (!changes.length) return null
  return (
    <ul className="space-y-1 text-sm">
      {changes.map((c) => {
        const from = c.before?.map(name).join(', ')
        const to = c.after?.map(name).join(', ')
        const providers = [from, to].filter(Boolean).join(' → ')
        return (
          <li key={c.id}>
            <strong
              className={
                c.kind === 'lost'
                  ? 'text-primary'
                  : c.kind === 'gained'
                    ? 'text-positive'
                    : 'text-heading'
              }
            >
              {t(c.kind)}
            </strong>
            {' · '}
            {name(c.owner)} · {t(`effects.${c.id}.title`)}
            {providers && (
              <span className="text-muted-foreground"> ({providers})</span>
            )}
            {c.kind === 'tier' && (
              <>
                {' '}
                · {c.fromTier} → {t('anomaly', { count: c.toTier })}
              </>
            )}
            {c.coverage === 'outside' && (
              <span className="text-muted-foreground"> · {t('outside')}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Suggestions({
  members,
  progression,
  owned,
  onAdd,
}: {
  members: readonly CharacterKey[]
  progression?: Progression
  owned: readonly CharacterKey[]
  onAdd: (agent: CharacterKey) => void
}) {
  const { t, name } = useSynergy()
  const options = useMemo(
    () =>
      teammateOptions(members, allCharacterKeys, progression)
        .sort(
          (a, b) =>
            Number(owned.includes(b.agent)) - Number(owned.includes(a.agent)) ||
            b.enabled.length - a.enabled.length ||
            b.activates.length - a.activates.length
        )
        .slice(0, 3),
    [members, owned, progression]
  )
  if (!options.length) return null
  return (
    <div className="border-border border-t p-3">
      <p className="mb-1.5 text-muted-foreground text-[.8125rem]">{t('try')}</p>
      <div className="grid gap-1.5 sm:grid-cols-3">
        {options.map(({ agent, enabled, activates }) => {
          const benefit = enabled.length
            ? t(`effects.${enabled[0].id}.title`)
            : t('qualifies', { name: name(activates[0]) })
          return (
            <button
              key={agent}
              type="button"
              onClick={() => onAdd(agent)}
              aria-label={
                t('add', { name: name(agent), benefit }) +
                (!owned.includes(agent) ? ` · ${t('unowned')}` : '')
              }
              className="rounded-md border border-border px-2 py-1.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-center gap-1 font-medium text-heading">
                <Plus size={14} aria-hidden />
                {name(agent)}
              </span>
              <span className="text-muted-foreground text-[.8125rem]">
                {benefit}
                {!owned.includes(agent) && ` · ${t('unowned')}`}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

type Calculation = Interaction & { conditionEnabled?: boolean }
export function SquadSynergy({
  members,
  progression,
  previous,
  mechanics,
  changes,
  owned,
  onAdd,
}: {
  members: readonly CharacterKey[]
  progression?: Progression
  previous?: readonly CharacterKey[]
  mechanics?: readonly Calculation[]
  changes?: readonly InteractionChange[]
  owned?: readonly CharacterKey[]
  onAdd?: (agent: CharacterKey) => void
}) {
  const { t, name } = useSynergy()
  const gates = members.map((k) => abilityGate(k, members, progression))
  const effects: readonly Calculation[] =
    mechanics ?? interactions(members, progression)
  const diff =
    changes ??
    (previous
      ? changesBetween(interactions(previous, progression), effects)
      : [])
  const eligibilityChanges = previous
    ? gates.filter((g) => {
        if (!previous.includes(g.agent) || g.eligible === null) return false
        return (
          abilityGate(g.agent, previous, progression).eligible === !g.eligible
        )
      })
    : []
  const unknown = gates.filter((g) => g.eligible === null).length
  const summary = effects.filter(
    (m) =>
      m.status === 'missing' ||
      (m.status === 'available' &&
        (m.sources.some((agent) => agent !== m.owner) ||
          m.conditionEnabled === false))
  )
  if (!members.length && !diff.length) return null
  return (
    <div className="min-w-0 shrink-0 rounded-lg border border-border bg-background/40 text-sm">
      {!!(diff.length || eligibilityChanges.length) && (
        <div
          aria-live="polite"
          className="space-y-1 border-border border-b p-3"
        >
          <p className="font-medium text-heading">{t('changes')}</p>
          <MechanicChanges changes={diff} />
          {eligibilityChanges.map((g) => (
            <p
              key={g.agent}
              className={g.eligible ? 'text-positive' : 'text-primary'}
            >
              {t(g.eligible ? 'gainedAbility' : 'lostAbility', {
                name: name(g.agent),
              })}
            </p>
          ))}
        </div>
      )}
      {!!members.length && (
        <details className="group/synergy">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 rounded-lg p-3 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
            <Waypoints size={16} aria-hidden className="text-primary" />
            <span className="font-semibold text-heading">{t('title')}</span>
            <span className="text-muted-foreground">
              {t('eligibility', {
                active: gates.filter((g) => g.eligible).length,
                count: members.length,
              })}
            </span>
            {!!unknown && (
              <span className="text-primary">
                {t('unverified', { count: unknown })}
              </span>
            )}
            <ChevronDown
              size={16}
              aria-hidden
              className="ml-auto group-open/synergy:rotate-180"
            />
            {!!summary.length && (
              <span className="flex w-full flex-wrap gap-x-4 gap-y-1 text-[.8125rem] group-open/synergy:hidden">
                {summary.map((m) => {
                  const effect = t(`effects.${m.id}.title`)
                  return m.status === 'missing' ||
                    m.conditionEnabled === false ? (
                    <span className="text-primary" key={m.id}>
                      {effect} ·{' '}
                      {t(m.status === 'missing' ? 'missing' : 'conditionOff')}
                    </span>
                  ) : (
                    <span key={m.id}>
                      {t('viaEffect', {
                        effect,
                        names: m.sources.map(name).join(', '),
                      })}
                    </span>
                  )
                })}
              </span>
            )}
          </summary>
          <div className="space-y-3 px-3 pb-3">
            {!mechanics && (
              <div className="grid gap-2 sm:grid-cols-3">
                {gates.map((g) => (
                  <div key={g.agent}>
                    <span className="font-medium text-heading">
                      {name(g.agent)}
                    </span>{' '}
                    ·{' '}
                    <span
                      className={g.eligible ? 'text-positive' : 'text-primary'}
                    >
                      {t(
                        g.eligible === null
                          ? 'unknown'
                          : g.eligible
                            ? 'eligible'
                            : 'blocked'
                      )}
                    </span>
                    <AbilityPassage
                      agent={g.agent}
                      requirement={g.requirement}
                    />
                  </div>
                ))}
              </div>
            )}
            {effects.map((m) => (
              <div key={m.id} className="border-border border-t pt-2">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <a
                    href={m.source}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-heading hover:underline"
                  >
                    {name(m.owner)} · {t(`effects.${m.id}.title`)}{' '}
                    <ExternalLink
                      size={12}
                      className="inline"
                      aria-label={t('source')}
                    />
                  </a>
                  <span
                    className={
                      m.status === 'available'
                        ? 'text-positive'
                        : 'text-primary'
                    }
                  >
                    {t(m.status)}
                  </span>
                  {m.anomalyCount !== undefined && (
                    <span>{t('anomaly', { count: m.anomalyCount })}</span>
                  )}
                </div>
                <p className="my-1">{t(`effects.${m.id}.text`)}</p>
                <div className="flex flex-wrap items-center gap-x-2 text-muted-foreground text-[.8125rem]">
                  {m.sources.map((agent, i) => (
                    <a
                      key={agent}
                      className="text-heading underline underline-offset-2"
                      href={m.evidence[i]}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {m.id === 'catsGaze'
                        ? t('trigger', { names: name(agent) })
                        : t('via', {
                            names: name(agent),
                            recipient: name(m.owner),
                          })}
                    </a>
                  ))}
                  {m.status === 'available' && <span>{t(m.coverage)}</span>}
                  {m.status === 'available' &&
                    m.conditionEnabled !== undefined && (
                      <span className="text-primary">
                        {t(m.conditionEnabled ? 'conditionOn' : 'conditionOff')}
                      </span>
                    )}
                </div>
              </div>
            ))}
            <p className="text-muted-foreground text-[.8125rem]">
              {!effects.length && t('partial')}{' '}
              {t('coverage', { version: mechanicsVersion })}
            </p>
          </div>
        </details>
      )}
      {onAdd && owned && !!members.length && (
        <Suggestions
          members={members}
          progression={progression}
          owned={owned}
          onAdd={onAdd}
        />
      )}
    </div>
  )
}

function AbilityPassage({
  agent,
  requirement,
}: {
  agent: CharacterKey
  requirement: string
}) {
  const { t, name } = useSynergy()
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-1">
      {!open && (
        <p className="text-muted-foreground text-[.8125rem]">
          {requirement.replace(/:$/, '')}
        </p>
      )}
      <button
        type="button"
        className="min-h-11 rounded-sm text-primary underline-offset-4 hover:underline md:min-h-6"
        aria-expanded={open}
        aria-label={t('abilitySource', { name: name(agent) })}
        onClick={() => setOpen(!open)}
      >
        {t('skillText')}
      </button>
      {open && (
        <Suspense fallback={<Skeleton className="h-16" />}>
          <AbilityText agent={agent} requirement={requirement} />
        </Suspense>
      )}
    </div>
  )
}

function AbilityText({
  agent,
  requirement,
}: {
  agent: CharacterKey
  requirement: string
}) {
  const ns = `char_${agent}_gen`
  const { t } = useTranslation([ns, 'synergy'])
  const data = t('ability', { returnObjects: true })
  return (
    <div className="space-y-2 py-2">
      <p className="font-medium text-heading">
        <Translate ns={ns} key18="ability.name" />
      </p>
      {/* The gate can include a separate base or enhanced requirement. */}
      {requirement !== t('ability.desc.0') && (
        <p className="text-muted-foreground">{requirement}</p>
      )}
      <Translate ns={ns} key18="ability.desc" />
      <details>
        <summary className="cursor-pointer py-3 text-primary md:py-1">
          {t('synergy:rawData')}
        </summary>
        <pre className="whitespace-pre-wrap break-words text-[.8125rem]">
          {JSON.stringify(data, null, 2)}
        </pre>
      </details>
    </div>
  )
}

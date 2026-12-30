import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { useMedia } from '@zenless-companion/common/react-util'
import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import {
  allCharacterKeys,
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSlotKey,
} from '@zenless-companion/zzz/consts'
import { type DiscRule, sameRule } from '@zenless-companion/zzz/db'
import {
  discLocationVersion,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@zenless-companion/zzz/kit/dropdown-menu'
import { recommendedMainStats } from '@zenless-companion/zzz/stats/recommended-discs'
import { CharacterSingleSelectionModal } from '@zenless-companion/zzz/ui/character'
import { DiscStatList } from '@zenless-companion/zzz/ui/disc'
import { useDiscWatches } from '@zenless-companion/zzz/ui/disc-advice'
import { inventoryState } from '@zenless-companion/zzz/ui/inventory-grid'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisIcon,
  PlusIcon,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { FarmingSets } from './FarmingSets'
import { GoalWatch } from './GoalWatch'
import { GuideEditor } from './GuideEditor'
import {
  GuideFilters,
  type GuideProfile,
  HuntExample,
  useGuide,
} from './GuideFilters'
import { KeepRules, useRuleDrafts } from './KeepRules'
import { TrialSubstats } from './TrialSubstats'

const useRemovedRule = inventoryState<
  { rule: DiscRule; index: number } | undefined
>(undefined)

export function Farming() {
  const { t } = useTranslation(['disc', 'charNames_gen', 'discNames_gen'])
  const { database } = useDatabaseContext()
  const { manual, ignoredGoals, rules, guides } = useDataEntryBase(
    database.discFarming
  )
  const { goals } = useDataEntryBase(database.optimizationGoals)
  const { agents: watched, goals: active } = useDiscWatches()
  const { agents, hunt, requested, preview, params, partners, slot, matches } =
    useGuide(rules)
  const phone = useMedia('(max-width: 639.95px)')
  const [, setParams] = useSearchParams()
  const [drafts, setDrafts] = useRuleDrafts()
  const { key: locationKey } = useLocation()
  const [saved, setSaved] = useState<{
    locationKey: string
    agent: CharacterKey
    rule?: DiscRule
  }>()
  const [removed, setRemoved] = useRemovedRule()
  const savedProfile = matches.find(({ agent }) => agent === saved?.agent)
  const savedRule = saved?.rule
  const hidden =
    saved?.locationKey === locationKey &&
    (!savedProfile ||
      (savedRule &&
        !savedProfile.rules.some((rule) => sameRule(rule, savedRule))))
  const feedback = useRef<HTMLParagraphElement>(null)
  const added = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (hidden) feedback.current?.focus()
    else if (saved?.locationKey === locationKey && !saved.rule)
      added.current?.focus()
  }, [hidden, saved, locationKey])
  const selected = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (
      (hunt || requested) &&
      !document.activeElement?.closest(
        'select, [role="combobox"], [role="listbox"]'
      )
    )
      selected.current?.focus()
  }, [hunt, requested, preview])
  function watch(agent: CharacterKey) {
    setSaved({ locationKey, agent })
    database.discFarming.set({ manual: [...manual, agent] })
  }
  const [adding, setAdding] = useState(false)
  const addButton = useRef<HTMLButtonElement>(null)
  const focusAfterEdit = useRef<HTMLButtonElement | null>(null)
  useLayoutEffect(() => {
    focusAfterEdit.current?.focus()
    focusAfterEdit.current = null
  }, [manual])

  function move(index: number, to: number, button?: HTMLButtonElement) {
    if (to < 0 || to >= manual.length) return
    const next = [...manual]
    next.splice(to, 0, ...next.splice(index, 1))
    focusAfterEdit.current = button ?? null
    database.discFarming.set({ manual: next })
  }

  function renderProfile(profile: GuideProfile) {
    const { agent } = profile
    const index = manual.indexOf(agent)
    const goal = active.get(agent)
    const name = t(`charNames_gen:${agent}`)
    const add = t(agent === preview ? 'farming.watch' : 'goalWatch.manual')
    const remove = t(goal ? 'goalWatch.removeManual' : 'farming.remove')
    function stopWatching() {
      focusAfterEdit.current = addButton.current
      setSaved(undefined)
      if (agent === requested && !goal && !hunt) {
        const next = new URLSearchParams(params)
        next.delete('agent')
        setParams(next, { replace: true })
      }
      database.discFarming.set({
        manual: manual.filter((key) => key !== agent),
      })
    }
    return (
      <section
        key={agent}
        aria-label={name}
        ref={
          !hunt && agent === requested
            ? selected
            : agent === saved?.agent
              ? added
              : undefined
        }
        tabIndex={-1}
        className="scroll-mt-24 rounded-lg border p-4 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex flex-wrap items-center gap-2">
          {index >= 0 && (
            <span className="text-muted-foreground tabular-nums">
              {index + 1}
            </span>
          )}
          <img src={characterSelections[agent]} alt="" className="size-10" />
          <h3 className="font-display text-2xl text-heading">{name}</h3>
          {guides[agent] && (
            <span className="text-sm text-primary">{t('guide.custom')}</span>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {agent !== preview && (
              <GuideEditor agent={agent} picks={profile.picks} />
            )}
            {index < 0 ? (
              <Button
                variant="outline"
                aria-label={`${add} · ${name}`}
                className="max-md:h-11 pointer-coarse:h-11"
                onClick={() => watch(agent)}
              >
                {add}
              </Button>
            ) : phone ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    aria-label={t('farming.manage', { name })}
                    className="size-11"
                  >
                    <EllipsisIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {manual.length > 1 && (
                    <>
                      <DropdownMenuItem
                        className="min-h-11"
                        disabled={index === 0}
                        onSelect={() => move(index, index - 1)}
                      >
                        <ArrowUpIcon />
                        {t('farming.moveUp', { name })}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="min-h-11"
                        disabled={index === manual.length - 1}
                        onSelect={() => move(index, index + 1)}
                      >
                        <ArrowDownIcon />
                        {t('farming.moveDown', { name })}
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuItem
                    className="min-h-11"
                    onSelect={stopWatching}
                  >
                    {remove}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                {manual.length > 1 && (
                  <>
                    <Button
                      variant="outline"
                      aria-label={t('farming.moveUp', { name })}
                      aria-disabled={index === 0}
                      className="aria-disabled:opacity-50 max-md:h-11 pointer-coarse:h-11"
                      onClick={(e) => move(index, index - 1, e.currentTarget)}
                    >
                      <ArrowUpIcon />
                      {t('farming.up')}
                    </Button>
                    <Button
                      variant="outline"
                      aria-label={t('farming.moveDown', { name })}
                      aria-disabled={index === manual.length - 1}
                      className="aria-disabled:opacity-50 max-md:h-11 pointer-coarse:h-11"
                      onClick={(e) => move(index, index + 1, e.currentTarget)}
                    >
                      <ArrowDownIcon />
                      {t('farming.down')}
                    </Button>
                  </>
                )}
                <Button
                  variant="ghost"
                  aria-label={`${remove} · ${name}`}
                  className="max-md:h-11 pointer-coarse:h-11"
                  onClick={stopWatching}
                >
                  {remove}
                </Button>
              </>
            )}
          </div>
        </div>
        {goal && <GoalWatch goal={goal} />}
        {(profile.sets.length > 0 ||
          profile.planSets.length > 0 ||
          !profile.rules.length) && (
          <Recommendations
            {...profile}
            slot={slot}
            editable={agent !== preview}
          />
        )}
        {agent !== preview && (
          <KeepRules
            agent={agent}
            rules={profile.rules}
            editing={drafts[agent]}
            edit={(value) => setDrafts((old) => ({ ...old, [agent]: value }))}
            onSaved={(rule) => setSaved({ locationKey, agent, rule })}
            onRemoved={(rule, index) => {
              setSaved(undefined)
              setRemoved({ rule, index })
            }}
          />
        )}
        {removed?.rule.agent === agent && undo}
      </section>
    )
  }
  const undo = removed &&
    !rules.some((rule) => sameRule(rule, removed.rule)) && (
      <p
        role="status"
        className="flex flex-wrap items-center gap-x-3 text-sm wrap-anywhere"
      >
        {t('rules.removed', { name: removed.rule.name })}
        <Button
          variant="ghost"
          className="text-primary underline max-md:h-11 pointer-coarse:h-11"
          onClick={() => {
            const next = [...rules]
            next.splice(removed.index, 0, removed.rule)
            database.discFarming.set({ rules: next })
            setRemoved(undefined)
            setSaved({
              locationKey,
              agent: removed.rule.agent,
              rule: removed.rule,
            })
          }}
        >
          {t('rules.undo')}
        </Button>
      </p>
    )
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-3xl text-heading">
          {t(watched.length ? 'farming.watchlist' : 'farming.empty')}
        </h2>
        <Button
          ref={addButton}
          className="max-md:h-11 pointer-coarse:h-11"
          disabled={manual.length === allCharacterKeys.length}
          onClick={() => setAdding(true)}
        >
          <PlusIcon /> {t('farming.add')}
        </Button>
      </div>
      {agents.length > 0 && (
        <p className="text-balance text-muted-foreground text-sm">
          {t('farming.source', { version: discLocationVersion })}
        </p>
      )}
      {goals.length > 0 && (
        <fieldset>
          <legend className="font-medium">{t('goalWatch.title')}</legend>
          <div className="flex flex-wrap gap-x-4">
            {goals.map(({ agent }) => (
              <label key={agent} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={t('goalWatch.toggle', {
                    name: t(`charNames_gen:${agent}`),
                  })}
                  className="size-4 accent-primary"
                  checked={active.has(agent)}
                  onChange={(event) =>
                    database.discFarming.set({
                      ignoredGoals: event.target.checked
                        ? ignoredGoals.filter((key) => key !== agent)
                        : [...ignoredGoals, agent],
                    })
                  }
                />
                {t(`charNames_gen:${agent}`)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <CharacterSingleSelectionModal
        title={t('farming.add')}
        show={adding}
        onHide={() => setAdding(false)}
        characterFilter={(key) => !manual.includes(key)}
        onSelect={(agent) => {
          setAdding(false)
          if (agent) watch(agent)
        }}
      />
      <HuntExample goals={goals} ref={hunt ? selected : undefined} />
      {agents.length > 0 && (
        <GuideFilters agents={agents} params={params} partners={partners} />
      )}
      {saved && hidden && (
        <p
          ref={feedback}
          role="status"
          tabIndex={-1}
          className="scroll-mt-24 text-sm wrap-anywhere"
        >
          {saved.rule
            ? t('rules.savedHidden', { name: saved.rule.name })
            : t('farming.savedHidden', {
                name: t(`charNames_gen:${saved.agent}`),
              })}{' '}
          <Link
            className="inline-flex items-center text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
            to={`/discs?view=farming&agent=${saved.agent}`}
            onClick={() => setSaved(undefined)}
          >
            {t(saved.rule ? 'rules.show' : 'farming.show')}
          </Link>
        </p>
      )}
      {removed &&
        !matches.some(({ agent }) => agent === removed.rule.agent) &&
        undo}
      {agents.length > 0 && !matches.length && (
        <p role="status">{t('farming.noMatches')}</p>
      )}
      {matches.map(renderProfile)}
    </div>
  )
}

function Recommendations({
  agent,
  sets,
  planSets,
  picks,
  slot,
  editable,
}: GuideProfile & { slot?: DiscSlotKey; editable: boolean }) {
  const { t } = useTranslation('disc')
  const mains = slot && recommendedMainStats(picks, slot).stats
  const missing = t('farming.missing')
  const others = sets.filter((key) => !planSets.includes(key))
  const setRows = [
    planSets.length > 0 && { label: t('farming.planSets'), keys: planSets },
    (others.length > 0 || !planSets.length) && {
      label: t(
        planSets.length ? 'farming.otherSets' : 'autocompleteLabels.sets'
      ),
      keys: others,
    },
  ].filter((row) => !!row)
  return (
    <dl className="mt-3 grid gap-3 sm:grid-cols-3">
      {setRows.map(({ label, keys }) => (
        <div key={label} className="sm:col-span-3">
          <dt className="text-muted-foreground text-sm">{label}</dt>
          <dd className="mt-1">
            {keys.length ? <FarmingSets sets={keys} /> : missing}
          </dd>
        </div>
      ))}
      {(slot ? [slot] : allDiscSlotKeys).map((slotKey) => {
        const { fixed, stats } = recommendedMainStats(picks, slotKey)
        if (fixed) return null
        return (
          <div key={slotKey}>
            <dt className="text-muted-foreground text-sm">
              {t('slotName', { slotKey })} · {t('mainStat')}
            </dt>
            <dd>{stats.length ? <DiscStatList stats={stats} /> : missing}</dd>
          </div>
        )
      })}
      <div className="sm:col-span-3">
        <dt className="text-muted-foreground text-sm">
          {t('farming.rolls.title')}
        </dt>
        <dd>
          <TrialSubstats
            agent={agent}
            picks={editable ? picks : undefined}
            selected={picks.useful}
            main={mains?.length === 1 ? mains[0] : undefined}
          />
        </dd>
      </div>
    </dl>
  )
}

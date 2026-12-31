import { useDataManagerKeys } from '@zenless-companion/common/database-ui'
import { bangbooAsset } from '@zenless-companion/zzz/assets/bangboos'
import {
  allBangbooKeys,
  allCharacterKeys,
  type BangbooKey,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  type ICachedNamedSquad,
  maxNamedSquadAgents,
  maxSquadNameLength,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getCollator } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { Input } from '@zenless-companion/zzz/kit/input'
import { Label } from '@zenless-companion/zzz/kit/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import {
  type FormEvent,
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from './AgentPortrait'
import { RosterSynergy } from './RosterSynergy'
import { type Draft, keepRecovery } from './recovery'
import { useNames } from './useNames'

const noBangboo = 'none'

export function SquadEditorContent({
  squad,
  initialAgents,
  draft,
  onDirtyChange,
  query,
  setQuery,
  onClose,
  onSaved,
}: {
  squad?: ICachedNamedSquad
  initialAgents?: readonly CharacterKey[]
  draft?: Draft
  onDirtyChange: (dirty: boolean) => void
  query: string
  setQuery: (query: string) => void
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const { database } = useDatabaseContext()
  const { namedSquads } = database
  const [name, setName] = useState(draft?.name ?? squad?.name ?? '')
  const [{ agents, baseline }, setLineup] = useState({
    agents: draft?.agents ?? squad?.agents ?? initialAgents ?? [],
    baseline: squad?.agents ?? initialAgents,
  })
  const newLineup = !squad && !initialAgents?.length
  const [bangboo, setBangboo] = useState<BangbooKey | undefined>(
    draft ? draft.bangboo : squad?.bangboo
  )
  const [failed, setFailed] = useState(false)
  const [recoverable, setRecoverable] = useState(false)
  const empty = !name.trim() && !agents.length && !bangboo
  const dirty =
    name !== (squad?.name ?? '') ||
    bangboo !== squad?.bangboo ||
    agents.join() !== (squad?.agents ?? initialAgents ?? []).join()
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  useEffect(() => {
    if (failed || draft)
      setRecoverable(
        keepRecovery(database, {
          draft: { name, agents: [...agents], bangboo },
          original: squad,
        })
      )
  }, [failed, draft, database, name, agents, bangboo, squad])
  const actions = useRef<HTMLButtonElement>(null)
  const skip = useCallback(() => actions.current?.focus(), [])
  const id = useId()
  const full = agents.length === maxNamedSquadAgents

  const toggle = useCallback(
    (key: CharacterKey) => {
      setLineup((lineup) => {
        const { agents } = lineup
        const full = agents.length === maxNamedSquadAgents
        if (agents.includes(key)) {
          // For a new squad, compare substitutions to the last complete trio.
          return {
            agents: agents.filter((other) => other !== key),
            baseline: newLineup && full ? agents : lineup.baseline,
          }
        }
        return full ? lineup : { ...lineup, agents: [...agents, key] }
      })
    },
    [newLineup]
  )
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // The dialog's portal is still a child of what opened it.
    event.stopPropagation()
    if (empty) return
    const values = { name, agents: [...agents], bangboo }
    const saved = squad
      ? namedSquads.set(squad.id, values) && squad.id
      : namedSquads.create(values)
    if (!saved) {
      setFailed(true)
      return
    }
    onSaved?.(saved)
    onClose()
  }

  return (
    <>
      <DialogHeader className="text-left">
        <DialogTitle className="font-display font-normal text-3xl text-heading">
          {t(squad ? 'editor.edit' : 'editor.create')}
        </DialogTitle>
        {draft && (
          <p className="text-sm text-muted-foreground" role="status">
            {t(squad ? 'editor.recoveredEdit' : 'editor.recoveredNew')}
          </p>
        )}
      </DialogHeader>
      <form onSubmit={save} className="flex min-h-0 flex-col gap-4">
        <div className="-m-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-1">
          <div className="grid shrink-0 gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-1.5">
              <Label htmlFor={`${id}name`}>{t('editor.name')}</Label>
              <Input
                id={`${id}name`}
                name="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={maxSquadNameLength}
                placeholder={t('editor.namePlaceholder')}
                autoComplete="off"
                className="h-11 md:h-9"
              />
            </div>
            <div className="grid content-start gap-1.5">
              <Label id={`${id}bangboo`}>{t('editor.bangboo')}</Label>
              <Select
                value={bangboo ?? noBangboo}
                onValueChange={(key) =>
                  setBangboo(allBangbooKeys.find((other) => other === key))
                }
              >
                <SelectTrigger
                  aria-labelledby={`${id}bangboo`}
                  aria-describedby={`${id}scope`}
                  className="w-full data-[size=default]:h-11 md:data-[size=default]:h-9"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem className="max-md:min-h-11" value={noBangboo}>
                    {t('squad.noBangboo')}
                  </SelectItem>
                  {allBangbooKeys.map((key) => (
                    <SelectItem
                      className="max-md:min-h-11"
                      key={key}
                      value={key}
                    >
                      <img
                        src={bangbooAsset(key, 'icon')}
                        alt=""
                        className="size-6"
                      />
                      {names.bangboo(key)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p
                id={`${id}scope`}
                className="text-muted-foreground text-[.8125rem]"
              >
                {t('editor.scope')}
              </p>
            </div>
          </div>
          <AgentChoice
            query={query}
            setQuery={setQuery}
            skip={skip}
            previous={baseline}
            agents={agents}
            full={full}
            toggle={toggle}
          />
        </div>
        {failed && (
          <p role="alert" className="text-destructive text-sm">
            {t(recoverable ? 'editor.failed' : 'editor.unavailable')}
            {recoverable && (
              <Button
                type="button"
                className="ml-2 h-11 md:h-9"
                variant="outline"
                onClick={() => {
                  window.location.hash = '/squads'
                  window.location.reload()
                }}
              >
                {t('editor.reload')}
              </Button>
            )}
          </p>
        )}
        <DialogFooter className="flex-row justify-end">
          <Button
            type="button"
            variant="ghost"
            className="h-11 md:h-9"
            ref={actions}
            onClick={onClose}
          >
            {t('editor.cancel')}
          </Button>
          <Button type="submit" disabled={empty} className="h-11 md:h-9">
            {t('editor.save')}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}

const AgentChoice = memo(function AgentChoice({
  query,
  setQuery,
  skip,
  previous,
  agents,
  full,
  toggle,
}: {
  query: string
  setQuery: (query: string) => void
  skip: () => void
  previous?: readonly CharacterKey[]
  agents: readonly CharacterKey[]
  full: boolean
  toggle: (key: CharacterKey) => void
}) {
  const { t, i18n } = useTranslation('page_squads')
  const names = useNames()
  const { chars } = useDatabaseContext().database
  const keys = useDataManagerKeys(chars)
  const searchInput = useRef<HTMLInputElement>(null)
  const id = useId()
  const sorted = useMemo(() => {
    const { compare } = getCollator(i18n.language)
    return allCharacterKeys
      .map((key) => {
        const name = names.agent(key)
        return { key, name, search: name.toLowerCase() }
      })
      .sort((a, b) => compare(a.name, b.name))
  }, [names, i18n.language])
  const search = query.trim().toLowerCase()
  const searching = !!search
  useLayoutEffect(() => {
    // On a short display leave room below the input for the first result.
    if (searching) searchInput.current?.scrollIntoView?.({ block: 'nearest' })
  }, [searching])
  const owned = useMemo(() => new Set(keys), [keys])
  const matches = sorted.filter((agent) => agent.search.includes(search))
  const groups = [
    {
      title: t('editor.owned'),
      choices: matches.filter(({ key }) => owned.has(key)),
    },
    {
      title: t('editor.others'),
      choices: matches.filter(({ key }) => !owned.has(key)),
    },
  ]
  const synergy = (
    <RosterSynergy
      members={agents}
      previous={previous}
      owned={chars.keys}
      onAdd={full || search ? undefined : toggle}
    />
  )
  return (
    <fieldset className="flex min-w-0 shrink-0 flex-col gap-3">
      <legend className="sr-only">{t('editor.agents')}</legend>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ul className="flex gap-2">
          {Array.from({ length: maxNamedSquadAgents }, (_, i) => {
            const key = agents[i]
            return (
              <li key={key ?? i}>
                {key ? (
                  <button
                    type="button"
                    aria-label={t('editor.remove', { name: names.agent(key) })}
                    title={names.agent(key)}
                    onClick={() => {
                      toggle(key)
                      searchInput.current?.focus()
                    }}
                    className="group relative block rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                  >
                    <AgentPortrait agent={key} className="size-14" />
                    <XIcon
                      aria-hidden
                      className="absolute top-0.5 right-0.5 size-4 rounded-sm bg-background/80 text-foreground group-hover:text-destructive"
                    />
                  </button>
                ) : (
                  <span className="grid size-14 place-items-center rounded-sm border border-dashed text-[.8125rem] text-muted-foreground">
                    {t('editor.emptyPlace')}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
        <p aria-live="polite" className="sr-only">
          {t('editor.chosen', {
            count: agents.length,
            max: maxNamedSquadAgents,
          })}
        </p>
        <Input
          ref={searchInput}
          type="search"
          value={query}
          aria-label={t('editor.search')}
          placeholder={t('editor.search')}
          autoComplete="off"
          className="h-11 scroll-mb-40 sm:ml-auto sm:w-56 md:h-9"
          onChange={(event) => setQuery(event.target.value)}
          // Enter would save the squad while the player is still choosing.
          onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
        />
      </div>
      <button
        type="button"
        className="sr-only focus:not-sr-only focus:rounded-sm focus:text-primary"
        onClick={skip}
      >
        {t('editor.skip')}
      </button>
      {!search && synergy}
      <div>
        {!matches.length && (
          <p className="py-4 text-muted-foreground">{t('editor.noMatch')}</p>
        )}
        {groups.map(
          ({ title, choices }, i) =>
            !!choices.length && (
              <section key={title} aria-labelledby={`${id}${i}`}>
                <h3
                  id={`${id}${i}`}
                  className="pt-2 pb-1.5 font-medium text-muted-foreground text-sm"
                >
                  {title}
                </h3>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-1">
                  {choices.map(({ key, name }) => {
                    const chosen = agents.includes(key)
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          aria-pressed={chosen}
                          disabled={full && !chosen}
                          onClick={() => toggle(key)}
                          className={cn(
                            'flex h-full w-full flex-col items-center gap-1 rounded-md p-1.5 text-center text-[.8125rem] leading-tight outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset disabled:opacity-40 disabled:hover:bg-transparent',
                            chosen &&
                              'bg-accent text-heading ring-1 ring-primary ring-inset'
                          )}
                        >
                          <AgentPortrait agent={key} className="size-14" />
                          {name}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
        )}
      </div>
      {!!search && synergy}
    </fieldset>
  )
})

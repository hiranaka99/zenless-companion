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
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { SquadSynergy } from '@zenless-companion/zzz/ui/synergy'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import { type FormEvent, type RefObject, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from './AgentPortrait'
import { useNames } from './useNames'
import { useReturnFocus } from './useReturnFocus'

const noBangboo = 'none'

/** Creates a squad, or changes `squad`. Mount it to open it. */
export function SquadEditor({
  squad,
  initialAgents,
  fallbackFocus,
  onClose,
  onSaved,
}: {
  squad?: ICachedNamedSquad
  initialAgents?: readonly CharacterKey[]
  fallbackFocus?: RefObject<HTMLElement | null>
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const { namedSquads } = useDatabaseContext().database
  const [name, setName] = useState(squad?.name ?? '')
  const [agents, setAgents] = useState<readonly CharacterKey[]>(
    squad?.agents ?? initialAgents ?? []
  )
  const [baseline, setBaseline] = useState<readonly CharacterKey[] | undefined>(
    squad?.agents ?? initialAgents
  )
  const [bangboo, setBangboo] = useState<BangbooKey | undefined>(squad?.bangboo)
  const [failed, setFailed] = useState(false)
  const id = useId()
  const returnFocus = useReturnFocus(fallbackFocus)
  const full = agents.length === maxNamedSquadAgents

  function toggle(key: CharacterKey) {
    if (agents.includes(key)) {
      if (full && !squad && !initialAgents?.length) setBaseline(agents)
      setAgents(agents.filter((other) => other !== key))
    } else if (!full) setAgents([...agents, key])
  }
  function save(event: FormEvent) {
    event.preventDefault()
    // The dialog's portal is still a child of what opened it.
    event.stopPropagation()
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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onCloseAutoFocus={returnFocus}
        className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] bg-card p-4 sm:max-w-3xl sm:p-6"
      >
        <DialogHeader className="text-left">
          <DialogTitle className="font-display font-normal text-3xl text-heading">
            {t(squad ? 'editor.edit' : 'editor.create')}
          </DialogTitle>
          <DialogDescription>{t('editor.description')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex min-h-0 flex-col gap-4">
          <div className="-m-1 flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-1">
            <div className="grid shrink-0 gap-4 sm:grid-cols-2">
              <div className="grid content-start gap-1.5">
                <Label htmlFor={`${id}name`}>{t('editor.name')}</Label>
                <Input
                  id={`${id}name`}
                  value={name}
                  maxLength={maxSquadNameLength}
                  placeholder={t('editor.namePlaceholder')}
                  autoComplete="off"
                  className="h-11 md:h-9"
                  onChange={(event) => setName(event.target.value)}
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
                    aria-describedby={`${id}hint`}
                    className="w-full data-[size=default]:h-11 md:data-[size=default]:h-9"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value={noBangboo}>
                      {t('squad.noBangboo')}
                    </SelectItem>
                    {allBangbooKeys.map((key) => (
                      <SelectItem key={key} value={key}>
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
                  id={`${id}hint`}
                  className="text-[.8125rem] text-muted-foreground"
                >
                  {t('editor.bangbooHint')}
                </p>
              </div>
            </div>
            <AgentChoice
              previous={baseline}
              agents={agents}
              full={full}
              toggle={toggle}
            />
          </div>
          {failed && (
            <p role="alert" className="text-destructive text-sm">
              {t('editor.failed')}
            </p>
          )}
          <DialogFooter className="flex-row justify-end">
            <Button
              type="button"
              variant="ghost"
              className="h-11 md:h-9"
              onClick={onClose}
            >
              {t('editor.cancel')}
            </Button>
            <Button type="submit" className="h-11 md:h-9">
              {t('editor.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AgentChoice({
  previous,
  agents,
  full,
  toggle,
}: {
  previous?: readonly CharacterKey[]
  agents: readonly CharacterKey[]
  full: boolean
  toggle: (key: CharacterKey) => void
}) {
  const { t, i18n } = useTranslation('page_squads')
  const names = useNames()
  const { chars } = useDatabaseContext().database
  const [query, setQuery] = useState('')
  const id = useId()
  const sorted = useMemo(() => {
    const { compare } = new Intl.Collator(i18n.language)
    return [...allCharacterKeys].sort((a, b) =>
      compare(names.agent(a), names.agent(b))
    )
  }, [names, i18n.language])
  const search = query.trim().toLowerCase()
  const matches = sorted.filter((key) =>
    names.agent(key).toLowerCase().includes(search)
  )
  const groups = [
    { title: t('editor.owned'), keys: matches.filter((key) => chars.get(key)) },
    {
      title: t('editor.others'),
      keys: matches.filter((key) => !chars.get(key)),
    },
  ]
  return (
    <fieldset className="flex min-h-72 min-w-0 flex-1 flex-col gap-3 sm:min-h-64">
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
                    onClick={() => toggle(key)}
                    className="group relative block rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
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
        <p aria-live="polite" className="text-muted-foreground text-sm">
          {t('editor.chosen', {
            count: agents.length,
            max: maxNamedSquadAgents,
          })}
        </p>
        <Input
          type="search"
          value={query}
          aria-label={t('editor.search')}
          placeholder={t('editor.search')}
          autoComplete="off"
          className="h-11 sm:ml-auto sm:w-56 md:h-9"
          onChange={(event) => setQuery(event.target.value)}
          // Enter would save the squad while the player is still choosing.
          onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
        />
      </div>
      <SquadSynergy
        members={agents}
        previous={previous}
        owned={chars.keys}
        onAdd={full ? undefined : toggle}
      />
      <div className="-mx-1 min-h-32 flex-1 overflow-y-auto px-1 sm:h-80 sm:flex-none sm:shrink">
        {!matches.length && (
          <p className="py-4 text-muted-foreground">{t('editor.noMatch')}</p>
        )}
        {groups.map(
          ({ title, keys }, i) =>
            !!keys.length && (
              <section key={title} aria-labelledby={`${id}${i}`}>
                <h3
                  id={`${id}${i}`}
                  className="pt-2 pb-1.5 font-medium text-muted-foreground text-sm"
                >
                  {title}
                </h3>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-1">
                  {keys.map((key) => {
                    const chosen = agents.includes(key)
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          aria-pressed={chosen}
                          disabled={full && !chosen}
                          onClick={() => toggle(key)}
                          className={cn(
                            'flex h-full w-full flex-col items-center gap-1 rounded-md p-1.5 text-center text-[.8125rem] leading-tight outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset disabled:opacity-40 disabled:hover:bg-transparent',
                            chosen &&
                              'bg-accent text-heading ring-1 ring-primary ring-inset'
                          )}
                        >
                          <AgentPortrait agent={key} className="size-14" />
                          {names.agent(key)}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
        )}
      </div>
    </fieldset>
  )
}

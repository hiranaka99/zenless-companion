import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Checkbox } from '@zenless-companion/zzz/kit/checkbox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@zenless-companion/zzz/kit/dialog'
import { useTranslation } from 'react-i18next'
import { gearOf, type RosterAgent } from './facts'
import { textLink } from './styles'

export type GearSelection = {
  agents: readonly RosterAgent[]
  skipped: ReadonlySet<CharacterKey>
  tracked: number
}

export function GearPicker({ agents, skipped, tracked }: GearSelection) {
  const { t } = useTranslation('page_home')
  return (
    <Dialog>
      <DialogTrigger className={`block text-sm ${textLink} lg:mt-2`}>
        {t('gear.choose')}
        {tracked < agents.length &&
          ` · ${t('gear.skipped', { count: agents.length - tracked })}`}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 p-4 sm:max-w-xl sm:p-6">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="font-display text-4xl font-normal text-heading">
            {t('gear.title')}
          </DialogTitle>
          <DialogDescription>{t('gear.description')}</DialogDescription>
        </DialogHeader>
        <AgentGroups agents={agents} skipped={skipped} />
        <div className="flex items-center justify-between gap-2">
          <span aria-live="polite" className="text-sm text-muted-foreground">
            {t('gear.selected', { tracked, count: agents.length })}
          </span>
          <DialogClose asChild>
            <Button className="h-11 sm:h-9">{t('gear.done')}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// Keep the rows in place as the player ticks them, even as the roster reorders.
function AgentGroups({
  agents,
  skipped,
}: Pick<GearSelection, 'agents' | 'skipped'>) {
  const { t } = useTranslation(['page_home', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const groups: Record<'missing' | 'equipped', CharacterKey[]> = {
    missing: [],
    equipped: [],
  }
  for (const agent of [...agents].sort((a, b) => b.level - a.level)) {
    const group = gearOf(agent).complete ? 'equipped' : 'missing'
    groups[group].push(agent.key)
  }
  return (
    <div className="overflow-y-auto overscroll-contain border-y">
      {Object.entries(groups).map(([group, keys]) => {
        if (!keys.length) return null
        const all = keys.every((key) => !skipped.has(key))
        const title = t(`gear.${group}`, { count: keys.length })
        return (
          <section key={group} aria-label={title} className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-heading">{title}</h3>
              <Button
                variant="link"
                className="h-11 px-2"
                onClick={() => database.dbMeta.setGearReminders(keys, !all)}
              >
                {t(all ? 'gear.clear' : 'gear.select')}
              </Button>
            </div>
            <div className="grid sm:grid-cols-2 sm:gap-x-2">
              {keys.map((key) => (
                <label
                  key={key}
                  htmlFor={`gear-reminder-${key}`}
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-sm px-2 hover:bg-accent"
                >
                  <Checkbox
                    id={`gear-reminder-${key}`}
                    checked={!skipped.has(key)}
                    onCheckedChange={(checked) =>
                      database.dbMeta.setGearReminders([key], checked === true)
                    }
                  />
                  <img
                    className="size-9 rounded-sm object-cover"
                    src={characterSelections[key]}
                    alt=""
                  />
                  {t(`charNames_gen:${key}`)}
                </label>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

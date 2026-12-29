import { objKeyMap } from '@zenless-companion/common/util'
import {
  type CharacterKey,
  isDiscSetKey,
  isWengineKey,
} from '@zenless-companion/zzz/consts'
import {
  defaultOptConfig,
  type FilterField,
  filterFields,
  type OptConfig,
  type TeamConditional,
} from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Label } from '@zenless-companion/zzz/kit/label'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import { Toggle } from '@zenless-companion/zzz/kit/toggle'
import { cn } from 'cn'
import { CheckIcon, RotateCcwIcon, Undo2Icon } from 'lucide-react'
import {
  type ComponentProps,
  type ReactNode,
  useContext,
  useId,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useTargetAgent } from '../targetChoice'

export const sameFilter = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((value) => b.includes(value))
    : a === b

/** Every filter with a default. Whether to search W-Engines is a choice apart. */
const allFields = [...filterFields('disc'), ...filterFields('wengine')].filter(
  (field) => field !== 'optWengine'
)

/** Keep Undo in the same keyboard position until one of these filters changes. */
export function RestoreDefaults({
  fields = allFields,
}: {
  fields?: readonly FilterField[]
}) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  const defaults = defaultOptConfig(useCharacterContext()!.key)
  const [undo, setUndo] = useState<{ id: string; values: Partial<OptConfig> }>()
  const atDefaults = fields.every((field) =>
    sameFilter(optConfig[field], defaults[field])
  )
  if (undo && (undo.id !== optConfigId || !atDefaults)) setUndo(undefined)
  if (atDefaults && !undo) return null
  const pick = (config: OptConfig) =>
    objKeyMap(fields, (field) => config[field]) as Partial<OptConfig>
  const global = fields === allFields
  return (
    <Button
      variant={undo ? 'outline' : 'ghost'}
      className={cn('h-11 self-start md:h-9', !undo && 'text-muted-foreground')}
      onClick={() => {
        if (
          database.optConfigs.set(optConfigId, undo?.values ?? pick(defaults))
        )
          setUndo(
            undo ? undefined : { id: optConfigId, values: pick(optConfig) }
          )
      }}
    >
      {undo ? <Undo2Icon /> : <RotateCcwIcon />}
      {undo
        ? t(
            global
              ? 'searchSettings.undoReset'
              : 'searchSettings.undoLocalReset'
          )
        : t(global ? 'searchSettings.reset' : 'restoreDefaults')}
    </Button>
  )
}

/** Whether a conditional is on for this agent, on the sheets of one kind. */
export function isActiveFor(agent: CharacterKey, kind: 'disc' | 'wengine') {
  const isSheet: (sheet: string) => boolean =
    kind === 'disc' ? isDiscSetKey : isWengineKey
  return ({ sheet, src, condValue }: TeamConditional) =>
    !!condValue && src === agent && isSheet(sheet)
}

/** Says whose setup conditionals belong to, if not the own one. */
export function ChangesSetupOf() {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const agent = useTargetAgent()
  return (
    agent && (
      <p>
        {t('targetAgent.conditionals', { agent: t(`charNames_gen:${agent}`) })}
      </p>
    )
  )
}

/** One of several choices that can be on together. */
export function FilterToggle({
  className,
  children,
  ...props
}: ComponentProps<typeof Toggle>) {
  return (
    <Toggle
      variant="outline"
      className={cn(
        'group/toggle h-11 px-3 hover:text-foreground data-[state=on]:border-primary md:h-9',
        className
      )}
      {...props}
    >
      <CheckIcon
        aria-hidden
        className="hidden text-primary group-data-[state=on]/toggle:block"
      />
      {children}
    </Toggle>
  )
}

/** Something that is on or off, with what it means. */
export function FilterSwitch({
  label,
  help,
  describedBy,
  checked,
  onChange,
}: {
  label: ReactNode
  help?: ReactNode
  describedBy?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <div>
      <div className="flex min-h-11 items-center gap-3 md:min-h-9">
        <Switch
          id={id}
          checked={checked}
          onCheckedChange={onChange}
          aria-describedby={help ? `${id}-help` : describedBy}
        />
        <Label
          htmlFor={id}
          className="min-h-11 flex-1 text-[0.9375rem] leading-snug md:min-h-9"
        >
          {label}
        </Label>
      </div>
      {help && (
        <p
          id={`${id}-help`}
          className="max-w-[70ch] text-muted-foreground text-sm"
        >
          {help}
        </p>
      )}
    </div>
  )
}

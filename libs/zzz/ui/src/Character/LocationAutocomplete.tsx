import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey, DiscSlotKey } from '@zenless-companion/zzz/consts'
import { allCharacterKeys } from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { cn } from 'cn'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  createContext,
  useContext,
  useMemo,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { arrowIcon, inventoryIcon } from '../Components/inventoryIcons'
import { wengineLevelLabel } from '../Wengine/wengineLevelLabel'
import { AgentCombobox, type ComboboxOption } from './AgentCombobox'
import { CharIconCircle } from './CharIconCircleElement'

type LocationOption = ComboboxOption<CharacterKey | ''>
type OwnerOptions = ReturnType<typeof useLocationOptions>
const LocationOptions = createContext<OwnerOptions | null>(null)

function useLocationOptions() {
  const { t } = useTranslation(['common', 'charNames_gen'])
  return useMemo(() => {
    // Closed fields only need their current owner. Inventory rows share
    // those labels, and opening a picker fills in the remaining Agents.
    const options = new Map<CharacterKey | '', LocationOption>()
    function getOption(key: CharacterKey | '') {
      let option = options.get(key)
      if (!option) {
        option = {
          key,
          label: key ? t(`charNames_gen:${key}`) : t('inventory'),
        }
        options.set(key, option)
      }
      return option
    }
    return {
      getOption,
      getOptions: () => [getOption(''), ...allCharacterKeys.map(getOption)],
    }
  }, [t])
}

export function LocationOptionsProvider({
  className,
  ...props
}: ComponentPropsWithoutRef<'div'>) {
  const value = useLocationOptions()
  return (
    <LocationOptions value={value}>
      <div {...props} className={cn('contents', className)} />
    </LocationOptions>
  )
}

const toImg = (key: CharacterKey | '') =>
  key ? (
    <CharIconCircle characterKey={key} />
  ) : (
    <span className="size-[1.5em] shrink-0">{inventoryIcon}</span>
  )

type LocationProps = {
  locKey: CharacterKey | ''
  setLocKey: (v: CharacterKey | '') => void
  discSlotKey?: DiscSlotKey
  discId?: string
  wengineId?: string
  disabled?: boolean
  className?: string
  sx?: CSSProperties
  'aria-label'?: string
}

export function LocationAutocomplete(props: LocationProps) {
  const options = useContext(LocationOptions)
  return options ? (
    <InventoryLocation {...props} {...options} />
  ) : (
    <StandaloneLocation {...props} />
  )
}

function StandaloneLocation(props: LocationProps) {
  const options = useLocationOptions()
  return <LocationInput {...props} {...options} />
}

type InputProps = LocationProps & OwnerOptions

function LocationInput({
  locKey,
  setLocKey,
  getOption,
  getOptions,
  discSlotKey,
  discId,
  wengineId,
  sx,
  ...props
}: InputProps & {
  autoFocus?: boolean
  defaultOpen?: boolean
  onBlur?: () => void
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation(
    discSlotKey
      ? ['disc', 'discNames_gen']
      : wengineId !== undefined
        ? ['page_wengine', 'wengineNames_gen', 'charNames_gen', 'common']
        : ['common']
  )
  /** What the Agent has in this slot, and where that would go. */
  function occupied(key: CharacterKey | '') {
    if (!key) return
    const owner = database.chars.get(key)
    if (wengineId !== undefined) {
      const occupant = database.wengines.get(owner?.equippedWengine)
      if (!occupant || occupant.id === wengineId) return
      const from = database.wengines.get(wengineId)?.location
      return t('page_wengine:move.occupied', {
        name: t(`wengineNames_gen:${occupant.key}`),
        level: wengineLevelLabel(occupant),
        phase: occupant.phase,
        owner: from ? t(`charNames_gen:${from}`) : t('common:inventory'),
      })
    }
    if (discSlotKey) {
      const occupant = database.discs.get(owner?.equippedDiscs[discSlotKey])
      if (!occupant || occupant.id === discId) return
      return t('disc:move.occupied', {
        set: t(`discNames_gen:${occupant.setKey}`),
        level: occupant.level,
      })
    }
    return
  }
  return (
    <AgentCombobox
      {...props}
      style={sx}
      getOptions={getOptions}
      pickedLabel={getOption(locKey).label}
      picked={[locKey]}
      onPick={setLocKey}
      toImg={toImg}
      detail={(key) => {
        const preview = occupied(key)
        return (
          preview && (
            <span className="block text-muted-foreground text-sm">
              {preview}
            </span>
          )
        )
      }}
    />
  )
}

function InventoryLocation(props: InputProps) {
  const [active, setActive] = useState<'keyboard' | 'pointer' | null>(null)
  if (active && props.disabled) setActive(null)
  if (active && !props.disabled)
    return (
      <LocationInput
        {...props}
        autoFocus
        defaultOpen={active === 'pointer'}
        onBlur={() => setActive(null)}
      />
    )
  const { locKey } = props
  return (
    <label
      className="idle-location flex h-10 cursor-text items-center rounded-md border border-input pr-1.5 pl-2.5 hover:border-foreground has-disabled:opacity-50 [&>img]:size-[1.5em] [&>svg]:size-[1.5em] [&>svg]:shrink-0"
      onMouseDown={(event) => {
        if (event.button !== 0 || props.disabled) return
        event.preventDefault()
        setActive('pointer')
      }}
    >
      {locKey ? (
        <img
          alt=""
          src={characterCircles[locKey]}
          loading="lazy"
          decoding="async"
          style={{ width: '1.5em', height: '1.5em' }}
        />
      ) : (
        inventoryIcon
      )}
      <input
        role="combobox"
        disabled={props.disabled}
        aria-label={props['aria-label']}
        aria-expanded={false}
        aria-autocomplete="list"
        readOnly
        value={props.getOption(locKey).label}
        onFocus={() => setActive('keyboard')}
        className="min-w-0 flex-1 text-ellipsis bg-transparent pl-1.5 outline-none"
      />
      {arrowIcon}
    </label>
  )
}

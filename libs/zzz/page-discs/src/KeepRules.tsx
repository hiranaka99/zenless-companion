import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import {
  allDiscSetKeys,
  allDiscSlotKeys,
  allDiscSubStatKeys,
  type CharacterKey,
  discSlotToMainStatKeys,
  isDiscSetKey,
} from '@zenless-companion/zzz/consts'
import {
  type DiscRule,
  maxStartingLines,
  ruleIssue,
  sameRule,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import { checkDiscRule } from '@zenless-companion/zzz/solver/disc-advice'
import { DiscStat, discStatName } from '@zenless-companion/zzz/ui/disc'
import { XIcon } from 'lucide-react'
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { InfoButton } from './InfoButton'
import { CopyPreview } from './LockPreferences'
import { RuleResult, RuleSummary } from './RuleDetails'

export function KeepRules({
  agent,
  rules,
}: {
  agent: CharacterKey
  rules: DiscRule[]
}) {
  const { t } = useTranslation('disc')
  const { database } = useDatabaseContext()
  const [editing, edit] = useState<DiscRule>()
  const add = useRef<HTMLButtonElement>(null)
  function change(original: DiscRule, next?: DiscRule) {
    database.discFarming.set(({ rules }) => ({
      rules: original.name
        ? rules.flatMap((rule) =>
            sameRule(original, rule) ? (next ? [next] : []) : [rule]
          )
        : next
          ? [...rules, next]
          : rules,
    }))
  }
  return (
    <div className="mt-4 space-y-3 border-t pt-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-heading">{t('rules.title')}</h4>
        <Button
          ref={add}
          variant="outline"
          aria-disabled={!!editing}
          className="max-md:h-11 pointer-coarse:h-11 aria-disabled:opacity-50"
          aria-expanded={!!editing && !editing.name}
          onClick={() =>
            !editing &&
            edit({
              agent,
              name: '',
              enabled: true,
              future: false,
              sets: [],
              slots: [],
              mains: {},
              required: [],
              preferred: [],
              starting: 0,
            })
          }
        >
          {t('rules.add')}
        </Button>
      </div>
      {rules.map((rule) => (
        <div key={rule.name} className="flex flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1 basis-52 wrap-anywhere">
            <label className="flex min-h-9 items-center gap-2 font-semibold max-md:min-h-11 pointer-coarse:min-h-11">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                aria-label={t('rules.enable', { name: rule.name })}
                checked={rule.enabled}
                disabled={!!editing}
                onChange={() =>
                  change(rule, { ...rule, enabled: !rule.enabled })
                }
              />
              {rule.name}
              {rule.future && <> · {t('rules.future')}</>}
            </label>
            {rule.enabled ? (
              <RuleSummary rule={rule} />
            ) : (
              <p>{t('rules.disabled')}</p>
            )}
          </div>
          <Button
            variant="ghost"
            className="max-md:h-11 pointer-coarse:h-11"
            disabled={!!editing}
            aria-label={t('rules.editNamed', { name: rule.name })}
            onClick={() => edit(rule)}
          >
            {t('rules.edit')}
          </Button>
        </div>
      ))}
      {editing && (
        <RuleEditor
          key={editing.name}
          original={editing}
          close={() => {
            edit(undefined)
            add.current?.focus()
          }}
          change={change}
        />
      )}
    </div>
  )
}

function toggle<T>(values: T[], key: T) {
  return values.includes(key)
    ? values.filter((value) => value !== key)
    : [...values, key]
}

function RuleEditor({
  original,
  close,
  change,
}: {
  original: DiscRule
  close: () => void
  change: (original: DiscRule, next?: DiscRule) => void
}) {
  const { t } = useTranslation(['disc', 'discNames_gen'])
  const { database } = useDatabaseContext()
  const { rules } = useDataEntryBase(database.discFarming)
  const [draft, setDraft] = useState(original)
  const nameId = useId()
  const chanceId = useId()
  const startingId = useId()
  const futureHintId = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => nameInput.current?.focus(), [])
  const patch = (value: Partial<DiscRule>) => setDraft({ ...draft, ...value })
  const issue =
    ruleIssue(draft) ??
    (rules.some((rule) => sameRule(rule, draft) && !sameRule(rule, original))
      ? 'duplicate'
      : undefined)
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <label htmlFor={nameId} className="grid gap-1">
          {t('rules.name')}
          <Input
            id={nameId}
            ref={nameInput}
            value={draft.name}
            required
            className="max-md:h-11 pointer-coarse:h-11"
            onChange={(event) => patch({ name: event.target.value })}
          />
        </label>
        <div className="flex items-center gap-1">
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              aria-describedby={futureHintId}
              checked={draft.future}
              onChange={() => patch({ future: !draft.future })}
            />
            {t('rules.labelFuture')}
          </label>
          <InfoButton
            label={t('rules.futureInfo')}
            text={t('rules.futureHint')}
          />
          <span id={futureHintId} hidden>
            {t('rules.futureHint')}
          </span>
        </div>
        <label className="grid gap-1">
          {t('rules.addSet')}
          <select
            className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-2 focus-visible:ring-2 focus-visible:ring-ring"
            value=""
            onChange={(event) => {
              const key = event.target.value
              if (isDiscSetKey(key)) patch({ sets: [...draft.sets, key] })
            }}
          >
            <option value="">
              {t(draft.sets.length ? 'rules.alternative' : 'rules.anySet')}
            </option>
            {allDiscSetKeys
              .filter((key) => !draft.sets.includes(key))
              .map((key) => (
                <option key={key} value={key}>
                  {t(`discNames_gen:${key}`)}
                </option>
              ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-1">
          {draft.sets.map((key) => {
            const set = t(`discNames_gen:${key}`)
            return (
              <Button
                key={key}
                variant="outline"
                className="h-auto min-h-9 max-w-full whitespace-normal py-1 max-md:min-h-11 pointer-coarse:min-h-11"
                aria-label={t('rules.removeSet', { set })}
                onClick={() => patch({ sets: toggle(draft.sets, key) })}
              >
                <img
                  src={discDefIcon(key)}
                  alt=""
                  className="size-6 shrink-0"
                />
                <span className="wrap-anywhere">{set}</span>
                <XIcon />
              </Button>
            )
          })}
        </div>
        <Choices
          title={t('rules.slots')}
          options={allDiscSlotKeys}
          selected={draft.slots}
          label={(slotKey) => t('slotName', { slotKey })}
          onToggle={(slot) => {
            const mains = { ...draft.mains }
            delete mains[slot]
            patch({ slots: toggle(draft.slots, slot).sort(), mains })
          }}
        />
        {draft.slots.map((slotKey) => {
          const options = discSlotToMainStatKeys[slotKey]
          if (options.length === 1) return null
          const selected = draft.mains[slotKey] ?? []
          return (
            <Choices
              key={slotKey}
              title={t('rules.mains', { slotKey })}
              options={options}
              selected={selected}
              label={(key) => <DiscStat statKey={key} />}
              onToggle={(key) => {
                const mains = { ...draft.mains }
                const values = toggle(selected, key)
                if (values.length) mains[slotKey] = values
                else delete mains[slotKey]
                patch({ mains })
              }}
            />
          )
        })}
        {(['required', 'preferred'] as const).map((kind) => (
          <Choices
            key={kind}
            title={t(`rules.${kind}`)}
            options={allDiscSubStatKeys}
            selected={draft[kind]}
            label={(key) => <DiscStat statKey={key} />}
            name={(key) =>
              t(kind === 'required' ? 'rules.require' : 'rules.prefer', {
                stat: discStatName(key),
              })
            }
            onToggle={(key) => {
              const other = kind === 'required' ? 'preferred' : 'required'
              patch({
                [kind]: toggle(draft[kind], key),
                [other]: draft[other].filter((value) => value !== key),
              })
            }}
          />
        ))}
        <div className="grid gap-2 sm:grid-cols-2">
          <label htmlFor={startingId} className="grid content-end gap-1">
            {t('rules.starting')}
            <Input
              id={startingId}
              type="number"
              min={0}
              max={maxStartingLines}
              className="max-md:h-11 pointer-coarse:h-11"
              value={Number.isNaN(draft.starting) ? '' : draft.starting}
              onChange={(event) =>
                patch({ starting: event.target.valueAsNumber })
              }
            />
          </label>
          <label htmlFor={chanceId} className="grid content-end gap-1">
            {t('rules.chance')}
            <Input
              id={chanceId}
              type="number"
              min={1}
              max={100}
              className="max-md:h-11 pointer-coarse:h-11"
              value={draft.chance ?? ''}
              onChange={(event) =>
                patch({
                  chance:
                    event.target.value === ''
                      ? undefined
                      : event.target.valueAsNumber,
                })
              }
            />
          </label>
        </div>
        {issue && (
          <p className="text-destructive" role="alert">
            {t(`rules.${issue}`, { max: maxStartingLines })}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="max-md:h-11 pointer-coarse:h-11"
            disabled={!!issue}
            onClick={() => {
              change(original, draft)
              close()
            }}
          >
            {t('rules.save')}
          </Button>
          <Button
            className="max-md:h-11 pointer-coarse:h-11"
            variant="ghost"
            onClick={close}
          >
            {t('strictness.cancel')}
          </Button>
          {original.name && (
            <Button
              className="text-destructive max-md:h-11 pointer-coarse:h-11"
              variant="ghost"
              onClick={() => {
                change(original)
                close()
              }}
            >
              {t('rules.remove')}
            </Button>
          )}
        </div>
      </div>
      <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <CopyPreview>
          {(disc, advice) => {
            const check = advice.checks.find(
              (check) => check.agent === draft.agent
            )
            const verdict =
              advice.verdict === 'lock' && !advice.pendingLock
                ? 'confirmed'
                : (advice.verdict ?? 'incomplete')
            return (
              <>
                <p className="mb-3">
                  {t('strictness.current', { verdict: t(`advice.${verdict}`) })}
                </p>
                {check && !issue && (
                  <RuleResult
                    result={checkDiscRule(
                      draft,
                      disc,
                      check.comparison,
                      advice.startingKeys
                    )}
                  />
                )}
              </>
            )
          }}
        </CopyPreview>
      </div>
    </div>
  )
}

function Choices<T extends string>({
  title,
  options,
  selected,
  label,
  name,
  onToggle,
}: {
  title: string
  options: readonly T[]
  selected: T[]
  label: (key: T) => ReactNode
  /** Accessible name, where the label alone depends on the group's title. */
  name?: (key: T) => string
  onToggle: (key: T) => void
}) {
  return (
    <fieldset>
      <legend className="font-medium">{title}</legend>
      <div className="flex flex-wrap gap-x-4">
        {options.map((key) => (
          <label
            key={key}
            className="flex min-h-9 cursor-pointer items-center gap-2 max-md:min-h-11 pointer-coarse:min-h-11"
          >
            <input
              className="size-4 accent-primary"
              type="checkbox"
              aria-label={name?.(key)}
              checked={selected.includes(key)}
              onChange={() => onToggle(key)}
            />
            {label(key)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

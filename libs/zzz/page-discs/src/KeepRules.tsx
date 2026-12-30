import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import {
  allDiscSlotKeys,
  allDiscSubStatKeys,
  type CharacterKey,
  discSlotToMainStatKeys,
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
import { ChevronDownIcon } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Choices, SetPicker, toggle } from './DiscChoices'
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
  const [open, setOpen] = useState<boolean>()
  const expanded = open ?? rules.length > 0
  const panel = useId()
  const disclosure = useRef<HTMLButtonElement>(null)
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
    <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-3 border-t pt-3 text-sm">
      <h4 className="grow">
        <button
          ref={disclosure}
          type="button"
          className="flex min-h-9 w-full items-center gap-2 text-left font-semibold text-heading hover:text-primary max-md:min-h-11 pointer-coarse:min-h-11"
          aria-expanded={expanded}
          aria-controls={panel}
          onClick={() => setOpen(!expanded)}
        >
          <ChevronDownIcon
            aria-hidden
            className={expanded ? 'size-4' : 'size-4 -rotate-90'}
          />
          {t('rules.title')}
        </button>
      </h4>
      <div id={panel} hidden={!expanded} className="contents">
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
        {rules.map((rule) => (
          <div
            key={rule.name}
            className="flex w-full flex-wrap items-start gap-2"
          >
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
            close={(removed) => {
              edit(undefined)
              if (removed && rules.length === 1) {
                setOpen(undefined)
                disclosure.current?.focus()
              } else add.current?.focus()
            }}
            change={change}
          />
        )}
      </div>
    </div>
  )
}

function RuleEditor({
  original,
  close,
  change,
}: {
  original: DiscRule
  close: (removed?: boolean) => void
  change: (original: DiscRule, next?: DiscRule) => void
}) {
  const { t } = useTranslation('disc')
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
    <div className="grid w-full min-w-0 gap-4 lg:grid-cols-2">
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
        <SetPicker
          sets={draft.sets}
          placeholder={t('rules.anySet')}
          onChange={(sets) => patch({ sets })}
        />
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
            onClick={() => close()}
          >
            {t('strictness.cancel')}
          </Button>
          {original.name && (
            <Button
              className="text-destructive max-md:h-11 pointer-coarse:h-11"
              variant="ghost"
              onClick={() => {
                change(original)
                close(true)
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

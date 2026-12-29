import { allPhaseKeys } from '@zenless-companion/zzz/consts'
import type { AccountData } from '@zenless-companion/zzz/db'
import { Checkbox } from '@zenless-companion/zzz/kit/checkbox'
import { Input } from '@zenless-companion/zzz/kit/input'
import { Label } from '@zenless-companion/zzz/kit/label'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type Goal, importedPity, modelSource, targetOdds } from './odds'
import { affordablePulls, type ChannelHistory, hardPity } from './pulls'

type Selection = {
  owned: number
  target: number
  pity: string
  // A manual guarantee expires when a new S-Rank arrives in the history.
  guaranteedAfter?: string
}
const firstCopy: Selection = {
  owned: 0,
  target: 1,
  pity: '0',
}
export const initialPlan = { 2: firstCopy, 3: firstCopy, pulls: '' }

// Index by total copies, so M0 is one Agent and W1 is one W-Engine.
// HakushinData c89ce79 (3.4), character/1191.json:2324-2361 and weapon/14119.json:95-116.
const levels = {
  2: [0, 1, 2, 3, 4, 5, 6].map((level) => `M${level}`),
  3: allPhaseKeys.map((phase) => `W${phase}`),
}

const types = [2, 3] as const

function wholeNumber(value: string) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
    ? Number(value)
    : Number.NaN
}

export function PullOdds({
  channels = [],
  items,
  histories,
  plan,
  onChange,
}: Pick<AccountData, 'channels' | 'items'> & {
  histories: ChannelHistory[]
  plan: typeof initialPlan
  onChange: (plan: typeof initialPlan) => void
}) {
  const { t, i18n } = useTranslation('page_pulls')
  const [now] = useState(() => Date.now() / 1000)
  const budgetId = useId()
  // Both regular limited channels spend the same Encrypted Master Tapes.
  const budget = affordablePulls({ cost: [{ itemId: 111, count: 1 }] }, items)
  const pulls = budget?.pulls ?? wholeNumber(plan.pulls)
  const goals = types.map((type) => {
    const { owned, target, pity, guaranteedAfter } = plan[type]
    const lastS =
      histories.find((h) => h.channelType === type)?.sRanks[0]?.pull.id ?? ''
    const imported = importedPity(type, channels, histories, now)
    const copies = Math.max(0, target - owned)
    const count = imported?.pity ?? wholeNumber(pity)
    return {
      type,
      copies,
      pity: count,
      lastS,
      guaranteed: !!imported?.guaranteed || guaranteedAfter === lastS,
      imported,
      invalid: copies > 0 && !(count >= 0 && count < hardPity[type]),
    }
  })
  const target = types
    .map((type) => levels[type][plan[type].target - 1])
    .filter(Boolean)
    .join(' + ')
  const needed = goals
    .filter((g) => g.copies > 0)
    .map(({ type, copies }) =>
      t(type === 2 ? 'odds.agents' : 'odds.engines', { count: copies })
    )
  const invalidPity = goals.some((g) => g.invalid)
  const odds =
    target && Number.isFinite(pulls) && !invalidPity
      ? targetOdds(pulls, goals[0], goals[1])
      : undefined
  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(24rem,34rem)_1fr] lg:grid-rows-[auto_1fr]">
      <div className="lg:row-span-2 max-lg:border-t max-lg:pt-5">
        {goals.map((goal) => (
          <ChannelGoal
            key={goal.type}
            goal={goal}
            selection={plan[goal.type]}
            onChange={(value) => onChange({ ...plan, [goal.type]: value })}
          />
        ))}
      </div>
      <div className="space-y-4 max-lg:order-first">
        {!budget && (
          <div className="grid w-fit gap-2">
            <Label htmlFor={budgetId}>{t('odds.budget')}</Label>
            <Input
              id={budgetId}
              type="number"
              inputMode="numeric"
              min={0}
              value={plan.pulls}
              className="max-w-40 max-md:h-11"
              aria-invalid={!!plan.pulls && !Number.isFinite(pulls)}
              onChange={(e) => onChange({ ...plan, pulls: e.target.value })}
            />
          </div>
        )}
        <div role="status" className="space-y-2">
          <SectionHeading>
            {target ? t('odds.chance', { target }) : t('odds.pick')}
          </SectionHeading>
          {odds ? (
            <>
              <p className="font-display text-4xl text-muted-foreground leading-none">
                <span className="text-6xl text-heading">
                  {formatChance(odds, pulls, i18n.language)}
                </span>{' '}
                {t('odds.with', { count: pulls })}
              </p>
              {!needed.length ? (
                <p className="text-positive">{t('odds.met')}</p>
              ) : pulls >= odds.worstCase ? (
                <p className="text-positive">{t('odds.enough')}</p>
              ) : (
                <p>{t('odds.short', { count: odds.worstCase - pulls })}</p>
              )}
            </>
          ) : (
            target && <p>{t(invalidPity ? 'odds.checkPity' : 'odds.enter')}</p>
          )}
        </div>
      </div>
      <details className="max-w-prose border-t text-sm">
        <summary className="cursor-pointer py-3 font-medium text-primary">
          {t('odds.how')}
        </summary>
        <div className="space-y-2 text-muted-foreground">
          {!!needed.length && (
            <p>
              {t('odds.need', {
                copies: new Intl.ListFormat(i18n.language).format(needed),
              })}
            </p>
          )}
          {budget && (
            <p>
              {t('odds.pool', {
                tapes: t('now.tape.111', { count: budget.tapes }),
                polychromes: t('now.polychromes', {
                  count: budget.polychromes,
                }),
              })}
            </p>
          )}
          <p>{t('odds.rules')}</p>
          <p>{t('odds.guaranteeHelp')}</p>
          <p>
            {t('odds.model')}{' '}
            <a
              className="text-primary underline"
              href={modelSource}
              target="_blank"
              rel="noreferrer"
            >
              {t('odds.source')}
            </a>
          </p>
        </div>
      </details>
    </div>
  )
}

// Keep very small chances visible and reserve 100% for a real guarantee.
function formatChance(
  { chance, worstCase }: ReturnType<typeof targetOdds>,
  pulls: number,
  language: string
) {
  const percent = new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 2,
  })
  if (pulls >= worstCase) return percent.format(1)
  if (chance > 0 && chance < 0.0001) return `<${percent.format(0.0001)}`
  if (chance > 0.9999) return `>${percent.format(0.9999)}`
  return percent.format(chance)
}

function ChannelGoal({
  goal,
  selection,
  onChange,
}: {
  goal: Goal & {
    type: 2 | 3
    imported: ReturnType<typeof importedPity>
    lastS: string
    invalid: boolean
  }
  selection: Selection
  onChange: (value: Selection) => void
}) {
  const { t } = useTranslation('page_pulls')
  const id = useId()
  const { type, copies, guaranteed, imported, invalid } = goal
  const name = t(type === 2 ? 'odds.mindscape' : 'odds.wengine')
  return (
    <section className="space-y-3 border-t py-5 first:border-t-0 first:pt-0">
      <SectionHeading>{name}</SectionHeading>
      <div className="grid grid-cols-3 gap-3">
        {(['owned', 'target'] as const).map((field) => (
          <div key={field} className="grid gap-2">
            <Label htmlFor={id + field}>{t(`odds.${field}`)}</Label>
            <Select
              value={String(selection[field])}
              onValueChange={(value) =>
                onChange({ ...selection, [field]: Number(value) })
              }
            >
              <SelectTrigger
                id={id + field}
                aria-label={t(`odds.${field}Label`, { name })}
                className="w-full max-md:data-[size=default]:h-11"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {[t('odds.none'), ...levels[type]].map((label, i) => (
                  <SelectItem
                    key={label}
                    value={String(i)}
                    className="max-md:min-h-11"
                  >
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        <div className="grid gap-2">
          {imported ? (
            <>
              <span className="font-medium text-sm leading-none">
                {t('odds.pity')}
              </span>
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <span className="font-semibold text-heading">
                  {imported.pity}
                </span>{' '}
                / {hardPity[type]}
              </p>
            </>
          ) : (
            <>
              <Label htmlFor={id}>{t('odds.pity')}</Label>
              <Input
                id={id}
                type="number"
                inputMode="numeric"
                className="max-md:h-11"
                min={0}
                max={hardPity[type] - 1}
                aria-invalid={invalid}
                aria-label={t('odds.pityLabel', { name })}
                value={selection.pity}
                disabled={!copies}
                onChange={(e) =>
                  onChange({ ...selection, pity: e.target.value })
                }
              />
            </>
          )}
        </div>
      </div>
      {copies > 0 && (
        <>
          {!imported && (
            <p className="text-muted-foreground text-sm">
              {t('odds.manual', { max: hardPity[type] - 1 })}
            </p>
          )}
          <Label className="w-fit leading-snug max-md:min-h-11">
            <Checkbox
              checked={guaranteed}
              disabled={!!imported?.guaranteed}
              onCheckedChange={(checked) =>
                onChange({
                  ...selection,
                  guaranteedAfter: checked === true ? goal.lastS : undefined,
                })
              }
            />
            {t(type === 2 ? 'odds.agentGuaranteed' : 'odds.engineGuaranteed')}
          </Label>
        </>
      )}
    </section>
  )
}

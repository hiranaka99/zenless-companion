import { range } from '@zenless-companion/common/util'
import { commonDefIcon } from '@zenless-companion/zzz/assets/common'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import {
  allSkillKeys,
  allWengineKeys,
  coreByLevel,
  getLevelString,
  type MilestoneKey,
  milestoneLevels,
  milestoneMaxLevel,
  type SkillKey,
  skillByLevel,
  type WengineKey,
} from '@zenless-companion/zzz/consts'
import type { UpgradePlan } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import { ChevronDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { newAgent, newWengine } from './costs'
import { materialIcon } from './materialIcon'
import { Picker } from './Picker'
import type { StepKey } from './planSteps'
import type { PlanView } from './usePlans'

type Levels = { level: number; promotion: MilestoneKey }

// Halfway to a promotion, the game unlocks more levels of the skills.
const goalLevels: Levels[] = [
  ...milestoneLevels.map(([level, promotion]) => ({ level, promotion })),
  ...([1, 2, 3, 4, 5] as const).map((promotion) => ({
    level: milestoneMaxLevel[promotion] - 5,
    promotion,
  })),
].sort((a, b) => b.level - a.level || b.promotion - a.promotion)

/** What is still ahead, and the goal itself even if the Agent is past it. */
function levelOptions(now: Levels, goal: Levels) {
  const isGoal = ({ level, promotion }: Levels) =>
    level === goal.level && promotion === goal.promotion
  const options = goalLevels.filter(
    (option) =>
      isGoal(option) ||
      (option.level >= now.level && option.promotion >= now.promotion)
  )
  return options.some(isGoal) ? options : [goal, ...options]
}

export const coreLetter = (core: number) => 'ABCDEF'[core - 1]

function GoalLabel({ icon, children }: { icon?: string; children: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2 max-[22rem]:gap-1">
      <span className="size-7 shrink-0 max-[22rem]:size-6">
        {icon && <img src={icon} alt="" className="size-full object-contain" />}
      </span>
      {children}
    </span>
  )
}

function GoalRow({
  icon,
  label,
  now,
  children,
}: {
  icon?: string
  label: string
  now: string
  children: ReactNode
}) {
  return (
    <div className="grid min-h-12 grid-cols-[1fr_4.5rem_7rem] items-center gap-3 border-t py-1.5 max-md:min-h-14">
      <GoalLabel icon={icon}>{label}</GoalLabel>
      <span className="text-right text-muted-foreground">{now}</span>
      {children}
    </div>
  )
}

function GoalSelect({
  step,
  label,
  value,
  options,
  onChange,
}: {
  step: StepKey
  label: string
  value: string
  options: { value: string; text: string }[]
  onChange: (value: string) => void
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        data-plan-step={step}
        aria-label={label}
        className="w-full data-[size=default]:max-md:h-11"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(({ value, text }) => (
          <SelectItem key={value} value={value} className="max-md:min-h-11">
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function LevelGoal({
  step,
  label,
  now,
  goal,
  onChange,
}: {
  step: StepKey
  label: string
  now: Levels
  goal: Levels
  onChange: (levels: Levels) => void
}) {
  const options = levelOptions(now, goal)
  const text = ({ level, promotion }: Levels) =>
    getLevelString(level, promotion)
  return (
    <GoalSelect
      step={step}
      label={label}
      value={text(goal)}
      options={options.map((option) => ({
        value: text(option),
        text: text(option),
      }))}
      onChange={(value) => {
        const option = options.find((option) => text(option) === value)
        if (option) onChange(option)
      }}
    />
  )
}

export function Goals({ view }: { view: PlanView }) {
  const { t } = useTranslation('page_plan')
  const { t: tName } = useTranslation('charNames_gen')
  const { database } = useDatabaseContext()
  const { plan, character } = view
  const now = character ?? newAgent
  const save = (change: Partial<UpgradePlan>) =>
    database.plans.put({ ...plan, ...change })

  // The Agent's level limits both, and a reached goal stays in the list.
  const upTo = (from: number, limit: number, goal: number) =>
    range(Math.min(from, goal), Math.max(limit, goal))
  const skillRow = (key: SkillKey) => (
    <GoalRow
      key={key}
      icon={commonDefIcon(key)}
      label={t(`goals.${key}`)}
      now={String(now[key])}
    >
      <GoalSelect
        step={key}
        label={t(`goals.${key}`)}
        value={String(plan[key])}
        options={upTo(now[key], skillByLevel(plan.level), plan[key]).map(
          (level) => ({ value: String(level), text: String(level) })
        )}
        onChange={(level) => save({ [key]: Number(level) })}
      />
    </GoalRow>
  )
  const core = (level: number) => coreLetter(level) ?? t('goals.noCore')
  return (
    <section aria-label={t('goals.title', { agent: tName(plan.agent) })}>
      <div className="grid h-10 grid-cols-[1fr_4.5rem_7rem] items-center gap-3 text-[0.9375rem] text-muted-foreground">
        <span className="col-start-2 text-right">{t('goals.now')}</span>
        <span className="pl-3">{t('goals.goal')}</span>
      </div>
      <GoalRow
        icon={materialIcon('agentExp')}
        label={t('goals.level')}
        now={getLevelString(now.level, now.promotion)}
      >
        <LevelGoal
          step="level"
          label={t('goals.level')}
          now={now}
          goal={plan}
          onChange={save}
        />
      </GoalRow>
      {allSkillKeys.map(skillRow)}
      <GoalRow
        icon={commonDefIcon('core')}
        label={t('goals.core')}
        now={core(now.core)}
      >
        <GoalSelect
          step="core"
          label={t('goals.core')}
          value={String(plan.core)}
          options={upTo(now.core, coreByLevel(plan.level), plan.core).map(
            (level) => ({ value: String(level), text: core(level) })
          )}
          onChange={(level) => save({ core: Number(level) })}
        />
      </GoalRow>
      <WengineGoal view={view} save={save} />
      {!character && (
        <p className="border-t pt-3 text-muted-foreground text-sm">
          {t('goals.notInRoster')}
        </p>
      )}
    </section>
  )
}

const noWengine = 'none'

function WengineGoal({
  view: { plan, wengine: copy },
  save,
}: {
  view: PlanView
  save: (change: Partial<UpgradePlan>) => void
}) {
  const { t } = useTranslation('page_plan')
  const { t: tName } = useTranslation('wengineNames_gen')
  const { database } = useDatabaseContext()
  const goal = plan.wengine
  const now = copy ?? newWengine

  const owned = new Set(database.wengines.values.map(({ key }) => key))
  const { specialty } = getCharacterMeta(plan.agent)
  const usable = allWengineKeys.filter(
    (key) => getWengineStat(key).type === specialty
  )
  const item = (key: WengineKey) => ({
    key,
    name: tName(key),
    image: wengineThumbnail(key),
  })
  const none = { key: noWengine, name: t('goals.noWengine') } as const
  return (
    <>
      <div className="flex min-h-12 items-center gap-3 border-t py-1.5 max-md:min-h-14">
        <GoalLabel icon={goal && wengineThumbnail(goal.key)}>
          {t('goals.wengine')}
        </GoalLabel>
        <Picker<WengineKey | typeof noWengine>
          data-plan-step="wengine"
          variant="outline"
          className="ml-auto min-w-0 max-w-56 shrink justify-between max-md:h-11"
          aria-label={`${t('goals.wengine')}: ${goal ? tName(goal.key) : none.name}`}
          search={t('goals.searchWengine')}
          empty={t('goals.noneFound')}
          groups={[
            {
              heading: t('goals.ownedWengines'),
              items: [
                ...(goal ? [none] : []),
                ...usable.filter((key) => owned.has(key)).map(item),
              ],
            },
            {
              heading: t('goals.otherWengines'),
              items: usable.filter((key) => !owned.has(key)).map(item),
            },
          ]}
          onPick={(key) =>
            save({
              wengine:
                key === noWengine
                  ? undefined
                  : { key, level: 60, modification: 5 },
            })
          }
        >
          <span className="truncate">{goal ? tName(goal.key) : none.name}</span>
          <ChevronDownIcon aria-hidden className="opacity-50" />
        </Picker>
      </div>
      {goal && (
        <GoalRow
          icon={materialIcon('wengineExp')}
          label={t('goals.wengineLevel')}
          now={
            copy
              ? getLevelString(copy.level, copy.modification)
              : t('goals.noCopy')
          }
        >
          <LevelGoal
            step="wengineLevel"
            label={t('goals.wengineLevel')}
            now={{ level: now.level, promotion: now.modification }}
            goal={{ level: goal.level, promotion: goal.modification }}
            onChange={({ level, promotion }) =>
              save({
                wengine: { key: goal.key, level, modification: promotion },
              })
            }
          />
        </GoalRow>
      )}
    </>
  )
}

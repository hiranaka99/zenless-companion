import { getUnitStr, notEmpty } from '@zenless-companion/common/util'
import { bangbooAsset } from '@zenless-companion/zzz/assets/bangboos'
import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import {
  getMainCharacterKey,
  getTeamEnemy,
  getTeamTarget,
  isStunnedConditional,
  type Team,
  teamCharacterKeys,
} from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDiscSets,
  useDiscs,
  usePickedEnemy,
  useTargetSetting,
  useTeamSlice,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import {
  CharStatsDisplay,
  DiscSheetDisplay,
  incompleteCharSheets,
  incompleteSheetLabel,
  OptTargetTagRowSxProvider,
  SunbringerEmberburstDisplay,
  TagDisplay,
  WengineSheetDisplay,
} from '@zenless-companion/zzz/formula-ui'
import { useCharacterNames } from '@zenless-companion/zzz/ui/character'
import { statHighlightScope } from '@zenless-companion/zzz/ui/highlight'
import { type ComponentProps, Fragment, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { AnomalySection } from './Anomaly'
import { activeConditionals, stunnedText } from './assumptions'
import { BonusStatsSection } from './BonusStats'
import { CharSheetSection } from './CharSheetsDisplay'
import { EnemyStatsSection } from './EnemyStats'
import { EquippedGrid } from './Optimize/EquippedGrid'
import { type SetupSection, setupSectionId } from './optimizeSections'
import { SettingRow } from './SettingRow'
import { TeammatesSection } from './Teammates'

/** Stat icons stand in front of their text, which the base styles would break. */
const inlineIcons = '[&_svg[style*=vertical-align]]:inline-block'

/** A row that `openSetting` finds by its key. */
function SetupRow({
  id,
  children,
  ...row
}: { id: SetupSection } & Omit<ComponentProps<typeof SettingRow>, 'label'>) {
  const { t } = useTranslation('page_optimize')
  return (
    <div id={setupSectionId(id)} className={inlineIcons}>
      <SettingRow label={t(`setupRows.${id}`)} {...row}>
        {/* Marks the rows of the target. The editor can be outside the page. */}
        {children && (
          <OptTargetTagRowSxProvider>
            <div className={inlineIcons}>{children}</div>
          </OptTargetTagRowSxProvider>
        )}
      </SettingRow>
    </div>
  )
}

/** Counts the conditionals that are on, by the row that has them. */
function countOn(team: Team) {
  const agent = getMainCharacterKey(team)
  const counts = { teammates: 0, anomaly: 0, emberburst: 0, own: 0 }
  const gear: Record<string, number> = {}
  for (const conditional of activeConditionals(team)) {
    const { sheet, src, condKey } = conditional
    if (isStunnedConditional(conditional)) continue
    if (sheet === 'anomaly') counts.anomaly++
    else if (src !== agent) counts.teammates++
    else if (sheet !== agent) gear[sheet] = (gear[sheet] ?? 0) + 1
    else if (isEmberburstInput(agent, condKey)) counts.emberburst++
    else counts.own++
  }
  return { ...counts, gear }
}

function useOnText() {
  const { t } = useTranslation('page_optimize')
  return (count: number) =>
    count ? t('setupRows.on', { count }) : t('setupRows.noneOn')
}

const isEmberburstInput = (agent: string, name: string) =>
  agent === 'Sunbringer' &&
  (name.endsWith('_uses') ||
    ['maimInstances', 'teammateMaimDmg', 'devoteesPhantom'].includes(name))

// Always the same elements, so the value of a row changes without its editor.
const squadEditor = <TeammatesSection />
const enemyEditor = <EnemyStatsSection />
const bonusStatsEditor = <BonusStatsSection />
const anomalyEditor = <AnomalySection />
const mechanics = <CharSheetSection />

/** The Agent's own setup. Each row shows what is in use and opens its editor. */
export function SetupRows() {
  const { key } = useCharacterContext()!
  const counts = useTeamSlice(key, countOn)
  const on = useOnText()
  return (
    <>
      <SquadRow conditionals={counts.teammates} />
      <EnemyRow />
      <ConditionalsRow counts={counts.gear} />
      <BonusStatsRow />
      <SetupRow id="anomaly" editor="inline" value={on(counts.anomaly)}>
        {anomalyEditor}
      </SetupRow>
      {key === 'Sunbringer' && (
        <SetupRow id="emberburst" value={on(counts.emberburst)}>
          <Suspense fallback={null}>
            <SunbringerEmberburstDisplay />
          </Suspense>
        </SetupRow>
      )}
    </>
  )
}

/** What the Agent wears and can do, which a search takes as it is. */
export function AgentRows({ onEditAgent }: { onEditAgent: () => void }) {
  const { key } = useCharacterContext()!
  const { own } = useTeamSlice(key, countOn)
  const incomplete = !!incompleteCharSheets[key]
  const on = useOnText()
  return (
    <>
      <GearRow onEditAgent={onEditAgent} />
      <SetupRow
        id="charSheet"
        value={on(own)}
        warning={incomplete}
        detail={incomplete && incompleteSheetLabel}
      >
        {mechanics}
      </SetupRow>
    </>
  )
}

const getBangboo = ({ bangboo }: Team) => bangboo

function SquadRow({ conditionals }: { conditionals: number }) {
  const { t } = useTranslation(['page_optimize', 'bangbooNames_gen'])
  const { key } = useCharacterContext()!
  const { names } = useCharacterNames()
  const teammates = useTeamSlice(key, teamCharacterKeys)
    .slice(1)
    .filter(notEmpty)
  const bangboo = useTeamSlice(key, getBangboo)
  return (
    <SetupRow
      id="teammates"
      value={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {(!!teammates.length || bangboo) && (
            <span className="flex gap-1">
              {teammates.map((teammate) => (
                <Portrait key={teammate} src={characterSelections[teammate]} />
              ))}
              {bangboo && <Portrait src={bangbooAsset(bangboo.key, 'icon')} />}
            </span>
          )}
          <span className="min-w-0">
            {teammates.map((teammate) => names[teammate]).join(', ') ||
              t('setupRows.noTeammates')}
          </span>
        </span>
      }
      detail={[
        bangboo ? t(`bangbooNames_gen:${bangboo.key}`) : t('bangboo.none'),
        !!conditionals && t('conditionalsOn', { count: conditionals }),
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      {squadEditor}
    </SetupRow>
  )
}

const Portrait = ({ src }: { src: string }) => (
  <img src={src} alt="" decoding="async" className="size-10 object-contain" />
)

const getStunned = (team: Team) => ({
  hits: getTeamTarget(team).hits.map(({ stunned }) => ({ stunned })),
  shared: activeConditionals(team).some(isStunnedConditional),
})

function EnemyRow() {
  const { t } = useTranslation('page_optimize')
  const { key } = useCharacterContext()!
  const enemy = useTeamSlice(key, getTeamEnemy)
  const picked = usePickedEnemy(enemy)
  const { hits, shared } = useTeamSlice(key, getStunned)
  return (
    <SetupRow
      id="enemyStats"
      value={picked ? picked.choice.name : t('setupRows.ownEnemy')}
      detail={[
        stunnedText(t, hits.length ? hits : [{}], shared),
        t('setupRows.def', { value: enemy.enemyDef }),
        picked?.changed && t('setupRows.enemyChanged'),
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      {enemyEditor}
    </SetupRow>
  )
}

function ConditionalsRow({ counts }: { counts: Record<string, number> }) {
  const on = useOnText()
  const { t } = useTranslation([
    'page_optimize',
    'wengineNames_gen',
    'discNames_gen',
  ])
  const { equippedDiscs, equippedWengine } = useCharacterContext()!
  const sets = useDiscSets(useDiscs(equippedDiscs))
  const wengine = useWengine(equippedWengine)
  const worn = Object.entries(sets)
  const sets4p = worn.filter(([, count]) => count >= 4).map(([set]) => set)
  const names = [
    wengine && t(`wengineNames_gen:${wengine.key}`),
    ...sets4p.map((set) => t(`discNames_gen:${set}`)),
  ].filter(Boolean)
  // Those of other gear are kept, but do nothing until it is worn.
  const used = [wengine?.key, ...sets4p].reduce(
    (sum, sheet) => sum + ((sheet && counts[sheet]) || 0),
    0
  )
  if (!wengine && !worn.length)
    return <SetupRow id="Conditionals" value={t('setupRows.noGear')} />
  return (
    <SetupRow id="Conditionals" value={on(used)} detail={names.join(', ')}>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] items-start gap-4">
        {wengine && <WengineSheetDisplay wengine={wengine} />}
        {worn.map(([setKey, count]) => (
          <DiscSheetDisplay
            key={setKey}
            setKey={setKey}
            fade2={count < 2}
            fade4={count < 4}
          />
        ))}
      </div>
    </SetupRow>
  )
}

function BonusStatsRow() {
  const { t } = useTranslation('page_optimize')
  const { key } = useCharacterContext()!
  const bonusStats = useTargetSetting(key, 'bonusStats')
  const used = bonusStats.filter(({ disabled }) => !disabled)
  return (
    <SetupRow
      id="bonusStats"
      editor="inline"
      value={
        used.length
          ? used.map(({ tag, value }, i) => (
              <Fragment key={i}>
                {!!i && ', '}
                <TagDisplay tag={tag} /> +{value}
                {getUnitStr(tag.q)}
              </Fragment>
            ))
          : t('setupRows.none')
      }
      detail={
        used.length < bonusStats.length &&
        t('setupRows.off', { count: bonusStats.length - used.length })
      }
    >
      {bonusStatsEditor}
    </SetupRow>
  )
}

/** What the Agent wears now, and the stats that it gives. */
function GearRow({ onEditAgent }: { onEditAgent: () => void }) {
  const { t } = useTranslation([
    'page_optimize',
    'wengineNames_gen',
    'discNames_gen',
  ])
  const { equippedDiscs, equippedWengine } = useCharacterContext()!
  const discs = useDiscs(equippedDiscs)
  const sets = Object.entries(useDiscSets(discs))
    .map(([set, count]) => ({ set, pieces: count < 4 ? 2 : 4, count }))
    .filter(({ count }) => count >= 2)
    .sort((a, b) => b.count - a.count)
  const wengine = useWengine(equippedWengine)
  const worn = Object.values(discs).filter(Boolean).length
  return (
    <SetupRow
      id="eq"
      value={
        wengine
          ? t(`wengineNames_gen:${wengine.key}`)
          : t('setupRows.noWengine')
      }
      detail={[
        ...sets.map(
          ({ set, pieces }) => `${pieces}p ${t(`discNames_gen:${set}`)}`
        ),
        worn < 6 && t('setupRows.discs', { worn }),
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <div {...statHighlightScope} className="space-y-6">
        <div className="@container">
          <EquippedGrid onClick={onEditAgent} />
        </div>
        <CharStatsDisplay />
      </div>
    </SetupRow>
  )
}

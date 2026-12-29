import { ImgIcon } from '@zenless-companion/common/ui'
import { getUnitStr, groupedValue } from '@zenless-companion/common/util'
import { commonDefIcon } from '@zenless-companion/zzz/assets/common'
import { isSkillKey } from '@zenless-companion/zzz/consts'
import type { FormulaRef } from '@zenless-companion/zzz/db'
import {
  isDamageRef,
  recommendedTarget,
  sameFormula,
} from '@zenless-companion/zzz/formula'
import {
  AriaAbloomStatus,
  OrdinaryLuminizeStatus,
  refFromJoinedRow,
  useCharCatalogRows,
  useEquippedValue,
  useSetupOwner,
  useTargetOptionLabel,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import { cn } from 'cn'
import {
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  type SearchableItem,
  SearchableList,
  SearchableOption,
  useSearchQuery,
} from '../SearchableList'

/** Heads the list, above the categories of the catalog */
const RECOMMENDED = 'recommended'

// There can be hundreds of rows, so the list styles their parts.
const targetListStyle =
  '[&_[role=option]]:flex [&_[role=option]]:flex-wrap [&_[role=option]]:items-center [&_[role=option]]:gap-x-3 [&_[role=option]]:gap-y-1 [&_[id$=-label]]:flex [&_[id$=-label]]:min-w-0 [&_[id$=-label]]:flex-1 [&_[id$=-label]]:items-center [&_[id$=-label]]:gap-2 [&_[id$=-label]]:text-[0.9375rem] [&_[id$=-value]]:shrink-0 [&_[id$=-value]]:text-muted-foreground [&_[id$=-value]]:tabular-nums [&_[id$=-reason]]:basis-full [&_[id$=-reason]]:text-muted-foreground [&_small]:block [&_small]:text-muted-foreground [&_small]:text-[0.8125rem]'

export function TargetPicker({
  currentRef,
  damageOnly = false,
  readOnlySetup = false,
  showValues = true,
  listClassName,
  onSelect,
}: {
  currentRef?: FormulaRef
  /** Lists only what several hits can add up. */
  damageOnly?: boolean
  /** A saved comparison must never change Optimize conditionals. */
  readOnlySetup?: boolean
  /** An incomplete roster has no equipped comparison. */
  showValues?: boolean
  listClassName?: string
  onSelect: (ref: FormulaRef) => void
}) {
  const { t } = useTranslation(['page_optimize', 'sheet'])
  const key = useSetupOwner()!
  const calc = useZzzCalcContext()
  const allRows = useCharCatalogRows(key, calc)
  const catalog = useMemo(
    () => (damageOnly ? damageRows(allRows) : allRows),
    [damageOnly, allRows]
  )
  const labelFor = useTargetOptionLabel(key, calc)
  const equippedValue = useEquippedValue()
  const [category, setCategory] = useState('')
  const groups = useMemo(
    () =>
      [
        ...catalog.categorySections,
        { category: 'other', rows: catalog.otherRows },
        { category: 'stats', rows: catalog.statRows },
      ].filter((group) => group.rows.length),
    [catalog]
  )
  const group = groups.find((group) => group.category === category)
  const options = useMemo(() => {
    const recommended = recommendedTarget(key)
    // The chosen metric also supplies its displayed value. The recommended
    // option is listed twice, once at the top and once in its category.
    type Read = Parameters<typeof equippedValue>[0]
    const values = new Map<Read, number>()
    function readValue(read: Read) {
      const known = values.get(read)
      if (known !== undefined) return known
      const value = equippedValue(read) ?? 0
      values.set(read, value)
      return value
    }
    function toOption(
      row: (typeof catalog.rows)[number],
      dim: string | undefined,
      category: string,
      reason?: string
    ) {
      const ref = refFromJoinedRow(row, dim)
      const read = ref && row.reads.get(ref.dim)
      if (!read) return []
      const value = groupedValue(readValue(read), getUnitStr(read.tag.q ?? ''))
      return [
        {
          ref,
          category,
          label: labelFor(ref, read.tag.attribute),
          // Most values are DMG, so name the others
          value: !showValues
            ? ''
            : ref.dim === 'dazeBuildup' || ref.dim === 'anomBuildup'
              ? `${value} ${t(`metric.${ref.dim}`)}`
              : value,
          reason,
        },
      ]
    }
    const pinned =
      !group &&
      catalog.rows.find(
        ({ entry, reads }) =>
          sameFormula(entry, recommended) && reads.has(recommended.dim)
      )
    return [
      // Also stays in its own category
      ...(pinned
        ? toOption(
            pinned,
            recommended.dim,
            RECOMMENDED,
            t(`recommendedReason.${key}`)
          )
        : []),
      ...(group ? [group] : groups).flatMap(({ category, rows }) =>
        rows.flatMap((row) => {
          // Keep the metric of the current or recommended target. Otherwise
          // lead with a metric this hit has. Some moves only deal Daze.
          const known = [currentRef, recommended].find(
            (ref) => sameFormula(row.entry, ref) && row.reads.has(ref!.dim)
          )
          if (known) return toOption(row, known.dim, category)
          for (const [dim, read] of row.reads)
            if (readValue(read)) return toOption(row, dim, category)
          return toOption(row, undefined, category)
        })
      ),
    ]
  }, [
    catalog,
    key,
    group,
    groups,
    currentRef,
    labelFor,
    equippedValue,
    showValues,
    t,
  ])

  const categoryLabel = useCallback(
    (category: string) => {
      if (category === RECOMMENDED) return t('recommended')
      if (category === 'stats') return t('targetStats')
      if (category === 'other') return t('targetOther')
      if (isSkillKey(category)) return t(`sheet:skills.${category}`)
      if (category === 'core') return t('targetCore')
      if (category === 'potential') return t('targetPotential')
      return t('targetMindscape', { number: category.slice(1) })
    },
    [t]
  )

  const list = useRef<HTMLDivElement>(null)
  const searchState = useSearchQuery()
  const { search, terms } = searchState
  const [index, setIndex] = useState<{
    options: typeof options
    labels: string[]
  }>()
  // Authored titles can contain live, translated React elements. Read their
  // text only when a search first needs it, while all options are present.
  const labels = index?.options === options ? index.labels : undefined
  const needsIndex = !!search && !labels
  useEffect(() => {
    if (!needsIndex || !list.current) return
    setIndex({
      options,
      labels: Array.from(
        list.current.querySelectorAll('[role="option"]'),
        (node, i) =>
          `${categoryLabel(options[i].category)} ${node.firstElementChild?.textContent}`.toLocaleLowerCase()
      ),
    })
  }, [needsIndex, options, categoryLabel])
  const matches = useMemo(() => {
    if (!search || !labels) return options
    return options.filter(
      ({ category }, i) =>
        // Its own category already has a match
        category !== RECOMMENDED &&
        terms.every((term) => labels[i].includes(term))
    )
  }, [labels, options, search, terms])
  const selected = useMemo(
    () =>
      matches.findIndex(
        ({ ref, category }) =>
          sameFormula(currentRef, ref) &&
          // Enter must not replace a chosen metric with the recommended one
          (category !== RECOMMENDED || currentRef?.dim === ref.dim)
      ),
    [currentRef, matches]
  )
  // Matches keep the order of their groups
  const sections = useMemo(() => {
    const grouped: {
      id: string
      title: ReactNode
      items: SearchableItem<(typeof options)[number]>[]
    }[] = []
    matches.forEach((option, i) => {
      const item: SearchableItem<(typeof options)[number]> = {
        key: `${option.category}-${option.ref.sheet}:${option.ref.name}`,
        value: option,
        selected: selected === i,
      }
      const last = grouped[grouped.length - 1]
      if (last?.id === option.category) last.items.push(item)
      else
        grouped.push({
          id: option.category,
          title: isSkillKey(option.category) ? (
            <span className="flex items-center gap-2">
              <ImgIcon
                src={commonDefIcon(`${option.category}Flat`)}
                size={1.25}
              />
              {categoryLabel(option.category)}
            </span>
          ) : (
            categoryLabel(option.category)
          ),
          items: [item],
        })
    })
    return grouped
  }, [matches, selected, categoryLabel])

  return (
    <SearchableList
      search={searchState}
      sections={sections}
      listRef={list}
      pending={needsIndex}
      defaultActive="selected"
      resetCursorKey={group?.category ?? ''}
      searchLabel={t('searchTargets')}
      clearSearchLabel={t('clearTargetSearch')}
      listLabel={t('target')}
      beforeSearch={
        <select
          aria-label={t('targetCategory')}
          value={group?.category ?? ''}
          onChange={(event) => setCategory(event.target.value)}
          className="h-11 min-w-0 rounded-md border border-input bg-background px-3 text-[0.9375rem] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:max-w-44"
        >
          <option value="">{t('allTargetCategories')}</option>
          {groups.map(({ category }) => (
            <option key={category} value={category}>
              {categoryLabel(category)}
            </option>
          ))}
        </select>
      }
      status={
        <>
          {!matches.length && (
            <p role="status" className="text-muted-foreground">
              {t('noMatchingTargets')}
            </p>
          )}
          {!readOnlySetup && (key === 'Remielle' || key === 'Aria') && (
            <div className="shrink-0 text-sm">
              {key === 'Aria' ? (
                <AriaAbloomStatus />
              ) : (
                <OrdinaryLuminizeStatus />
              )}
            </div>
          )}
        </>
      }
      listClassName={cn(targetListStyle, listClassName)}
      onChoose={(option) => onSelect(option.ref)}
      renderItem={({ item: option, id, active, selected }) => (
        <TargetOption
          id={id}
          option={option}
          selected={selected}
          active={active}
          choose={onSelect}
        />
      )}
    />
  )
}

type CatalogRows = ReturnType<typeof useCharCatalogRows>

/** Without the metrics that aren't DMG, and without rows that have no other. */
function damageRows(catalog: CatalogRows): CatalogRows {
  const only = (rows: CatalogRows['rows']) =>
    rows.flatMap((row) => {
      const { sheet } = row.entry
      const reads = new Map(
        [...row.reads].filter(([dim]) => isDamageRef({ sheet, dim }))
      )
      return reads.size ? [{ ...row, reads }] : []
    })
  return {
    ...catalog,
    rows: only(catalog.rows),
    statRows: only(catalog.statRows),
    otherRows: only(catalog.otherRows),
    categorySections: catalog.categorySections.map(({ category, rows }) => ({
      category,
      rows: only(rows),
    })),
  }
}

const TargetOption = memo(function TargetOption({
  id,
  option,
  selected,
  active,
  choose,
}: {
  id: string
  option: {
    ref: FormulaRef
    label: ReactNode
    value: string
    reason?: string
  }
  selected: boolean
  active: boolean
  choose: (ref: FormulaRef) => void
}) {
  return (
    <SearchableOption
      id={id}
      selected={selected}
      active={active}
      aria-labelledby={`${id}-label`}
      aria-describedby={`${id}-value${option.reason ? ` ${id}-reason` : ''}`}
      onChoose={() => choose(option.ref)}
    >
      <div id={`${id}-label`}>{option.label}</div>
      <div id={`${id}-value`}>{option.value}</div>
      {option.reason && <div id={`${id}-reason`}>{option.reason}</div>}
    </SearchableOption>
  )
})

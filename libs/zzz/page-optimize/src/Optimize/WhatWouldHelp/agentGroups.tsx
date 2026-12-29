import type { Conditional } from '@zenless-companion/game-opt/sheet-ui'
import {
  type AgentSetup,
  agentCalculator,
  agentTag,
  loadCalculatorSheets,
  type SquadMember,
} from '@zenless-companion/zzz/formula-ui'
import {
  agentChanges,
  setupAfterChange,
  type TrialChange,
  unsetMindscapeEffects,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { WengineName } from '@zenless-companion/zzz/ui/wengine'
import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { type ChangeGroup, changeText } from './ChangeGroups'

/**
 * One more level of each skill, each further Mindscape and one more W-Engine
 * phase. A group without anything left to raise is left out.
 * @param agent The member of the setup's squad who changes
 */
export function agentGroups(
  setup: AgentSetup,
  agent: SquadMember
): ChangeGroup[] {
  const { squad } = setup
  const { skills, mindscapes, phase } = agentChanges(agent)
  // Each Mindscape includes those before it, so keep the first one per effect.
  const effects: UnsetEffect = new Map()
  for (const mindscape of mindscapes)
    for (const label of unsetMindscapeEffects(
      agent.character,
      mindscape.mindscape,
      squad.settings.conditionals
    ))
      if (!effects.has(label)) effects.set(label, mindscape)
  const groups: ChangeGroup[] = [
    {
      id: 'skills',
      title: changeText('agent.skills'),
      rows: skills.map(({ skill, level, change }) => ({
        id: skill,
        label: changeText(`page_characters:${skill}`, { level }),
        change,
      })),
    },
    {
      id: 'mindscapes',
      title: changeText('agent.mindscapes'),
      notes: !!effects.size && <UnsetEffects effects={effects} setup={setup} />,
      rows: mindscapes.map(({ mindscape, change }) => ({
        id: `${mindscape}`,
        label: changeText('agent.mindscape', { number: mindscape }),
        change,
      })),
    },
    {
      id: 'phase',
      title: changeText('agent.phase'),
      notes: agent.wengine && <WengineName wKey={agent.wengine.key} />,
      rows: phase
        ? [
            {
              id: `${phase.phase}`,
              label: changeText('ui:phase', { value: phase.phase }),
              change: phase.change,
            },
          ]
        : [],
    },
  ]
  return groups.filter(({ rows }) => rows.length)
}

type ChangedSetup = { setup: AgentSetup; change: TrialChange }

/** The first Mindscape that has each effect */
type UnsetEffect = Map<
  Conditional['label'],
  { mindscape: number; change: TrialChange }
>

function UnsetEffects({
  effects,
  setup,
}: {
  effects: UnsetEffect
  setup: AgentSetup
}) {
  const { t } = useTranslation('whatWouldHelp')
  const titleId = useId()
  return (
    <>
      <div id={titleId}>{t('agent.unsetEffects')}</div>
      <ul aria-labelledby={titleId} className="list-disc pl-5">
        {[...effects].map(([label, { mindscape, change }], i) => (
          <li key={i}>
            {t('agent.mindscape', { number: mindscape })}:{' '}
            {typeof label === 'function' ? (
              <DynamicLabel label={label} setup={setup} change={change} />
            ) : (
              label
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

/** A label that can depend on the Mindscape: that of the trial, not the current one */
function DynamicLabel({
  label,
  setup,
  change,
}: ChangedSetup & { label: Extract<Conditional['label'], CallableFunction> }) {
  const trial = useMemo(() => setupAfterChange(setup, change), [setup, change])
  const pending = loadCalculatorSheets(trial)
  if (pending) throw pending
  const calc = useMemo(
    () => agentCalculator(trial).withTag(agentTag(change.member)),
    [trial, change]
  )
  return label(calc, 0)
}

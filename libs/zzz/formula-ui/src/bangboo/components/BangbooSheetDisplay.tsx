import { useStableValue } from '@zenless-companion/common/react-util'
import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import {
  type Conditional,
  ConditionalValuesContext,
  DocumentDisplay,
  SetConditionalContext,
  type SetConditionalFunc,
  type UISheetElement,
} from '@zenless-companion/game-opt/sheet-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { TeamBangboo } from '@zenless-companion/zzz/db'
import { bangbooReach } from '@zenless-companion/zzz/formula/bangboo-reach'
import {
  CharacterName,
  useCharacterNames,
} from '@zenless-companion/zzz/ui/character'
import { type ReactNode, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { agentTag } from '../../agentCalculator'
import { bangbooUiSheets, readTeamSheets } from '../../teamSheets'

type SetBangbooConditional = (
  src: CharacterKey,
  condKey: string,
  condValue: number
) => void

/** What a squad's Bangboo does, with its settings for each of the `members`. */
export function BangbooSheetDisplay({
  bangboo,
  members,
  setConditional,
}: {
  bangboo: TeamBangboo
  members: readonly CharacterKey[]
  setConditional: SetBangbooConditional
}) {
  readTeamSheets([], [], [bangboo.key])
  return Object.entries(bangbooUiSheets[bangboo.key] ?? {}).map(
    ([skillKey, section]) => (
      <BangbooSkill
        key={skillKey}
        section={section}
        bangboo={bangboo}
        members={members}
        setConditional={setConditional}
      />
    )
  )
}

function BangbooSkill({
  section: { title, documents },
  ...settings
}: Parameters<typeof BangbooSheetDisplay>[0] & { section: UISheetElement }) {
  // What has no setting is the same for everyone it reaches, so show it once.
  const { agents } = bangbooReach(settings.bangboo, settings.members)
  const [reached] = agents
  const reachedTag = useMemo(() => reached && agentTag(reached), [reached])
  const { t } = useTranslation('page_optimize')
  const { names } = useCharacterNames()
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold text-heading">{title}</h4>
      {documents.map((document, i) =>
        document.type === 'fields' ? (
          reachedTag && (
            <TagContext.Provider key={i} value={reachedTag}>
              {agents.length < settings.members.length && (
                <p className="text-muted-foreground text-sm">
                  {t('bangboo.onlyFor', {
                    names: agents.map((key) => names[key]),
                  })}
                </p>
              )}
              <DocumentDisplay document={document} />
            </TagContext.Provider>
          )
        ) : document.type === 'conditional' ? (
          <div key={i}>
            <p aria-hidden className="text-sm">
              {document.conditional.label as ReactNode}
            </p>
            {settings.members.map((member) => (
              <MemberConditional
                key={member}
                conditional={document.conditional}
                member={member}
                {...settings}
              />
            ))}
          </div>
        ) : (
          <DocumentDisplay
            key={i}
            document={document}
            typoVariant="body2"
            collapse
          />
        )
      )}
    </div>
  )
}

/**
 * Every squad member has the settings of the Bangboo's sheet for themselves. The
 * text above them says what they are for.
 */
function MemberConditional({
  conditional,
  member,
  bangboo: { key, conditionals },
  setConditional,
}: {
  conditional: Conditional
  member: CharacterKey
  bangboo: TeamBangboo
  setConditional: SetBangbooConditional
}) {
  const document = useMemo(
    () => ({
      type: 'conditional' as const,
      conditional: {
        ...conditional,
        label: (
          <>
            <CharacterName characterKey={member} />
            <span className="sr-only">
              {' · '}
              {conditional.label as ReactNode}
            </span>
          </>
        ),
      },
    }),
    [conditional, member]
  )
  const tag = useMemo(() => agentTag(member), [member])
  const values = useStableValue(
    useMemo(
      () =>
        conditionals
          .filter(({ src }) => src === member)
          .map((row) => ({ ...row, sheet: key, dst: null })),
      [conditionals, member, key]
    )
  )
  const set = useCallback<SetConditionalFunc>(
    (_sheet, condKey, _src, _dst, value) =>
      setConditional(member, condKey, value),
    [setConditional, member]
  )
  return (
    <TagContext.Provider value={tag}>
      <ConditionalValuesContext.Provider value={values}>
        <SetConditionalContext.Provider value={set}>
          <DocumentDisplay document={document} />
        </SetConditionalContext.Provider>
      </ConditionalValuesContext.Provider>
    </TagContext.Provider>
  )
}

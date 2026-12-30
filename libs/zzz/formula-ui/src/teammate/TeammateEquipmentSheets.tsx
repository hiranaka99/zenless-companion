import {
  type Document,
  TagFieldSourceContext,
} from '@zenless-companion/game-opt/sheet-ui'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import type { ICachedWengine } from '@zenless-companion/zzz/db'
import { GameText, Translate } from '@zenless-companion/zzz/i18n/translate'
import { DiscSetName } from '@zenless-companion/zzz/ui/disc'
import { WengineName } from '@zenless-companion/zzz/ui/wengine'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DocumentStack,
  GearSheetCard,
  GearSheetSection,
} from '../components/GearSheetSection'
import { trans } from '../sheetTranslate'
import type { DiscDisplay } from './discTeamBuffDisplays'
import { gearPassages, passivePassages, set4Passages } from './gearBuffPassages'
import { BuffParagraph, BuffSource } from './TeammateBuffSources'

function GearDescription({
  ns,
  key18,
  highlight,
}: {
  ns: string
  key18: string
  highlight?: readonly number[]
}) {
  const { t } = useTranslation(ns)
  const text = t(key18, { returnObjects: true })
  if (!highlight?.length) return <Translate ns={ns} key18={key18} />
  const passages = gearPassages(text as string | Record<string, string>)
  // Keep consecutive sentences of one effect together in a single highlight.
  const blocks: ReactNode[] = []
  for (let start = 0; start < passages.length; ) {
    const marked = highlight.includes(start)
    let end = start + 1
    while (end < passages.length && highlight.includes(end) === marked) end++
    const excerpt = <GameText text={passages.slice(start, end).join(' ')} />
    blocks.push(
      <Fragment key={start}>
        {start > 0 && ' '}
        {marked ? <BuffParagraph>{excerpt}</BuffParagraph> : excerpt}
      </Fragment>
    )
    start = end
  }
  return blocks
}

export function TeammateWengineSheetDisplay({
  wengine,
  documents,
}: {
  wengine: ICachedWengine
  documents: Document[]
}) {
  const { t } = useTranslation('ui')
  const [chg] = trans('wengine', wengine.key)
  const name = <WengineName wKey={wengine.key} />
  const phase = (
    <>
      {chg('phase')} · {t('phase', { value: wengine.phase })}
    </>
  )
  const { all, byBuff } = passivePassages(wengine.key)
  const source = (highlight?: readonly number[], trigger?: ReactNode) => (
    <BuffSource
      owner={name}
      title={phase}
      trigger={trigger}
      text={
        <GearDescription
          ns={`wengine_${wengine.key}_gen`}
          key18={`phaseDescs.${wengine.phase - 1}`}
          highlight={highlight}
        />
      }
    />
  )
  return (
    <GearSheetCard iconSrc={wengineThumbnail(wengine.key)} title={name}>
      <div className="mt-2">
        {source(all)}
        <TagFieldSourceContext.Provider
          value={({ name }, title) => {
            const passage = name && byBuff?.[name]
            return passage ? { title: source(passage, title) } : null
          }}
        >
          <DocumentStack documents={documents} />
        </TagFieldSourceContext.Provider>
      </div>
    </GearSheetCard>
  )
}

export function TeammateDiscSheetDisplay({ setKey, pieces }: DiscDisplay) {
  const name = <DiscSetName setKey={setKey} />
  return (
    <GearSheetCard iconSrc={discDefIcon(setKey)} title={name}>
      {pieces.map(({ piece, title, documents }) => (
        <GearSheetSection
          key={piece}
          title={
            <BuffSource
              owner={name}
              title={title}
              text={
                <GearDescription
                  ns={`disc_${setKey}_gen`}
                  key18={`desc${piece}`}
                  highlight={piece === '4' ? set4Passages[setKey] : undefined}
                />
              }
            />
          }
          documents={documents}
          collapse={piece !== '2'}
        />
      ))}
    </GearSheetCard>
  )
}

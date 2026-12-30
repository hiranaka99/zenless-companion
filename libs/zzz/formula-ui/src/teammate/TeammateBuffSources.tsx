import { TranslationParagraphContext } from '@zenless-companion/common/ui'
import { CalcContext, TagContext } from '@zenless-companion/game-opt/formula-ui'
import {
  DocumentDisplay,
  isTagField,
  SheetStructureContext,
  TagFieldSourceContext,
  type TextDocument,
} from '@zenless-companion/game-opt/sheet-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { type Tag, teamBuffListingKey } from '@zenless-companion/zzz/formula'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@zenless-companion/zzz/kit/dialog'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { CharacterName } from '@zenless-companion/zzz/ui/character'
import { BookOpenIcon } from 'lucide-react'
import { type ReactNode, Suspense, use, useMemo, useRef } from 'react'
import { st, trans } from '../sheetTranslate'
import { charSheets } from '../teamSheets'
import { buffParagraphs } from './buffParagraphs'
import {
  fieldsFromDocument,
  isKitSheetSectionUnlocked,
} from './teamBuffDocuments'

export function BuffParagraph({ children }: { children?: ReactNode }) {
  return (
    <mark className="my-2 block rounded-r-md border-primary border-l-[3px] bg-primary/10 px-3 py-2 text-foreground first:mt-0 last:mb-0">
      {children}
    </mark>
  )
}

export function BuffSource({
  owner,
  title,
  trigger = title,
  text,
  paragraphs,
}: {
  owner: ReactNode
  title: ReactNode
  trigger?: ReactNode
  text: TextDocument['text']
  paragraphs?: readonly number[]
}) {
  const description = useRef<HTMLDivElement>(null)
  const label = <span className="text-[0.8125rem] leading-snug">{trigger}</span>
  // Use the source Agent's skill levels. A locked Potential can have no text.
  if (typeof text === 'function') {
    const calc = use(SheetStructureContext) ?? use(CalcContext)
    const tag = use(TagContext)
    text = calc && text(calc.withTag({ ...tag, dst: tag.src }))
  }
  if (!text) return <span className="text-muted-foreground">{label}</span>
  return (
    <Dialog>
      <DialogTrigger className="flex min-h-6 max-w-full items-center gap-1.5 rounded-sm text-left font-normal text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-9">
        <BookOpenIcon className="size-3.5 shrink-0" />
        {label}
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[85dvh] grid-rows-[auto_minmax(0,1fr)]"
        onOpenAutoFocus={(event) => {
          // Focusing the first in-game term opens its tooltip over the text.
          event.preventDefault()
          const body = description.current
          if (!body) return
          body.focus({ preventScroll: true })
          const passage = body.querySelector('mark')
          if (
            passage &&
            passage.offsetTop + passage.offsetHeight > body.clientHeight
          ) {
            body.scrollTop =
              passage.offsetTop -
              Math.max(0, (body.clientHeight - passage.offsetHeight) / 2)
          }
        }}
      >
        <DialogTitle className="pr-6 leading-snug">
          <span className="block text-muted-foreground text-sm font-normal">
            {owner}
          </span>
          {title}
        </DialogTitle>
        <div
          ref={description}
          tabIndex={-1}
          className="relative overflow-y-auto overscroll-contain outline-none"
        >
          <Suspense fallback={<Skeleton className="h-20" />}>
            <TranslationParagraphContext.Provider
              value={(ns, key) =>
                ns.startsWith('char_') && paragraphs?.includes(Number(key))
                  ? BuffParagraph
                  : undefined
              }
            >
              <DocumentDisplay document={{ type: 'text', text }} />
            </TranslationParagraphContext.Provider>
          </Suspense>
        </div>
      </DialogContent>
    </Dialog>
  )
}

type KitSource = { id: string; title: ReactNode; text: TextDocument['text'] }

// Read headers before the squad drops descriptions and combines duplicate
// switches. One switch can have several buffs, and one buff can be on both
// the base ability and a Mindscape that improves it.
function kitSources(agent: CharacterKey, mindscape: number) {
  const byBuff = new Map<string, Set<KitSource>>()
  const [chg] = trans('char', agent)
  for (const [section, { documents }] of Object.entries(
    charSheets[agent] ?? {}
  )) {
    if (!isKitSheetSectionUnlocked(section, mindscape)) continue
    const level = section.match(/^m(\d)$/)?.[1]
    let source: KitSource | undefined
    for (const [index, document] of documents.entries()) {
      if (document.type === 'text' && document.header) {
        const name = document.header.text
        source = {
          id: `${agent}:${section}:${index}`,
          title: level ? (
            <>
              {st('sections.mindscape', { level })} · {name}
            </>
          ) : (
            name
          ),
          text: level ? chg(`mindscapes.${level}.desc`) : document.text,
        }
      }
      if (!source) continue
      for (const field of fieldsFromDocument(document)) {
        if (!isTagField(field)) continue
        const key = teamBuffListingKey(field.fieldRef)
        if (!key) continue
        if (!byBuff.has(key)) byBuff.set(key, new Set())
        byBuff.get(key)!.add(source)
      }
    }
  }
  return (tag: Tag) => {
    const key = teamBuffListingKey(tag)
    const sources = key && byBuff.get(key)
    if (!sources || !tag.name) return null
    const paragraphs = buffParagraphs(agent, tag.name)
    return {
      below: [...sources].map(({ id, title, text }) => (
        <BuffSource
          key={id}
          owner={<CharacterName characterKey={agent} />}
          title={title}
          text={text}
          paragraphs={paragraphs}
        />
      )),
    }
  }
}

export function TeammateBuffSources({
  agent,
  mindscape,
  children,
}: {
  agent: CharacterKey
  mindscape: number
  children: ReactNode
}) {
  const sources = useMemo(
    () => kitSources(agent, mindscape),
    [agent, mindscape]
  )
  return (
    <TagFieldSourceContext.Provider value={sources}>
      {children}
    </TagFieldSourceContext.Provider>
  )
}

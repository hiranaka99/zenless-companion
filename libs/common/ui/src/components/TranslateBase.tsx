import {
  type ComponentType,
  createContext,
  Fragment,
  type ReactElement,
  type ReactNode,
  Suspense,
  use,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'

type ParagraphComponent = ComponentType<{ children?: ReactNode }>

/** Let a reader emphasize an individual paragraph while Trans renders its rich text. */
export const TranslationParagraphContext = createContext<
  ((namespace: string, key: string) => ParagraphComponent | undefined) | null
>(null)

export function TranslateBase({
  ns,
  key18,
  values,
  components,
}: {
  ns: string
  key18: string
  values?: Record<string, string | number>
  components?: Record<string, ReactElement>
}) {
  const { t, i18n } = useTranslation(ns)
  const textKey = `${ns}:${key18}`
  const text = t(textKey, {
    returnObjects: true,
    defaultValue: '',
    ...values,
  })
  const props = { t, components, values }
  // Trans shows the key of an empty text. Only a missing text should do that.
  if (!text && i18n.exists(textKey)) return null
  if (typeof text === 'string')
    return (
      <span>
        <Trans i18nKey={textKey} {...props} />
      </span>
    )

  const paragraphFor = use(TranslationParagraphContext)
  function renderBlock(block: object, path: string): ReactNode {
    const list = Array.isArray(block)
    const paragraphs = Object.entries(block).map(([key, value]) => {
      const i18nKey = `${path}.${key}`
      if (value && typeof value === 'object')
        return <Fragment key={key}>{renderBlock(value, i18nKey)}</Fragment>
      if (typeof value !== 'string' || !value || value === '<br/>') return null
      const paragraph = (
        <Trans
          key={key}
          i18nKey={i18nKey}
          parent={paragraphFor?.(ns, key) ?? Paragraph}
          {...props}
        />
      )
      return list ? <li key={key}>{paragraph}</li> : paragraph
    })
    return list ? <ul className="list-disc pl-6">{paragraphs}</ul> : paragraphs
  }

  return <Suspense>{renderBlock(text, textKey)}</Suspense>
}

function Paragraph({ children }: { children?: ReactNode }) {
  return <p className="mb-1.5 last:mb-0">{children}</p>
}

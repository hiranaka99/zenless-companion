import { memo } from 'react'
import { Trans, useTranslation } from 'react-i18next'

declare const __VERSION__: string

const linkStyle =
  'underline decoration-border underline-offset-4 hover:text-foreground'

/** Its texts are part of the startup code, so it never waits for them. */
export default memo(function Footer() {
  const { t } = useTranslation('ui')
  return (
    <footer className="flex flex-wrap gap-x-6 gap-y-1 border-t bg-strip px-4 py-4 text-[0.8125rem] text-muted-foreground md:px-8">
      <span>{t('rightsDisclaimer')}</span>
      <span>
        <Trans t={t} i18nKey="credit">
          Built on
          <a
            href="https://github.com/frzyc/genshin-optimizer"
            target="_blank"
            rel="noreferrer"
            className={linkStyle}
          >
            Genshin Optimizer
          </a>
          by frzyc and contributors
        </Trans>
      </span>
      <a
        href={
          process.env.NX_URL_GITHUB_GO_CURRENT_VERSION ||
          `${process.env.NX_URL_GITHUB_GO}/releases`
        }
        target="_blank"
        rel="noreferrer"
        className={`${linkStyle} sm:ml-auto`}
      >
        {t('appVersion', { version: __VERSION__ })}
      </a>
    </footer>
  )
})

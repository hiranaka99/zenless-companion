import type { BuildGear } from '@zenless-companion/zzz/db'
import { type ReactNode, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import type { PinnedBuild } from './BuildSummary'
import { GeneratedBuildDetails } from './GeneratedBuildDetails'

/** What opens in place below a build of either list. */
export function BuildDetails({
  id,
  build,
  title,
  name,
  pinned,
  children,
}: {
  id: string
  build: BuildGear
  title: string
  /** The title as it reads within a sentence, such as "build 1". */
  name: string
  pinned?: PinnedBuild
  children?: ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <section
      id={id}
      aria-label={t('buildDetails', { title })}
      className="flex flex-col gap-4 pt-2 pb-5"
    >
      {children}
      <Suspense fallback={<p role="status">{t('loadingBuild', { name })}</p>}>
        <GeneratedBuildDetails
          build={build}
          title={title}
          name={name}
          pinned={pinned?.build === build ? undefined : pinned}
        />
      </Suspense>
    </section>
  )
}

import { type BuildGear, isSameGear, wornGear } from '@zenless-companion/zzz/db'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { EquipGrid } from '@zenless-companion/zzz/ui/character'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BuildCalculation } from './BuildRow'
import type { PinnedBuild } from './BuildSummary'
import { GeneratedBuildDetails } from './GeneratedBuildDetails'

/** What opens in place below a build of either list. */
export function BuildDetails({
  id,
  build,
  title,
  name,
  pinned,
  showGear = false,
  children,
}: {
  /** For the button that opens it, if there is one. */
  id?: string
  build: BuildGear
  title: string
  /** The title as it reads within a sentence, such as "build 1". */
  name: string
  pinned?: PinnedBuild
  /** Show the pieces in full, if nothing above the details does. */
  showGear?: boolean
  children?: ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  const worn = wornGear(useCharacterContext()!)
  const other = pinned?.build === build ? undefined : pinned
  return (
    <section
      id={id}
      aria-label={t('buildDetails', { title })}
      className="flex flex-col gap-4 pt-2 pb-5"
    >
      <BuildCalculation
        fallback={
          <div role="status" className="space-y-3">
            <span className="sr-only">{t('loadingBuild', { name })}</span>
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-24 w-full" />
          </div>
        }
      >
        {children}
        <GeneratedBuildDetails
          title={title}
          name={name}
          pinned={other}
          equipped={!other && isSameGear(build, worn)}
        />
        {showGear && (
          <EquipGrid discIds={build.discIds} wengineId={build.wengineId} />
        )}
      </BuildCalculation>
    </section>
  )
}

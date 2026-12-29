import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { koFiUrl } from '@zenless-companion/zzz/util'
import {
  lazy,
  type ReactNode,
  startTransition,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { textLink } from './styles'
import failchon from './teamIcons/failchon.png'
import frzyc from './teamIcons/frzyc.png'
import lantua from './teamIcons/lantua.png'
import lunik from './teamIcons/lunik.png'
import van from './teamIcons/van.webp'

export const fetcherUrl = 'https://github.com/hiranaka99/ZZZ-Fetcher'

declare const __VERSION__: string
const loadMarkdown = () =>
  import('./ReleaseMarkdown.js').then(({ ReleaseMarkdown }) => ({
    default: ReleaseMarkdown,
  }))
const ReleaseMarkdown = lazy(loadMarkdown)

let notesRequest: Promise<string> | undefined

async function fetchNotes(): Promise<string> {
  // Release tags are `v` plus the app version, as RELEASING.md describes.
  const response = await fetch(
    `${process.env['NX_URL_GITHUB_API_GO_RELEASES']}v${__VERSION__}`
  )
  if (!response.ok) throw new Error(response.statusText)
  const release = await response.json()
  return release.body ?? ''
}

/** What is about the app and not the account, below the first screen. */
export function About() {
  return (
    <div className="grid gap-12 px-4 pt-12 pb-16 md:px-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-20">
      <PatchNotes />
      <div className="grid content-start gap-10">
        <QuickLinks />
        <Support />
        <Credits />
      </div>
    </div>
  )
}

function PatchNotes() {
  const { t } = useTranslation('page_home')
  const section = useRef<HTMLElement>(null)
  const [nearby, setNearby] = useState(
    typeof IntersectionObserver === 'undefined'
  )
  useEffect(() => {
    if (nearby) return
    // A little less than the gap below the first screen, so even a short
    // scroll starts the request without competing with the hero on load.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNearby(true)
      },
      { rootMargin: '32px' }
    )
    observer.observe(section.current!)
    return () => observer.disconnect()
  }, [nearby])

  const [text, setText] = useState<string | null>()
  useEffect(() => {
    if (!nearby) return
    let active = true
    notesRequest ??= Promise.all([fetchNotes(), loadMarkdown()]).then(
      ([body]) => body
    )
    notesRequest.then(
      (body) => {
        // Keep the mounted loading message until the markdown chunk is ready.
        if (active) startTransition(() => setText(body))
      },
      () => {
        notesRequest = undefined // Retry on a subsequent visit.
        if (active) setText(null)
      }
    )
    return () => {
      active = false
    }
  }, [nearby])
  return (
    <section ref={section}>
      <SectionHeading>
        {t('quickLinksCard.buttons.patchNotes.title')}
      </SectionHeading>
      <div className="mt-3 max-w-prose text-muted-foreground">
        {text === undefined && t('patchNotes.loading')}
        {text === null && t('patchNotes.unavailable')}
        {text && <ReleaseMarkdown text={text} />}
      </div>
    </section>
  )
}

function QuickLinks() {
  const { t } = useTranslation('page_home')
  return (
    <section>
      <SectionHeading>{t('quickLinksCard.title')}</SectionHeading>
      <p className="mt-3 flex flex-wrap gap-x-6">
        <ExternalLink href={process.env['NX_URL_GITHUB_GO']}>
          GitHub
        </ExternalLink>
        <ExternalLink href={fetcherUrl}>ZZZ-Fetcher</ExternalLink>
      </p>
    </section>
  )
}

function Support() {
  const { t } = useTranslation('page_home')
  return (
    <section>
      <SectionHeading>{t('support.title')}</SectionHeading>
      <p className="mt-3 text-muted-foreground">{t('support.text')}</p>
      <p className="flex lg:mt-3">
        <ExternalLink href={koFiUrl}>{t('support.link')}</ExternalLink>
      </p>
    </section>
  )
}

const team = [
  {
    name: 'frzyc',
    img: frzyc,
    job: 'leadDev',
    subtitle: 'Chief Corner Cutter',
    url: 'https://github.com/frzyc',
  },
  {
    name: 'Van',
    img: van,
    job: 'dev',
    subtitle: 'Pando Cultivator',
    url: 'https://github.com/nguyentvan7',
  },
  {
    name: 'Lantua',
    img: lantua,
    job: 'dev',
    subtitle: 'Pando Arboreal Architect',
    url: 'https://github.com/lantua',
  },
  {
    name: 'Failchon',
    img: failchon,
    job: 'dev',
    subtitle: 'TODO Deletist',
    url: 'https://github.com/failchon',
  },
  {
    name: 'Lunik',
    img: lunik,
    job: 'designer',
    subtitle: 'Figma Finger Painter',
    url: undefined,
  },
] as const

function Credits() {
  const { t } = useTranslation('page_home')
  return (
    <section>
      <SectionHeading>{t('teamCard.title')}</SectionHeading>
      <p className="mt-3 text-muted-foreground">
        <Trans
          t={t}
          i18nKey="teamCard.origin"
          components={{
            frzyc: <ExternalLink href="https://github.com/frzyc" />,
            contributors: (
              <ExternalLink href="https://github.com/frzyc/genshin-optimizer/graphs/contributors" />
            ),
          }}
        />
      </p>
      <ul className="my-4 border-b">
        {team.map(({ name, img, job, subtitle, url }) => (
          <li key={name} className="flex items-center gap-3 border-t py-2.5">
            <img
              src={img}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-10 rounded-full"
            />
            <div>
              {url ? (
                <ExternalLink href={url}>{name}</ExternalLink>
              ) : (
                <span className="font-semibold">{name}</span>
              )}
              <div className="text-muted-foreground text-sm">
                {t(`teamCard.jobTitle.${job}`)}, {subtitle}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">
        <Trans
          t={t}
          i18nKey="teamCard.data"
          components={{
            hakushin: <ExternalLink href="https://zzz.hakush.in/" />,
            enka: <ExternalLink href="https://enka.network/?zzz" />,
          }}
        />{' '}
        {t('teamCard.community')}
      </p>
    </section>
  )
}

export function ExternalLink({
  href,
  children,
}: {
  href: string | undefined
  children?: ReactNode
}) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={textLink}>
      {children}
    </a>
  )
}

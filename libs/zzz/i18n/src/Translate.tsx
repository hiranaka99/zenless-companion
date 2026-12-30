import { ColorText, ImgIcon, TranslateBase } from '@zenless-companion/common/ui'
import { commonDefIcon } from '@zenless-companion/zzz/assets/common'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { Tooltip } from 'radix-ui'
import {
  createContext,
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Trans } from 'react-i18next'

function LinkedTooltip({
  ns = '',
  baseKey18 = '',
  color,
  children,
}: {
  ns?: string
  baseKey18?: string
  color?: string
  children?: ReactNode
}) {
  const [open, setOpen] = useState<'touch' | 'default'>()
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  function dismiss() {
    window.clearTimeout(timer.current)
    setOpen(undefined)
  }
  return (
    <Tooltip.Provider delayDuration={100}>
      <Tooltip.Root
        open={!!open}
        onOpenChange={(next) => (next ? setOpen('default') : dismiss())}
      >
        <Tooltip.Trigger
          asChild
          onPointerDown={(event) => {
            if (event.pointerType !== 'touch') return
            window.clearTimeout(timer.current)
            timer.current = window.setTimeout(() => setOpen('touch'), 700)
          }}
          onPointerCancel={dismiss}
          onPointerUp={(event) => {
            if (event.pointerType !== 'touch') return
            window.clearTimeout(timer.current)
            if (open === 'touch')
              timer.current = window.setTimeout(dismiss, 1500)
          }}
          onClick={(event) => {
            // A synthetic click follows touch release. Keep the term readable.
            if (open === 'touch') event.preventDefault()
          }}
        >
          <ColorText
            tabIndex={0}
            className="select-none underline"
            color={color}
          >
            {children}
          </ColorText>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="bottom"
            sideOffset={8}
            collisionPadding={8}
            className="z-70 max-w-[min(500px,calc(100vw-16px))] rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground"
          >
            <Suspense fallback={<Skeleton className="h-5 w-40" />}>
              <div className="border-b text-2xl">
                <Translate ns={ns} key18={`${baseKey18}.name`} />
              </div>
              <Translate ns={ns} key18={`${baseKey18}.desc`} />
            </Suspense>
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}

/** The level of the skill that the game text inside describes */
export const SkillLevelContext = createContext<number | undefined>(undefined)

/** A number that grows with the skill. Without a level, show its whole range. */
function ByLevel({ values = '' }: { values?: string }) {
  const level = use(SkillLevelContext)
  const levels = values.split('|')
  return (level && levels[level - 1]) || `${levels[0]}–${levels.at(-1)}`
}

const textComponents = {
  fire: <ColorText className="text-fire" />,
  ice: <ColorText className="text-ice" />,
  electric: <ColorText className="text-electric" />,
  frost: <ColorText className="text-frost" />,
  wind: <ColorText className="text-wind" />,
  physical: <ColorText className="text-physical" />,
  ether: <ColorText className="text-ether" />,
  lumiflux: <ColorText className="text-lumiflux" />,
  ct: <ColorText />,
  tooltip: <LinkedTooltip />,
  ByLevel: <ByLevel />,
  IconNormal: <ImgIcon src={commonDefIcon('basicFlat')} size={1.5} />,
  IconEvade: <ImgIcon src={commonDefIcon('dodgeFlat')} size={1.5} />,
  IconSpecial: <ImgIcon src={commonDefIcon('specialFlat')} size={1.5} />,
  IconSpecialReady: (
    <ImgIcon src={commonDefIcon('specialReadyFlat')} size={1.5} />
  ),
  IconSpecialReadyRp: (
    <ImgIcon src={commonDefIcon('specialRpReadyFlat')} size={1.5} />
  ),
  IconSpecialReadyEp: (
    <ImgIcon src={commonDefIcon('specialEpReadyFlat')} size={1.5} />
  ),
  IconSpecialReadySunbringer: (
    <ImgIcon src={commonDefIcon('specialReadySunbringerFlat')} size={1.5} />
  ),
  IconUltSunbringer: (
    <ImgIcon src={commonDefIcon('ultimateReadySunbringerFlat')} size={1.5} />
  ),
  IconUltimateReady: (
    <ImgIcon src={commonDefIcon('chainReadyFlat')} size={1.5} />
  ),
  IconSwitch: <ImgIcon src={commonDefIcon('assistFlat')} size={1.5} />,
}

export function Translate(props: {
  ns: string
  key18: string
  values?: Record<string, string | number>
}) {
  return <TranslateBase {...props} components={textComponents} />
}

/** Render an excerpt of an already translated game description with its markup. */
export function GameText({ text }: { text: string }) {
  return <Trans defaults={text} components={textComponents} parent="span" />
}

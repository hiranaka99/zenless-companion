import { CodeBlock } from '@zenless-companion/common/ui'
import { prettify } from '@zenless-companion/common/util'
import type { Calculator, Read } from '@zenless-companion/game-opt/engine'
import { ChevronDownIcon } from 'lucide-react'
import { type ReactNode, use, useContext, useId, useState } from 'react'
import type { DebugReadTarget } from './context'
import { CalcContext, SetDebugTargetContext, TagContext } from './context'
import { Modal } from './Modal'

export function DebugListingsDisplay({
  formulasRead,
  buffsRead,
}: {
  formulasRead: Read
  buffsRead: Read
}) {
  const [expanded, setExpanded] = useState<string>()
  const calc = expanded ? use(CalcContext)?.withTag(use(TagContext)) : null
  return (
    <div className="divide-y border-y">
      {[
        { title: 'All target listings', listing: formulasRead },
        { title: 'All target buffs', listing: buffsRead },
      ].map(({ title, listing }) => (
        <Disclosure
          key={title}
          title={title}
          open={expanded === title}
          onToggle={(open) => setExpanded(open ? title : undefined)}
        >
          {() =>
            calc?.listFormulas(listing).map((read, index) => {
              const name = read.tag.name || read.tag.q
              return (
                <div key={`${name}${index}`}>
                  {name}: {calc.compute(read).val}
                  <DebugDetails calc={calc} read={read} />
                </div>
              )
            })
          }
        </Disclosure>
      ))}
    </div>
  )
}

function DebugDetails({ calc, read }: { calc: Calculator; read: Read }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <Disclosure
      title={`debug for ${read.tag.name || read.tag.q}`}
      open={expanded}
      onToggle={setExpanded}
    >
      {() => (
        <>
          conds:
          <CodeBlock text={prettify(calc.compute(read).meta.conds)} />
          read:
          <CodeBlock text={prettify(read)} />
          formula:
          <CodeBlock text={prettify(calc.toDebug().compute(read).meta)} />
        </>
      )}
    </Disclosure>
  )
}

/** Its children only render while it is open. */
function Disclosure({
  title,
  open,
  onToggle,
  children,
}: {
  title: string
  open: boolean
  onToggle: (open: boolean) => void
  children: () => ReactNode
}) {
  const id = useId()
  return (
    <div className="text-sm">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => onToggle(!open)}
        className="flex min-h-9 w-full items-center gap-2 rounded-md text-left outline-none hover:text-heading focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
      >
        <ChevronDownIcon
          className={open ? 'size-4 shrink-0' : 'size-4 shrink-0 -rotate-90'}
        />
        {title}
      </button>
      {open && (
        <div id={id} className="pb-3 pl-6">
          {children()}
        </div>
      )}
    </div>
  )
}

export function DebugReadProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<DebugReadTarget>()
  return (
    <>
      {target && (
        <DebugReadModal target={target} onClose={() => setTarget(undefined)} />
      )}
      <SetDebugTargetContext.Provider value={setTarget}>
        {children}
      </SetDebugTargetContext.Provider>
    </>
  )
}

function DebugReadModal({
  target: { read, tag },
  onClose,
}: {
  target: DebugReadTarget
  onClose: () => void
}) {
  const calculator = useContext(CalcContext)?.withTag(tag)
  const computed = calculator?.compute(read)
  const formula = calculator?.toDebug().compute(read).meta
  const parts: [title: string, code: string][] = [
    ['Read', prettify(read)],
    ['Calculator Tag', JSON.stringify(calculator?.cache.tag) ?? ''],
    ['Debug Tag', JSON.stringify(tag)],
    ['Conditionals', prettify(computed?.meta.conds)],
    ['Formula', formula ? prettify(formula) : ''],
  ]
  return (
    <Modal
      title={`Debug formula for ${read.tag['name'] || read.tag['q']}`}
      onClose={onClose}
      className="max-w-5xl"
    >
      <div className="divide-y overflow-y-auto border-t px-4">
        <p className="py-3">Computed value: {computed?.val}</p>
        {parts.map(([title, code]) => (
          <section key={title} className="py-3">
            <h3 className="font-semibold text-heading">{title}</h3>
            <CodeBlock text={code} />
          </section>
        ))}
      </div>
    </Modal>
  )
}

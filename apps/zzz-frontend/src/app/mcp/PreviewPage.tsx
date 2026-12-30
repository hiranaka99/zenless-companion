import '@zenless-companion/zzz/i18n/inventory'
import { groupedValue } from '@zenless-companion/common/util'
import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import { discCase } from '@zenless-companion/zzz/assets/disc-cases'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import { type Equipment, isDisc } from '@zenless-companion/zzz/db'
import {
  discMainValue,
  discStatName,
  discSubstats,
} from '@zenless-companion/zzz/ui/disc'
import { ArrowRight, Clock3, Eye, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import type { BuildPreview } from './preview'
import { SquadReport } from './SquadReport'

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 })
function Piece({ item }: { item: Equipment | null }) {
  const { t } = useTranslation([
    'discNames_gen',
    'charNames_gen',
    'wengineNames_gen',
  ])
  if (!item) return <span className="text-muted-foreground">Empty slot</span>
  const disc = isDisc(item)
  return (
    <div className="flex min-w-0 items-start gap-3">
      <img
        alt=""
        className="size-14 shrink-0"
        src={
          disc ? discCase(item.setKey, item.rarity) : wengineThumbnail(item.key)
        }
      />
      <div className="min-w-0">
        <p className="font-semibold text-heading">
          {disc
            ? t(`discNames_gen:${item.setKey}`)
            : t(`wengineNames_gen:${item.key}`)}
        </p>
        <p className="text-xs text-muted-foreground">
          #{item.id.split('_').at(-1)} · Lv. {item.level} ·{' '}
          {item.location ? t(`charNames_gen:${item.location}`) : 'Unequipped'}
        </p>
        {disc ? (
          <>
            <p className="mt-1 text-primary">
              {discStatName(item.mainStatKey)} {discMainValue(item)}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {discSubstats(item)
                .map((s) => `${discStatName(s.key)} ${s.value}`)
                .join(' · ')}
            </p>
          </>
        ) : (
          <span>Phase {item.phase}</span>
        )}
      </div>
    </div>
  )
}

function Report({ data }: { data: BuildPreview }) {
  const { t } = useTranslation('charNames_gen')
  const { report, created, expires, slot, stale } = data
  const impacts = report.plan
    ? report.impacts.filter(
        (row) => row.changes.length || row.before.value !== row.after.value
      )
    : report.impacts
  return (
    <>
      <header className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-2 font-semibold uppercase tracking-widest text-primary">
            <Eye size={16} /> Zenless Companion · Read only
          </span>
          <span className="flex items-center gap-2">
            <Clock3 size={14} /> {new Date(created).toLocaleTimeString()} –{' '}
            {new Date(expires).toLocaleTimeString()}
          </span>
        </div>
        <h1 className="mt-4 font-display text-5xl uppercase text-heading">
          {report.plan ? 'Squad comparison' : 'Equipment comparison'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Database {slot} · Game {report.gameVersion} ·{' '}
          {report.plan
            ? 'Each score measures a selected target under the listed assumptions. Full rotation DPS and team rankings are outside this comparison.'
            : 'Each change uses that Agent’s own target.'}{' '}
          Your equipment stays as it is.
        </p>
        {stale && (
          <div
            role="alert"
            className="mt-4 flex gap-2 rounded-md border border-primary bg-card p-3"
          >
            <TriangleAlert size={18} /> The inventory or setup changed. This
            earlier comparison may be out of date.
          </div>
        )}
      </header>
      {report.plan && <SquadReport plan={report.plan} sets={report.sets} />}
      {report.plan && impacts.length > 0 && (
        <div className="mb-4">
          <h2 className="text-xl font-semibold text-heading">
            Equipment changes
          </h2>
          <p className="text-muted-foreground">
            Individual scores below use each Agent’s saved setup. See the squads
            above for the proposed lineups.
          </p>
        </div>
      )}
      <div className="space-y-5">
        {impacts.map(
          ({
            agent,
            changes,
            beforeSets,
            afterSets,
            before,
            after,
            percent,
            critMode,
            squad,
            activeConditions,
            keepGear,
          }) => {
            const sets = (rows: typeof beforeSets) =>
              rows
                .filter((r) => r.bonus)
                .map((r) => `${r.bonus}× ${report.sets[r.key].name}`)
                .join(' · ') || 'No set bonuses'
            return (
              <section
                key={agent}
                className="rounded-lg border border-border bg-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <img
                      alt=""
                      className="size-14 rounded-full bg-secondary"
                      src={characterCircles[agent]}
                    />
                    <div>
                      <h2 className="text-xl font-semibold text-heading">
                        {t(agent)}
                      </h2>
                      <p className="break-all text-xs text-muted-foreground">
                        {before.supportObjective?.label ??
                          before.hits
                            .map(({ count, ref }) =>
                              [
                                count > 1 ? `${count}×` : '',
                                ref.name.replace(/([a-z])([A-Z])/g, '$1 $2'),
                                ref.dim.replace(/([a-z])([A-Z])/g, '$1 $2'),
                              ]
                                .filter(Boolean)
                                .join(' ')
                            )
                            .join(' + ')}{' '}
                        · {before.recommended ? 'Recommended' : 'Saved'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    <span>
                      {before.value == null
                        ? '—'
                        : groupedValue(before.value, before.unit)}
                    </span>
                    <ArrowRight size={16} />
                    <strong>
                      {after.value == null
                        ? '—'
                        : groupedValue(after.value, after.unit)}
                    </strong>
                    <span
                      className={
                        percent == null || !percent
                          ? 'text-muted-foreground'
                          : percent > 0
                            ? 'text-positive'
                            : 'text-destructive'
                      }
                    >
                      {percent == null
                        ? 'No comparison'
                        : `${percent > 0 ? '+' : ''}${number.format(percent)}%`}
                    </span>
                  </div>
                </div>
                <div className="mx-4 mb-4 space-y-1 text-xs text-muted-foreground">
                  <p>
                    {squad.length === 1
                      ? 'Solo'
                      : squad.map((k) => t(k)).join(' / ')}{' '}
                    · CRIT {critMode} ·{' '}
                    {before.hits.some(
                      (h) =>
                        h.stunned !== undefined &&
                        h.stunned !== before.enemyStunned
                    )
                      ? 'Mixed stun states'
                      : before.enemyStunned
                        ? 'Stunned'
                        : 'Unstunned'}
                    {keepGear ? ' · Protected' : ''}
                  </p>
                  {activeConditions.length > 0 && (
                    <p>
                      Active conditions ·{' '}
                      {activeConditions
                        .map((c) => `${c.condKey} (${c.condValue})`)
                        .join(', ')}
                    </p>
                  )}
                  <p>
                    {sets(beforeSets)} →{' '}
                    <span className="text-foreground">{sets(afterSets)}</span>
                  </p>
                  {(!before.availableHits.every(Boolean) ||
                    !after.availableHits.every(Boolean)) && (
                    <p className="text-primary">
                      Some target hits are unavailable. These scores may be
                      incomplete.
                    </p>
                  )}
                  {before.supportObjective && (
                    <p className="text-primary">
                      This measures support capacity. Check the recipient’s own
                      target for combat impact.
                    </p>
                  )}
                  {before.hits.some((h) => h.ref.dim === 'final') && (
                    <p className="text-primary">
                      This stat alone cannot show total damage or squad impact.
                    </p>
                  )}
                </div>
                {changes.length === 0 && (
                  <p className="border-t border-border p-4">
                    Equipment unchanged in this comparison.
                  </p>
                )}
                {changes.map((change) => (
                  <div
                    key={change.slot}
                    className="grid items-center gap-3 border-t border-border p-4 sm:grid-cols-[5rem_1fr_auto_1fr]"
                  >
                    <strong className="text-xs uppercase tracking-wide text-muted-foreground">
                      {change.slot === 'wengine'
                        ? 'W-Engine'
                        : `Slot ${change.slot}`}
                    </strong>
                    <Piece item={change.before} />
                    <ArrowRight
                      size={18}
                      className="ml-4 rotate-90 text-primary sm:ml-0 sm:rotate-0"
                      aria-label="Replace with"
                    />
                    <Piece item={change.after} />
                  </div>
                ))}
              </section>
            )
          }
        )}
      </div>
      <section className="mt-6">
        <h2 className="mb-2 text-lg font-semibold">Disc set effects</h2>
        {Object.entries(report.sets).map(([key, set]) => (
          <details key={key} className="border-b border-border py-3">
            <summary className="cursor-pointer font-medium">{set.name}</summary>
            <p className="mt-2">
              2-piece · {set.twoPiece ?? 'Description unavailable'}
            </p>
            <p className="my-1">
              4-piece · {set.fourPiece ?? 'Description unavailable'}
            </p>
            <a
              className="text-primary underline"
              href={set.source}
              target="_blank"
              rel="noreferrer"
            >
              Game text
            </a>
          </details>
        ))}
      </section>
    </>
  )
}

export default function PreviewPage() {
  const { token } = useParams()
  const [data, setData] = useState<BuildPreview | null>()
  useEffect(() => {
    setData(undefined)
    if (
      !token ||
      !/^[a-f0-9-]{36}$/.test(token) ||
      !['127.0.0.1', 'localhost'].includes(location.hostname)
    ) {
      setData(null)
      return
    }
    let closed = false
    let socket: WebSocket
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
      socket = new WebSocket('ws://127.0.0.1:47328/preview/v1')
      let received = false
      socket.onopen = () => socket.send(token!)
      socket.onmessage = (event) => {
        if (closed) return
        const next = JSON.parse(event.data) as BuildPreview
        received = true
        setData(next)
        timer = setTimeout(
          () => {
            if (Date.now() >= next.expires) setData(null)
            else refresh()
          },
          Math.max(0, Math.min(15000, next.expires - Date.now()))
        )
      }
      socket.onclose = () => {
        if (!closed && !received) setData(null)
      }
    }
    timer = setTimeout(refresh, 0)
    return () => {
      closed = true
      clearTimeout(timer)
      socket?.close()
    }
  }, [token])
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 font-sans text-sm leading-relaxed">
      {data ? (
        <Report data={data} />
      ) : data === null ? (
        <div
          role="alert"
          className="rounded-lg border border-border bg-card p-6"
        >
          <h1 className="text-xl font-semibold">Comparison unavailable</h1>
          <p>
            This private link expired or the paired session ended. Ask your AI
            app for a new comparison.
          </p>
        </div>
      ) : (
        <p role="status">Loading comparison…</p>
      )}
    </div>
  )
}

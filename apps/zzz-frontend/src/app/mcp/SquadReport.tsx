import { getUnitStr, groupedValue } from '@zenless-companion/common/util'
import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import { statKeyTextMap } from '@zenless-companion/zzz/consts'
import {
  MechanicChanges,
  SquadSynergy,
} from '@zenless-companion/zzz/ui/synergy'
import { ArrowRight, CheckCircle2, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Comparison } from './loadouts'

type Plan = NonNullable<Comparison['plan']>
type Squad = Plan['squads'][number]
type Row = Squad | Squad['alternatives'][number]
type Trial = Row['trials'][number]
type Score = Trial['before']

const percent = (value: number | null) =>
  value === null
    ? 'Unavailable'
    : value === 0
      ? 'Unchanged'
      : `${value > 0 ? '+' : ''}${value.toFixed(2)}%`
const value = (s: Score) =>
  s.value === null || !s.availableHits.every(Boolean)
    ? '—'
    : groupedValue(s.value, s.unit)
const label = (s: string) =>
  s.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
function Result({ trial }: { trial: Trial }) {
  const { before, after, state } = trial
  const alternate = 'versusPrimary' in trial
  const delta = alternate ? trial.versusPrimary : trial.percent
  return (
    <div className="min-w-0 rounded-md bg-background px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold uppercase tracking-wide text-muted-foreground">
          {state}
        </span>
        <span
          className={
            delta === null || delta === 0
              ? 'text-muted-foreground'
              : delta > 0
                ? 'text-positive'
                : 'text-destructive'
          }
        >
          {percent(delta)} {alternate ? 'vs primary' : ''}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-lg tabular-nums">
        <span className="text-muted-foreground">{value(before)}</span>
        <ArrowRight size={15} aria-label="Proposed" />
        <strong className="text-heading">{value(after)}</strong>
      </div>
      {after.switchEffects
        ?.filter((e) => e.requested)
        .map((e) => (
          <p key={e.condition} className="text-xs text-muted-foreground">
            {label(e.condition)} ·{' '}
            {!e.unlocked
              ? 'Locked'
              : e.eligible === false
                ? 'Lineup ineligible'
                : e.delta == null
                  ? 'Unknown impact'
                  : e.delta === 0
                    ? 'No change to this target'
                    : `Proposed target gain ${groupedValue(e.delta, after.unit)}`}
          </p>
        ))}
      {alternate && (
        <div className="text-xs text-muted-foreground">
          Gear change · {percent(trial.percent)}
        </div>
      )}
      {delta === null && (
        <p className="mt-1 text-xs text-primary">
          Check target availability, hit selection and baseline.
        </p>
      )}
    </div>
  )
}

function Lineup({
  row,
  plan,
  sets,
}: {
  row: Row
  plan: Plan
  sets: Comparison['sets']
}) {
  const { t } = useTranslation(['charNames_gen', 'wengineNames_gen'])
  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        {row.abilities.map(({ agent, eligible, source, name, requirement }) => {
          const m = plan.roster.find((item) => item.agent === agent)!
          const w = m.wengine
          return (
            <article
              key={agent}
              className="min-w-0 rounded-md border border-border p-3"
            >
              <div className="flex items-center gap-3">
                <img
                  className="size-12 shrink-0 rounded-full bg-secondary"
                  src={characterCircles[agent]}
                  alt=""
                />
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-heading">
                    {t(agent)}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Lv. {m.level} · M{m.mindscape} · Core{' '}
                    {m.core ? 'ABCDEF'[m.core - 1] : '—'}
                  </p>
                </div>
              </div>
              {w ? (
                <div className="mt-3 flex items-center gap-2 text-xs">
                  <img
                    src={wengineThumbnail(w.key)}
                    className="size-8"
                    alt=""
                  />
                  <div>
                    {t(`wengineNames_gen:${w.key}`)}
                    <p className="text-muted-foreground">
                      Lv. {w.level} · Phase {w.phase} · #
                      {w.id.split('_').at(-1)}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-primary">Missing W-Engine</p>
              )}
              <p className="mt-2 text-xs leading-relaxed">
                {m.sets.map((s) => (
                  <span className="mr-2 inline-block" key={s.key}>
                    {s.count}× {sets[s.key].name}
                  </span>
                ))}
              </p>
              {!!m.missing.length && (
                <p className="text-xs text-primary">
                  Empty slots · {m.missing.join(', ')}
                </p>
              )}
              <details className="mt-3 border-t border-border pt-2 text-xs">
                <summary
                  className={
                    eligible
                      ? 'cursor-pointer text-positive'
                      : 'cursor-pointer text-primary'
                  }
                >
                  Additional Ability ·{' '}
                  {eligible === null
                    ? 'Unverified'
                    : eligible
                      ? 'Eligible'
                      : 'Ineligible'}
                </summary>
                <p className="my-2">{requirement.replace(/:$/, '')}</p>
                <a
                  href={source}
                  className="underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  {name ?? 'Game text'}
                </a>
              </details>
            </article>
          )
        })}
      </div>
      <div className="mt-3">
        <SquadSynergy
          progression={Object.fromEntries(plan.roster.map((c) => [c.agent, c]))}
          members={row.members}
          mechanics={row.mechanics}
          changes={'mechanicChanges' in row ? row.mechanicChanges : undefined}
        />
      </div>
      <TargetDetails row={row} />
      {'teammateTargets' in row &&
        row.teammateTargets.map((other) => (
          <details
            key={other.target}
            className="mt-3 border-t border-border pt-3"
          >
            <summary className="cursor-pointer font-medium text-heading">
              {t(other.target)} · {other.trials[0].before.names.join(' + ')}
              <span className="ml-2 inline-block text-xs text-muted-foreground">
                {other.trials
                  .map((trial) => `${trial.state} ${percent(trial.percent)}`)
                  .join(' · ')}
              </span>
            </summary>
            <p className="mt-2 text-xs text-muted-foreground">
              This member’s own target and saved settings with the proposed
              teammates and explicit effect overrides. Read each result
              separately.
            </p>
            <TargetDetails row={other} />
          </details>
        ))}
    </>
  )
}

function TargetDetails({
  row,
}: {
  row: Row | Squad['teammateTargets'][number]
}) {
  const { t } = useTranslation('charNames_gen')
  const { assumptions: a } = row
  const score = row.trials[0].before
  const hit = (s: Score) =>
    s.supportObjective?.label ??
    s.hits
      .map(
        (h, i) =>
          `${h.count > 1 ? `${h.count}× ` : ''}${s.names[i]} · ${label(h.ref.dim)}`
      )
      .join(' + ')
  const changed = hit(score) !== hit(row.trials[0].after)
  return (
    <>
      <div className="my-3 text-xs">
        <p className="break-words font-medium">
          {t(row.target)} · {hit(score)}{' '}
          {score.recommended ? '(recommended)' : '(saved)'}
        </p>
        {score.gazeAssumptions && (
          <p className="text-muted-foreground">{score.gazeAssumptions}</p>
        )}
        {score.supportObjective && (
          <p className="text-muted-foreground">
            Support capacity assumes activation. Check the recipient’s own
            target for combat impact.
          </p>
        )}
        {'assumptionChanges' in row && row.assumptionChanges.length > 0 && (
          <p className="text-primary">
            Settings that differ from the primary target ·{' '}
            {row.assumptionChanges.map(label).join(', ')}
          </p>
        )}
        {a.combat.timeline && (
          <details className="my-2">
            <summary className="cursor-pointer">
              Combat at {a.combat.timeline.at}s ·{' '}
              {a.combat.timeline.active.length} active Veils
            </summary>
            {a.combat.timeline.active.map((v) => (
              <p key={v.zone}>
                {t(v.actor)} · {label(v.zone)} ·{' '}
                {Number(v.remaining.toFixed(2))}s left {v.paused && '(paused)'}
              </p>
            ))}
            {a.combat.timeline.entry && (
              <p>
                Verdict entry at {a.combat.timeline.entry.at}s ·{' '}
                {a.combat.timeline.entry.stunMultiplier}% before cap
              </p>
            )}
            {a.combat.timeline.sunna && (
              <>
                <p>
                  Cat’s Gaze ·{' '}
                  {a.combat.timeline.sunna.mark
                    ? `stage ${a.combat.timeline.sunna.mark.stage}`
                    : 'unmarked'}{' '}
                  · {a.combat.timeline.sunna.claws} Claw Sharpeners left ·{' '}
                  {a.combat.timeline.sunna.spent} spent
                </p>
                <p>
                  M1 DEF reduction ·{' '}
                  {a.combat.timeline.sunna.defReductionStacks} stacks
                  {a.combat.timeline.sunna.defReductionRemaining?.map(
                    (s) => ` · ${Number(s.toFixed(2))}s`
                  ) ?? ' · expiry order uncertain'}
                </p>
                {a.combat.timeline.sunna.detonations.map((d) => (
                  <p key={`${d.actor}-${d.at}`}>
                    {d.at}s · {t(d.actor)} triggered Cat’s Gaze
                    {d.reapplied && ' · mark reapplied'}
                    {d.damageAt === undefined && ' · damage unconfirmed'}
                  </p>
                ))}
              </>
            )}
            {a.combat.timeline.events.map((e, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: Replay order distinguishes identical simultaneous events.
              <p key={`${i}-${e.at}`}>
                {e.at}s · {t(e.actor)} · {label(e.type)}
              </p>
            ))}
            {a.combat.timeline.resources.map((r, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: Identical grants can occur at the same instant.
              <p key={`${i}-${r.effect}`}>
                {r.at}s · {label(r.effect)} +{r.amount}
              </p>
            ))}
          </details>
        )}
        {a.combat.warnings.map((warning) => (
          <p key={warning} className="text-primary">
            {warning}
          </p>
        ))}
        {changed && (
          <p className="text-primary">
            Proposed target · {hit(row.trials[0].after)}
          </p>
        )}
        <p className="mt-1 text-muted-foreground">
          Current → proposed gear · CRIT {a.critMode} · Enemy DEF {a.enemyDef} ·
          Stun multiplier {a.enemyStunMultiplier}%
          {a.bangboo ? ` · ${a.bangboo.key}` : ''}
        </p>
      </div>
      <p className="mb-2 text-xs text-muted-foreground">
        {a.combat.preset === 'active'
          ? 'Active combat window · Assumed effects may have limited uptime.'
          : a.combat.preset === 'off'
            ? 'Agent switches off before overrides'
            : 'Saved Agent settings before overrides'}
        {!!a.combat.skipped.length && ` Skipped ${a.combat.skipped.join(', ')}`}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {row.trials.map((trial) => (
          <Result key={trial.state} trial={trial} />
        ))}
      </div>
      <details className="mt-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer">
          Assumed effects ({a.conditions.length}) and overrides
        </summary>
        <ul className="mt-2 grid gap-1">
          {a.conditions.map((c) => (
            <li key={JSON.stringify([c.src, c.dst, c.sheet, c.condKey])}>
              {t(c.src)}
              {c.sheet !== c.src && ` · ${c.sheet}`}
              {c.dst && ` → ${t(c.dst)}`} · {label(c.condKey)} ({c.condValue})
              {a.overrides.some(
                (o) =>
                  o.agent === c.src &&
                  (o.equipment ?? o.agent) === c.sheet &&
                  o.name === c.condKey
              )
                ? ' · override'
                : a.combat.applied.some(
                      (o) =>
                        o.agent === c.src &&
                        (o.equipment ?? o.agent) === c.sheet &&
                        o.name === c.condKey
                    )
                  ? ' · preset'
                  : a.combat.derived?.some(
                        (o) =>
                          o.agent === c.src &&
                          (o.equipment ?? o.agent) === c.sheet &&
                          o.name === c.condKey
                      )
                    ? ' · timeline'
                    : ''}
            </li>
          ))}
          {a.overrides
            .filter((c) => c.value === 0)
            .map((c) => (
              <li key={`${c.agent}/${c.equipment}/${c.name}`}>
                {t(c.agent)}
                {c.equipment && ` · ${c.equipment}`} · {label(c.name)} off
              </li>
            ))}
        </ul>
        {!!(a.bonusStats.length || a.enemyStats.length) && (
          <p className="break-words">
            Stat adjustments ·{' '}
            {[...a.bonusStats.filter((s) => !s.disabled), ...a.enemyStats]
              .map(({ tag, value }) =>
                [
                  tag.attribute,
                  statKeyTextMap[tag.q] ?? label(tag.q),
                  groupedValue(value, getUnitStr(tag.q)),
                ]
                  .filter(Boolean)
                  .join(' ')
              )
              .join(' · ') || 'None'}
          </p>
        )}
        <p className="mt-2">
          Lineup requirements alone do not guarantee buff uptime.
        </p>
      </details>
    </>
  )
}

export function SquadReport({
  plan,
  sets,
}: {
  plan: Plan
  sets: Comparison['sets']
}) {
  const { t } = useTranslation('charNames_gen')
  const { counts, independent, complete } = plan
  return (
    <div className="mb-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-4 py-3">
        <span className="font-semibold">
          {counts.agents} Agents · {counts.discs} Discs · {counts.wengines}{' '}
          W-Engines
        </span>
        <span
          className={
            independent && complete
              ? 'flex items-center gap-2 text-positive'
              : 'flex items-center gap-2 text-primary'
          }
        >
          {independent && complete ? (
            <CheckCircle2 size={16} />
          ) : (
            <TriangleAlert size={16} />
          )}
          {independent
            ? 'No shared Agents or gear'
            : `Conflicts · ${plan.conflicts.map((k) => t(k)).join(', ')}`}
          {!complete && ' · Incomplete equipment'}
        </span>
      </div>
      {plan.highlights?.length > 0 && (
        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-semibold text-heading">Alternatives to review</h2>
          <p className="my-2 text-xs text-muted-foreground">
            Each change compares one member’s target with the same gear. Check
            who leaves the squad and which effects still apply.
          </p>
          {plan.highlights.map((h) => (
            <div
              key={`${h.squad}-${h.alternative}`}
              className="border-t border-border py-2"
            >
              <p className="font-medium">
                Squad {h.squad} · Alternative {h.alternative} ·{' '}
                {h.members.map((k) => t(k)).join(' / ')}
              </p>
              <p className="text-xs">
                {t(h.target)} ·{' '}
                {h.changes
                  .map((c) => `${c.state} ${percent(c.percent)}`)
                  .join(' · ')}
              </p>
              <MechanicChanges changes={h.mechanicChanges} />
              {h.removed.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Replaces {h.removed.map((k) => t(k)).join(', ')}
                </p>
              )}
              {h.inactive.length > 0 && (
                <p className="text-xs text-primary">
                  Additional Ability ineligible ·{' '}
                  {h.inactive.map((k) => t(k)).join(', ')}
                </p>
              )}
              {h.unknown.length > 0 && (
                <p className="text-xs text-primary">
                  Eligibility unknown · {h.unknown.map((k) => t(k)).join(', ')}
                </p>
              )}
              {h.conflicts.length > 0 && (
                <p className="text-xs text-primary">
                  Needed elsewhere · {h.conflicts.map((k) => t(k)).join(', ')}
                </p>
              )}
            </div>
          ))}
        </section>
      )}
      {plan.squads.map((row) => (
        <section
          key={row.number}
          className="rounded-lg border border-border bg-card p-4"
        >
          <h2 className="mb-3 flex flex-wrap items-center gap-3 text-lg font-semibold text-heading">
            <span className="text-xs uppercase tracking-wider text-primary">
              Squad {row.number}
            </span>{' '}
            {row.members.map((k) => t(k)).join(' / ')}
          </h2>
          <Lineup row={row} plan={plan} sets={sets} />
          {row.alternatives.map((alt) => (
            <details
              key={alt.number}
              className="mt-4 border-t border-border pt-3"
            >
              <summary className="cursor-pointer font-medium text-heading">
                Alternative {alt.number} ·{' '}
                {alt.members.map((k) => t(k)).join(' / ')}
                <span className="ml-2 inline-block text-xs text-muted-foreground">
                  {alt.trials
                    .map(
                      (trial) =>
                        `${trial.state} ${percent(trial.versusPrimary)}`
                    )
                    .join(' · ')}
                </span>
              </summary>
              <p className="my-3 text-xs text-muted-foreground">
                Compared with the primary lineup using proposed gear.
                Alternatives are separate trials and can share Agents.
              </p>
              {!!alt.conflicts.length && (
                <p className="mb-3 text-xs text-primary">
                  Needed by another primary squad ·{' '}
                  {alt.conflicts.map((k) => t(k)).join(', ')}
                </p>
              )}
              <Lineup row={alt} plan={plan} sets={sets} />
            </details>
          ))}
        </section>
      ))}
    </div>
  )
}

import {
  allBangbooKeys,
  allCharacterKeys,
  allDiscSetKeys,
  allSkillKeys,
  allWengineKeys,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { z } from 'zod'

const paging = z.object({
  section: z.string(),
  offset: z.int().nonnegative().default(0),
  limit: z.int().min(1).max(100).default(20),
})

function records(
  db: ZzzDatabase,
  section: string
): readonly unknown[] | undefined {
  const { items, bangboo, channels, agents, ...account } = db.accountData.get()
  switch (section) {
    case 'agents':
      return db.chars.values
    case 'discs':
      return db.discs.values
    case 'wengines':
      return db.wengines.values
    case 'agentNotes':
      return db.charMeta.entries
    case 'teams':
      return db.teams.entries
    case 'squads':
      return db.namedSquads.values
    case 'searches':
      return db.optConfigs.entries
    case 'builds':
      return db.generatedBuildList.entries
    case 'plans':
      return db.plans.get().plans
    case 'unknownPlans':
      return db.plans.get().unknown
    case 'account':
      return [account]
    case 'items':
      return items
    case 'bangboo':
      return bangboo
    case 'channels':
      return channels
    case 'obtainedAgents':
      return agents
    case 'pulls':
      return db.pullHistory.get().pulls
    case 'pullChannels':
      return db.pullHistory.get().channels
    case 'metadata':
      return [db.dbMeta.get()]
    case 'display':
      return [
        {
          agents: db.displayCharacter.get(),
          discs: db.displayDisc.get(),
          wengines: db.displayWengine.get(),
        },
      ]
    case 'catalog':
      return [
        {
          agents: allCharacterKeys,
          wengines: allWengineKeys,
          discSets: allDiscSetKeys,
          bangboo: allBangbooKeys,
        },
      ]
    default:
      throw new Error('Unknown database section.')
  }
}

export async function query(
  db: ZzzDatabase,
  tool: string,
  input: unknown,
  signal?: AbortSignal
): Promise<unknown> {
  if (!db.isActive())
    throw new Error('Database changed. Restart the investigation.')
  if (tool === 'read_preview') {
    const { session, token } = z
      .object({ session: z.uuid(), token: z.uuid() })
      .parse(input)
    const { readPreview } = await import('./preview.js')
    return readPreview(db, session, token)
  }
  if (tool === 'get_disc_sets') {
    const { describeSets } = await import('./loadouts.js')
    return describeSets(input)
  }
  if (tool === 'companion_status') {
    return {
      slot: db.dbIndex,
      name: db.dbMeta.get().name,
      roster: db.chars.keys,
      discs: db.discs.keys.length,
      wengines: db.wengines.keys.length,
      recordedPulls: db.pullHistory.get().pulls.length,
      skippedUnknown: db.skippedUnknown,
    }
  }
  if (tool === 'read_database') {
    const { section, offset, limit } = paging.parse(input)
    const rows = records(db, section)
    if (!rows) return { section, unavailable: true, nextOffset: null }
    return {
      section,
      offset,
      total: rows.length,
      rows: rows.slice(offset, offset + limit),
      nextOffset: offset + limit < rows.length ? offset + limit : null,
    }
  }
  if (
    ![
      'list_squad_candidates',
      'compare_squads',
      'preview_squads',
      'search_builds',
      'compare_loadouts',
      'preview_build',
      'inspect_agent',
      'compare_build',
      'check_upgrades',
      'get_agent_skills',
      'analyze_upgrades',
    ].includes(tool)
  )
    throw new Error('Unknown tool.')
  // Validation can repair saved settings. Validate a detached preview only.
  const publishing = tool === 'preview_build' || tool === 'preview_squads'
  const context =
    publishing || tool === 'compare_squads'
      ? z
          .object({
            session: z.uuid().optional(),
            client: z.uuid().optional(),
            comparisonId: z.uuid().optional(),
          })
          .parse(input)
      : undefined
  const session = context?.session
  const client = context?.client ?? session
  if (publishing && !session) throw new Error('A preview requires a session.')
  const preview = session ? await import('./preview.js') : undefined
  const inputs = preview?.previewInputs(db)
  if (context?.comparisonId) {
    if (
      tool !== 'preview_squads' ||
      !preview ||
      !session ||
      !client ||
      !inputs ||
      Object.keys(input as object).some(
        (k) => !['client', 'session', 'comparisonId'].includes(k)
      )
    )
      throw new Error('Pass only session and comparisonId to preview_squads.')
    const report = preview.checkedReport(db, session, client, {
      id: context.comparisonId,
    })!
    return preview.publishPreview(db, session, inputs, report, client)
  }
  const snapshot = db.cloneForPreview()
  const validation = await import('@zenless-companion/zzz/formula/validation')
  snapshot.enableFormulaValidation(validation)
  if (tool === 'list_squad_candidates') {
    const { listCandidates } = await import('./candidates.js')
    return listCandidates(snapshot, input, signal)
  }
  if (tool === 'search_builds') {
    const { trialSearch } = await import('./trialSearch.js')
    return trialSearch(snapshot, input, signal)
  }
  const squadTool = tool === 'compare_squads' || tool === 'preview_squads'
  if (squadTool || tool === 'compare_loadouts' || tool === 'preview_build') {
    const { compareLoadouts, loadoutRequest, summarizeComparison } =
      await import('./loadouts.js')
    const { squadOptions } = await import('./squads.js')
    const { loadouts } = (
      squadTool
        ? z.object({
            loadouts: z
              .array(loadoutRequest.shape.loadouts.element)
              .max(12)
              .optional(),
          })
        : loadoutRequest
    ).parse(input)
    const compact =
      tool === 'compare_squads' &&
      z.object({ detail: z.enum(['summary', 'full']).optional() }).parse(input)
        .detail === 'summary'
    const hasSquads =
      squadTool ||
      (input &&
        typeof input === 'object' &&
        ('squads' in input || 'enemyState' in input))
    const options = hasSquads ? squadOptions.parse(input) : undefined
    const primary = options && preview?.primaryKey(options, loadouts ?? [])
    const checked =
      preview &&
      primary &&
      session &&
      client &&
      !options?.squads.some((s) => s.alternatives !== undefined)
        ? preview.checkedReport(db, session, client, { primary })
        : undefined
    const report =
      checked ??
      (await compareLoadouts(snapshot, loadouts ?? [], signal, options))
    signal?.throwIfAborted()
    const response = compact ? summarizeComparison(report) : report
    if (!preview || !session || !client || !inputs) return response
    if (publishing)
      return preview.publishPreview(db, session, inputs, report, client)
    if (!primary) return report
    return {
      comparisonId: preview.rememberCheck(
        db,
        session,
        client,
        inputs,
        report,
        primary
      ),
      ...response,
    }
  }
  if (tool === 'analyze_upgrades') {
    const { analyzeUpgrades } = await import('./upgrades.js')
    return analyzeUpgrades(snapshot, input, signal)
  }
  if (tool === 'get_agent_skills') {
    const { agent, skill, coreLevel, detail } = z
      .object({
        agent: z.union([
          z.enum(allCharacterKeys),
          z.array(z.enum(allCharacterKeys)).min(1).max(32),
        ]),
        detail: z.enum(['summary', 'full']).default('summary'),
        skill: z.enum(['core', ...allSkillKeys]).optional(),
        coreLevel: z.int().nonnegative().optional(),
      })
      .parse(input)
    const { describeSkills, skillBriefs } = await import('./skills.js')
    if (detail === 'summary') {
      if (coreLevel !== undefined)
        throw new Error('Use detail full for a specific Core level.')
      return skillBriefs(
        snapshot,
        Array.isArray(agent) ? agent : [agent],
        skill
      )
    }
    if (Array.isArray(agent)) {
      if (
        agent.length > 12 ||
        (skill && skill !== 'core') ||
        coreLevel !== undefined
      )
        throw new Error(
          'Full Core batches accept up to 12 Agents at current levels. Use a single Agent for moves or a specific Core level.'
        )
      const agents = []
      for (const key of new Set(agent)) {
        signal?.throwIfAborted()
        agents.push(await describeSkills(snapshot, key, 'core'))
      }
      return { detail, agents }
    }
    return describeSkills(snapshot, agent, skill ?? 'core', coreLevel)
  }
  const { agent } = z.object({ agent: z.string() }).parse(input)
  if (!isCharacterKey(agent) || !db.chars.get(agent))
    throw new Error('Agent missing from the current roster.')
  const pieces =
    tool === 'compare_build'
      ? z
          .object({ pieces: z.array(z.string().min(1).max(100)).min(1).max(7) })
          .parse(input).pieces
      : undefined
  const { calculate } = await import('./calculate.js')
  return calculate(snapshot, agent, tool, pieces)
}

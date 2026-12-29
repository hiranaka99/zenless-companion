import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { maxLevel } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { useTranslation } from 'react-i18next'
import type { Suggestion } from './suggestions'

export function Suggestions({
  suggestions,
  onPlan,
}: {
  suggestions: Suggestion[]
  onPlan: (agents: CharacterKey[]) => void
}) {
  const { t } = useTranslation('page_plan')
  const { t: tName } = useTranslation('charNames_gen')
  return (
    <section className="mt-10 max-w-2xl">
      <SectionHeading className="mb-3">{t('suggestions.title')}</SectionHeading>
      <ul className="border-b">
        {suggestions.map(({ agent, level, lowestSkill }) => (
          <li key={agent} className="flex items-center gap-4 border-t py-3">
            <img
              src={characterSelections[agent]}
              alt=""
              className="h-16 w-14 shrink-0 rounded-md object-cover object-top"
            />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-heading">{tName(agent)}</div>
              <div className="text-muted-foreground">
                {t(
                  level < maxLevel ? 'suggestions.level' : 'suggestions.skill',
                  { level, skill: lowestSkill }
                )}
              </div>
            </div>
            <Button
              variant="outline"
              className="max-md:h-11"
              aria-label={t('suggestions.planAgent', { agent: tName(agent) })}
              onClick={() => onPlan([agent])}
            >
              {t('suggestions.plan')}
            </Button>
          </li>
        ))}
      </ul>
      {suggestions.length > 1 && (
        <Button
          size="lg"
          className="mt-6 max-md:h-11"
          onClick={() => onPlan(suggestions.map(({ agent }) => agent))}
        >
          {t('suggestions.planAll', { count: suggestions.length })}
        </Button>
      )}
    </section>
  )
}

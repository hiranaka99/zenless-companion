import { allSkillKeys, type CharacterKey } from '@zenless-companion/zzz/consts'
import {
  CharacterContext,
  useCharacter,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  EquippedGrid,
  SkillDropdown,
} from '@zenless-companion/zzz/ui/character'
import { statHighlightScope } from '@zenless-companion/zzz/ui/highlight'
import { type ReactNode, Suspense } from 'react'
import { useTranslation } from 'react-i18next'

/** An Agent's gear and skills, and the stats and damage that come of them. */
export function AgentBuild({
  characterKey,
  setup,
  stats,
}: {
  characterKey: CharacterKey
  /** What the stats and damage take for granted */
  setup: ReactNode
  /** May wait for the sheets of new gear. The gear and its focus stay. */
  stats: ReactNode
}) {
  const { t } = useTranslation('page_characters')
  const character = useCharacter(characterKey)
  const locked = useInventoryLocked()
  if (!character) return null
  return (
    <CharacterContext.Provider value={character}>
      <div {...statHighlightScope} className="flex min-w-0 flex-col gap-10">
        <fieldset
          // The key closes open menus and dialogs when the lock changes.
          key={String(locked)}
          disabled={locked}
          className="flex min-w-0 flex-col gap-10"
        >
          <section>
            <SectionHeading className="mb-3">
              {t('characterEditor.gear')}
            </SectionHeading>
            <EquippedGrid />
          </section>
          <AgentSkills />
        </fieldset>
        <section className="@container/stats [&_svg]:inline-block">
          <SectionHeading>{t('characterEditor.stats')}</SectionHeading>
          {setup}
          <div className="@max-[56rem]/stats:max-w-3xl">
            <Suspense fallback={<Skeleton className="h-96 w-full" />}>
              {stats}
            </Suspense>
          </div>
        </section>
      </div>
    </CharacterContext.Provider>
  )
}

/** Needs a `CharacterContext`, and a fieldset that locks it. */
export function AgentSkills() {
  const { t } = useTranslation('page_characters')
  return (
    <section>
      <SectionHeading className="mb-3">
        {t('characterEditor.skills')}
      </SectionHeading>
      {/* biome-ignore lint/a11y/useSemanticElements: already in a fieldset */}
      <div
        role="group"
        aria-label={t('characterEditor.skills')}
        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
      >
        {allSkillKeys.map((key) => (
          <SkillDropdown key={key} skillKey={key} />
        ))}
        <SkillDropdown skillKey="core" />
      </div>
    </section>
  )
}

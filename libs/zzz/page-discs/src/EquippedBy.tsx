import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { Trans, useTranslation } from 'react-i18next'

export function EquippedBy({ agent }: { agent: CharacterKey }) {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  const name = t(`charNames_gen:${agent}`)
  return (
    <span className="whitespace-nowrap">
      <Trans
        t={t}
        i18nKey="review.equippedBy"
        components={{
          agent: (
            <img
              src={characterCircles[agent]}
              alt={name}
              title={name}
              // Keep the line as tall as the others.
              className="-my-1 inline-block size-7 align-middle"
            />
          ),
        }}
      />
    </span>
  )
}

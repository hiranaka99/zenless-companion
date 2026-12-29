import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { useDiscAdvice } from '@zenless-companion/zzz/ui/disc-advice'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

export function Advice({ disc }: { disc: ICachedDisc }) {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  const { primary, alternatives } = useDiscAdvice(disc)
  if (!primary) return null
  const name = t(`charNames_gen:${primary}`)
  return (
    <div>
      <strong>
        {t('advice.future')} · {name}
      </strong>
      <p>{t('advice.match')}</p>
      <Link
        className="inline-flex items-center text-primary underline pointer-coarse:min-h-11"
        to={`/characters/${primary}`}
      >
        {t('advice.setup', { name })}
      </Link>
      {alternatives.map((agent) => (
        <p key={agent}>
          {t('advice.also', { name: t(`charNames_gen:${agent}`) })}
        </p>
      ))}
    </div>
  )
}

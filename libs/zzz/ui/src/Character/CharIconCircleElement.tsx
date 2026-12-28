import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'

export function CharIconCircle({
  characterKey,
}: {
  characterKey: CharacterKey
}) {
  return (
    <img
      loading="lazy"
      decoding="async"
      src={characterCircles[characterKey]}
      alt=""
      style={{ width: '1.5em', height: '1.5em' }}
      className="block shrink-0"
    />
  )
}

import type { SkillKey } from '@zenless-companion/zzz/consts'
import type { CharacterDatum, SkillParam } from '../../char'

/** Stats of one Agent's JSON, with its ability names kept as literal keys. */
export type CharData<J extends { skillParams: Record<SkillKey, object> }> =
  Omit<CharacterDatum, 'skillParams'> &
    Omit<J, keyof CharacterDatum> & {
      skillParams: {
        readonly [S in SkillKey]: {
          readonly [A in keyof J['skillParams'][S]]: SkillParam[]
        }
      }
    }

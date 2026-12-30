import { ImgIcon } from '@zenless-companion/common/ui'
import { objKeyMap } from '@zenless-companion/common/util'
import type { IFormulaData } from '@zenless-companion/game-opt/engine'
import type {
  Document,
  UISheetElement,
} from '@zenless-companion/game-opt/sheet-ui'
import {
  commonDefIcon,
  mindscapeDefIcon,
} from '@zenless-companion/zzz/assets/common'
import type { CharacterKey, SkillKey } from '@zenless-companion/zzz/consts'
import { allSkillKeys } from '@zenless-companion/zzz/consts'
import type { Tag } from '@zenless-companion/zzz/formula'
import { own } from '@zenless-companion/zzz/formula'
import {
  SkillLevelContext,
  Translate,
} from '@zenless-companion/zzz/i18n/translate'
import { potential as potentials } from '@zenless-companion/zzz/stats/shared'
import { tagToTagField, trans } from '../util'
import {
  allMindscapeSheetElementKeys,
  type CharUISheet,
  mindscapeLevels,
} from './consts'
import { skillAbilityTextDocument } from './sheetDocuments'

type AddlDocuments = {
  /** Hits with a generated name whose description belongs to the parent skill. */
  headerOnlyAbilities?: readonly string[]
  /** Abilities to hide until Potential Lv. 1, which adds them. */
  enhancedOnlyAbilities?: readonly string[]
  perSkillAbility?: Partial<
    Record<SkillKey, Partial<Record<string, Document[]>>>
  >
  core?: Document[]
  ability?: Document[]
  potential?: Document[]
  /** Hide the Potential section at the levels without a Potential Awakening */
  hidePotentialUntilAwakened?: boolean
} & Partial<Record<keyof typeof mindscapeLevels, Document[]>>

type GeneratedText = ReturnType<typeof trans>[0]

// Creates the base sheet for a character, including all skill dmg, daze and anom values
export function createBaseSheet(
  key: CharacterKey,
  dm: Record<SkillKey, object>,
  addlDocuments: AddlDocuments = {}
): CharUISheet {
  const [chg] = trans('char', key)
  return {
    ...createSkillsSheets(chg, dm, addlDocuments),
    core: createCoreAndAbilitySheet(chg, addlDocuments),
    ...(potentials[key].length > 0 && {
      potential: createPotentialSheet(key, chg, addlDocuments),
    }),
    ...objKeyMap(allMindscapeSheetElementKeys, (section) =>
      createMindscapeSheet(chg, section, addlDocuments[section])
    ),
  }
}

export type AgentFormula = IFormulaData<Tag> & { sheet: CharacterKey }

/** Use the Agent's label for this buff or formula instead of the generic stat title. */
export function agentField({ sheet, name, tag }: AgentFormula, label = name) {
  return tagToTagField(tag, <Translate ns={`char_${sheet}`} key18={label} />)
}

export function abloomDmgDocument(source: AgentFormula): Document {
  return {
    type: 'fields',
    fields: [{ ...agentField(source), showZero: false }],
  }
}

function createSkillsSheets(
  chg: GeneratedText,
  dm: Record<SkillKey, object>,
  { perSkillAbility, headerOnlyAbilities, enhancedOnlyAbilities }: AddlDocuments
) {
  return objKeyMap(
    allSkillKeys,
    (skill): UISheetElement => ({
      title: skill,
      documents: Object.keys(dm[skill]).flatMap((ability): Document[] => [
        skillAbilityTextDocument({
          abilityKey: ability,
          enhancedOnly: enhancedOnlyAbilities?.includes(ability),
          header: {
            icon: <ImgIcon src={commonDefIcon(`${skill}Flat`)} size={1.5} />,
            text: chg(`${skill}.${ability}.name`),
          },
          text: headerOnlyAbilities?.includes(ability)
            ? null
            : (calc) => (
                <SkillLevelContext value={calc.compute(own.char[skill]).val}>
                  {chg(`${skill}.${ability}.desc`)}
                </SkillLevelContext>
              ),
        }),
        ...(perSkillAbility?.[skill]?.[ability] ?? []),
      ]),
    })
  )
}

function createCoreAndAbilitySheet(
  chg: GeneratedText,
  { core = [], ability = [] }: AddlDocuments
): UISheetElement {
  return {
    title: 'core',
    documents: [
      {
        type: 'text',
        header: {
          icon: <ImgIcon src={commonDefIcon('coreFlat')} size={1.5} />,
          text: chg('core.name'),
        },
        text: (calc) => chg(`core.desc.${calc.compute(own.char.core).val}`),
      },
      ...core,
      {
        type: 'text',
        header: {
          icon: <ImgIcon src={commonDefIcon('coreFlat')} size={1.5} />,
          text: chg('ability.name'),
        },
        text: chg('ability.desc'),
      },
      ...ability,
    ],
  }
}

function createMindscapeSheet(
  chg: GeneratedText,
  section: keyof typeof mindscapeLevels,
  addlDocuments: Document[] = []
): UISheetElement {
  const mindscape = mindscapeLevels[section]
  return {
    title: `mindscape${mindscape}`,
    documents: [
      {
        type: 'text',
        header: {
          icon: <ImgIcon src={mindscapeDefIcon(mindscape)} size={1.5} />,
          text: chg(`mindscapes.${mindscape}.name`),
        },
        text: (
          <>
            {chg(`mindscapes.${mindscape}.desc`)}
            <br />
            <br />
            <i>{chg(`mindscapes.${mindscape}.flavor`)}</i>
          </>
        ),
      },
      ...addlDocuments,
    ],
  }
}

/**
 * Whether the agent has a Potential Awakening at Potential level `level`. Below
 * it, every Potential param is 0 and the generated text is empty.
 */
function isPotentialAwakened(key: CharacterKey, level: number): boolean {
  return potentials[key].some((params: readonly number[]) => params[level])
}

function createPotentialSheet(
  charKey: CharacterKey,
  chg: GeneratedText,
  { potential = [], hidePotentialUntilAwakened }: AddlDocuments
): UISheetElement {
  return {
    title: 'potential',
    hidden: hidePotentialUntilAwakened
      ? (calc) =>
          !isPotentialAwakened(charKey, calc.compute(own.char.potential).val)
      : undefined,
    documents: [
      {
        type: 'text',
        header: {
          icon: <ImgIcon src={commonDefIcon('coreFlat')} size={1.5} />,
          text: chg('potential.name'),
        },
        text: (calc) => {
          const level = calc.compute(own.char.potential).val
          // i18next would show the key of an empty text. The text loads
          // asynchronously, so this checks the params, not the text
          return isPotentialAwakened(charKey, level)
            ? chg(`potential.desc.${level}`)
            : null
        },
      },
      ...potential,
    ],
  }
}

import { range } from '@zenless-companion/common/util'
import { getTooltipJSONData } from '@zenless-companion/zzz/dm'

/** Level 12, plus two levels each from Mindscapes 3 and 5 */
const maxSkillLevel = 16

/**
 * Work out `{CAL:<formula>,<scale>,<decimals>}`. A formula that uses the level of
 * the skill it describes becomes `<ByLevel values=... />`, one value per level.
 */
function processFormula(
  match: string,
  formula: string,
  scale: string,
  decimals: string
) {
  const valueAt = (level: number) => {
    const expression = formula.replace(/AvatarSkillLevel\(\d\)/g, `${level}`)
    if (!/^[\d.+\-*/()]+$/.test(expression))
      throw new Error(`cannot work out "${match}"`)
    const value = Function(`return ${expression}`)() * Number(scale)
    return Number(value.toFixed(Number(decimals)))
  }
  if (!formula.includes('AvatarSkillLevel')) return `${valueAt(1)}`
  return `<ByLevel values=${range(1, maxSkillLevel).map(valueAt).join('|')} />`
}

export function processText(text: string, inTooltip = false) {
  const processedText = text
    // The game names the stick after the input device. Keep its default name.
    .replaceAll(/\{LAYOUT_CONSOLECONTROLLER#[^{}]*\}/g, '')
    .replaceAll(/\{LAYOUT_FALLBACK#([^{}]*)\}/g, '$1')
    // The game picks the name by the player's choice of sibling.
    .replaceAll(/\{M#([^{}]*)\}\{F#([^{}]*)\}/g, '$1/$2')
    .replaceAll(/\{CAL:([^{},]*),(\d+),(\d+)\}/g, processFormula)
    .replaceAll('<color=', '<ct color=')
    .replaceAll('</color>', '</ct>')
    // Process IconMap input buttons like <IconMap:Icon_Normal> to be <IconNormal />
    .replace(
      /<IconMap:([a-zA-Z_]*?)>/g,
      (_match, capture: string) => `<${capture.replaceAll('_', '')} />`
    )
    .replaceAll(/<Term:(.*?)>(?:.*?<\/Term>)?/g, (_match, capture: string) =>
      inTooltip
        ? getTooltipJSONData()[capture]?.name
        : `<tooltip ns=tooltips_gen baseKey18=${capture}>${getTooltipJSONData()[capture]?.name || capture}</tooltip>`
    )

  // Convert \n to real breaks
  if (processedText.includes('\n'))
    return Object.fromEntries(
      processedText.split('\n').map((str, index) => [index, str])
    )

  return processedText
}

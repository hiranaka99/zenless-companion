import type { TagField } from '@zenless-companion/game-opt/sheet-ui'
import {
  allAttributeAnomalyKeys,
  allAttributeKeys,
  elementalData,
} from '@zenless-companion/zzz/consts'
import { own, specificDmgTypeKeys } from '@zenless-companion/zzz/formula'
import { StatDisplay } from '@zenless-companion/zzz/ui/character'
import { AttributeText } from '../components/AttributeText'
import { st, trans } from '../sheetTranslate'
import { damageTypeKeysMap } from './util'
export const charBaseUiSheet: TagField[] = (
  [
    // hp/atk/def handled in TagDisplay
    'crit_',
    'crit_dmg_',
    'impact',
    'pen',
    'pen_',
    'enerRegen',
    'anomProf',
    'anomMas',
    'anom_crit_',
    'anom_crit_dmg_',
  ] as const
).map((statKey) => {
  const fieldRef =
    statKey === 'crit_'
      ? own.common.cappedCrit_.tag
      : statKey === 'anom_crit_'
        ? own.common.anom_cappedCrit_.tag
        : own.final[statKey].tag
  return { fieldRef, title: <StatDisplay statKey={statKey} /> }
})

const [, sunna] = trans('char', 'Sunna')
charBaseUiSheet.push(
  {
    // Attribute Flux uses a display entry for the same target.
    fieldRef: { qt: 'formula', q: 'standardDmg', name: 'catsGaze' },
    title: sunna('gazeEstimate'),
  },
  // Generic direct damage shares the same attribute and damage-type labels.
  ...(['standardDmg', 'sharpDmg'] as const).flatMap((q) =>
    allAttributeKeys.flatMap((attribute) =>
      [...specificDmgTypeKeys, undefined].map(
        (damageType1): TagField => ({
          fieldRef: {
            et: 'own',
            qt: 'formula',
            q,
            attribute,
            name: `${q}Inst`,
            ...(damageType1 && { damageType1 }),
          },
          title: (
            <AttributeText attribute={attribute}>
              {elementalData[attribute]}{' '}
              {damageType1 && `${damageTypeKeysMap[damageType1]} `}Damage
            </AttributeText>
          ),
        })
      )
    )
  ),
  ...allAttributeKeys.map(
    (attr): TagField => ({
      fieldRef: {
        et: 'own',
        qt: 'formula',
        q: 'sheerDmg',
        attribute: attr,
        name: 'sheerDmgInst',
      },
      title: (
        <AttributeText attribute={attr}>
          {elementalData[attr]} Damage
        </AttributeText>
      ),
    })
  ),
  ...allAttributeKeys.map(
    (attr): TagField => ({
      fieldRef: {
        et: 'own',
        qt: 'formula',
        q: 'anomalyDmg',
        attribute: attr,
        damageType1: 'anomaly',
        name: 'anomalyDmgInst',
      },
      title: (
        <AttributeText attribute={attr}>
          {elementalData[attr]} Anomaly Damage
        </AttributeText>
      ),
    })
  ),
  ...[...allAttributeAnomalyKeys, 'frost' as const].map((attr): TagField => {
    const attr_withoutFrost = attr === 'frost' ? 'ice' : attr
    return {
      fieldRef: {
        et: 'own',
        qt: 'formula',
        q: 'anomalyDmg',
        attribute: attr_withoutFrost,
        damageType1: 'disorder',
        name: `disorderDmgInst_${attr}`,
      },
      title: (
        <AttributeText attribute={attr_withoutFrost}>
          {attr === 'frost' ? 'Frost' : elementalData[attr_withoutFrost]}{' '}
          Disorder Damage
        </AttributeText>
      ),
    }
  }),
  ...[
    ...allAttributeAnomalyKeys.filter((attr) => attr !== 'wind'),
    'frost' as const,
  ].map((attr): TagField => {
    const attr_withoutFrost = attr === 'frost' ? 'ice' : attr
    return {
      fieldRef: {
        et: 'own',
        qt: 'formula',
        q: 'anomalyDmg',
        attribute: attr_withoutFrost,
        damageType1: 'vortex',
        name: `vortexDmgInst_${attr}`,
      },
      title: (
        <AttributeText attribute={attr_withoutFrost}>
          {st('anomalyTiming.vortexDamage', {
            attribute: `$t(attributes.${attr})`,
          })}
        </AttributeText>
      ),
    }
  }),
  ...allAttributeKeys.map(
    (attr): TagField => ({
      fieldRef: {
        et: 'own',
        qt: 'formula',
        q: 'anomBuildup',
        attribute: attr,
        name: 'anomalyBuildupInst',
      },
      title: (
        <AttributeText attribute={attr}>
          {elementalData[attr]} Anomaly Buildup
        </AttributeText>
      ),
    })
  ),
  {
    fieldRef: {
      et: 'own',
      qt: 'formula',
      q: 'dazeBuildup',
      name: 'dazeInst',
    },
    title: 'Daze Buildup',
  }
)

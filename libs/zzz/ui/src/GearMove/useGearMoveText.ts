import { discMaxLevel, type LocationKey } from '@zenless-companion/zzz/consts'
import { type Equipment, isDisc } from '@zenless-companion/zzz/db'
import { useTranslation } from 'react-i18next'
import type { GearKind, GearMove, GearNotice } from './useGearMove'

const shared = ['ui', 'charNames_gen', 'common']
const namespaces = {
  discs: ['disc', 'discNames_gen', ...shared],
  wengines: ['page_wengine', 'wengineNames_gen', ...shared],
}

export const noticeSeverity = ({
  result,
}: GearNotice): 'success' | 'warning' | 'error' =>
  result === 'failed' ? 'error' : result === 'stale' ? 'warning' : 'success'

/** The words for moved gear, the same for both kinds and on every page. */
export function useGearMoveText(kind: GearKind) {
  const { t } = useTranslation(namespaces[kind])
  const ownerText = (owner: LocationKey) =>
    owner ? t(`charNames_gen:${owner}`) : t('common:inventory')
  /** The first sentence names the slot, for the replaced disc as well. */
  function pieceText(piece: Equipment, slot = false) {
    if (!isDisc(piece)) return t(`wengineNames_gen:${piece.key}`)
    const { setKey, slotKey, rarity, level } = piece
    return [
      t(`discNames_gen:${setKey}`),
      slot && t('disc:slotName', { slotKey }),
      level < discMaxLevel[rarity] && t('disc:move.level', { level }),
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const pieceMoved = ({ moved, from }: GearMove) =>
    t(from ? 'ui:gearMove.movedFrom' : 'ui:gearMove.moved', {
      piece: pieceText(moved, true),
      from: ownerText(from),
      owner: ownerText(moved.location),
    })

  /** What the Agent who lost the piece has now, or where the replaced piece went. */
  function consequence({ from, moved, displaced }: GearMove) {
    if (!from)
      return (
        displaced &&
        t('ui:gearMove.moved', {
          piece: pieceText(displaced),
          owner: ownerText(displaced.location),
        })
      )
    const agent = ownerText(from)
    if (displaced)
      return t('ui:gearMove.nowHas', { agent, piece: pieceText(displaced) })
    return isDisc(moved)
      ? t('disc:move.emptySlot', { agent, slot: moved.slotKey })
      : t('page_wengine:move.emptySlot', { agent })
  }
  const lines = ({ move, result }: GearNotice) =>
    move
      ? [pieceMoved(move), consequence(move)].filter(
          (line) => line !== undefined
        )
      : [
          t(
            kind === 'discs'
              ? `disc:move.${result}`
              : `page_wengine:move.${result}`
          ),
        ]
  return { lines, consequence, ownerText }
}

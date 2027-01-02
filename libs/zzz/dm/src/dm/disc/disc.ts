import { allDiscSetKeys, type DiscSetKey } from '@zenless-companion/zzz/consts'
import { cached, readHakushinJSON, readIdMap } from '../../util'

type DiscRawData = {
  Name: string
  Desc2: string
  Desc4: string
}
export type DiscData = {
  name: string
  desc2: string
  desc4: string
}

export const getDiscIds = cached(() =>
  readIdMap('equipment.json', allDiscSetKeys, (key) =>
    key.startsWith('EquipmentSuit')
  )
)

export const getDiscsDetailedJSONData = cached(
  () =>
    Object.fromEntries(
      Array.from(getDiscIds().supported, ([id, name]) => {
        const raw = JSON.parse(
          readHakushinJSON(`equipment/${id}.json`)
        ) as DiscRawData
        const data: DiscData = {
          name: raw.Name,
          desc2: raw.Desc2,
          desc4: raw.Desc4,
        }
        return [name, data] as const
      })
    ) as Record<DiscSetKey, DiscData>
)

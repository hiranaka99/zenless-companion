import type { AccountData } from '@zenless-companion/zzz/db'

// ZZZ 3.4. Ether Batteries are consumables, separate from Battery Charge (501).
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/ItemTemplateTb.json#L4064-L4069
const etherBattery = 502
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/TextMap/TextMap_ENTemplateTb.json#L157507-L157508
export const etherCharge = (count: number) => count * 60

/** A reported inventory without Ether Batteries means zero. */
export function etherBatteries({ items }: AccountData) {
  return items?.reduce(
    (total, item) => total + (item.id === etherBattery ? item.count : 0),
    0
  )
}

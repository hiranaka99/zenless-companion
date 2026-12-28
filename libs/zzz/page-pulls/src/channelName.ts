import type { TFunction } from 'i18next'

export function channelName(t: TFunction<'page_pulls'>, type: number) {
  return t([`channel.${type}`, 'channel.other'], { type })
}

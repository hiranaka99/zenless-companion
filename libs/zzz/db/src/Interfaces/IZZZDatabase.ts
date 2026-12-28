import type { IDisc } from '@genshin-optimizer/zzz/schema'

// Part of the file format, not the app's name. Older versions of this app and
// frzyc's Zenless Optimizer check it, so it stays the same.
export const zzzSource = 'Zenless Optimizer' as const

// Scanner files can omit the database version and name a different source.
export interface IZenlessObjectDescription {
  format: string
  source: string
  version: 1
  dbVersion?: number
  discs?: IDisc[]
  [zzzSettingsKey: string]: unknown
}

export interface IZZZDatabase extends IZenlessObjectDescription {
  source: typeof zzzSource
  dbVersion: number
}

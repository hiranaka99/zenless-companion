import type { ICachedDisc, ZzzDatabase } from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import { i18n } from '@zenless-companion/zzz/i18n'
import { GearMoveProvider } from '@zenless-companion/zzz/ui/gear-move'
import '@zenless-companion/zzz/i18n/routes'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'
import { astralVoiceDisc } from './gearTestUtils'

export function page(database: ZzzDatabase, children: ReactNode) {
  return (
    <I18nextProvider i18n={i18n}>
      <DatabaseContext.Provider value={testDatabaseContext(database)}>
        <GearMoveProvider>{children}</GearMoveProvider>
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
}

export function addEditorDisc(
  db: ZzzDatabase,
  id: string,
  change: Partial<ICachedDisc> = {}
) {
  db.discs.set(id, { ...astralVoiceDisc, ...change })
}

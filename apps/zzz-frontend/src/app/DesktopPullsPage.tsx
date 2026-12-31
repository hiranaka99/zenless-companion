import { useLiveImportStatus } from '@zenless-companion/zzz/db-ui'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import PagePulls from '@zenless-companion/zzz/page-pulls'
import { demoMode } from '@zenless-companion/zzz/util'
import { gameSyncBuild, pullsMessage, useGameSyncPanel } from './gameSyncPanel'

export default function DesktopPullsPage() {
  return (
    <>
      {!demoMode && gameSyncBuild() && <PullsNotice />}
      <PagePulls />
    </>
  )
}

/** What the current run does about pulls, for as long as it lasts. */
function PullsNotice() {
  const pulls = useGameSyncPanel().panel?.pulls
  const live = useLiveImportStatus() === 'live'
  if (!pulls) return null
  const unsaved = pulls.state === 'read' && !live
  const problem =
    unsaved || pulls.state === 'failed' || pulls.state === 'unsupported'
  return (
    <Notice
      role="status"
      tone={problem ? 'warning' : pulls.state === 'read' ? 'success' : 'info'}
      className="mb-6"
    >
      {pullsMessage(pulls)}
      {unsaved &&
        ' They aren’t saved in this database. Check Game sync in Settings.'}
    </Notice>
  )
}

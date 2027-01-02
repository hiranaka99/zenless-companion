import { Button } from '@zenless-companion/zzz/kit/button'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { XIcon } from 'lucide-react'
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { checkDaily, dismissUpdate, useAppUpdate } from './appUpdate'

const guideUrl =
  'https://github.com/hiranaka99/zenless-companion/blob/master/docs/user-guide.md#update-or-remove-it'

/** Runs the automatic checks and says when there is a new version. */
export function UpdateNotice() {
  const { update, automatic, dismissed } = useAppUpdate()
  const { pathname } = useLocation()
  useEffect(() => (automatic ? checkDaily() : undefined), [automatic])
  // Settings has its own message.
  if (!update || update.version === dismissed || pathname === '/settings')
    return null
  return (
    <Notice
      role="status"
      className="rounded-none border-x-0 border-t-0 md:px-8"
      action={
        <>
          <UpdateLinks />
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Dismiss this update"
            onClick={() => dismissUpdate(update.version)}
          >
            <XIcon />
          </Button>
        </>
      }
    >
      <UpdateMessage />
    </Notice>
  )
}

export function UpdateMessage() {
  const { update } = useAppUpdate()
  if (!update) return null
  return (
    <>
      Companion {update.version} is available. After downloading it, close
      Companion and replace the old file.{' '}
      <a
        href={guideUrl}
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-4"
      >
        How to update
      </a>
    </>
  )
}

export function UpdateLinks() {
  const { update } = useAppUpdate()
  if (!update) return null
  return (
    <>
      <Button asChild size="sm">
        <a href={update.download} target="_blank" rel="noreferrer">
          Download
        </a>
      </Button>
      <Button asChild size="sm" variant="outline">
        <a href={update.notes} target="_blank" rel="noreferrer">
          What’s new
        </a>
      </Button>
    </>
  )
}

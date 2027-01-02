import { Button } from '@zenless-companion/zzz/kit/button'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import { SettingsSection } from '@zenless-companion/zzz/ui/settings'
import { useId, useState } from 'react'
import { checkForUpdate, setAutomatic, useAppUpdate } from './appUpdate'
import { UpdateLinks, UpdateMessage } from './UpdateNotice'

declare const __VERSION__: string

export function UpdateSettings() {
  const { update, automatic } = useAppUpdate()
  const automaticId = useId()
  const [result, setResult] = useState<'checking' | 'failed'>()
  const check = async () => {
    setResult('checking')
    try {
      await checkForUpdate()
      setResult(undefined)
    } catch {
      setResult('failed')
    }
  }
  return (
    <SettingsSection title="Updates">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="status" className="min-w-0 flex-1 basis-60">
          {result === 'checking' ? (
            'Checking for updates…'
          ) : result === 'failed' ? (
            'Couldn’t check for updates. Check your connection and try again.'
          ) : update ? (
            <UpdateMessage />
          ) : update === null ? (
            `Version ${__VERSION__} is the latest.`
          ) : (
            `Version ${__VERSION__}`
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <UpdateLinks />
          <Button
            size="sm"
            variant="outline"
            disabled={result === 'checking'}
            onClick={check}
          >
            Check for updates
          </Button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={automaticId}>Check for updates automatically</label>
        <Switch
          id={automaticId}
          checked={automatic}
          onCheckedChange={setAutomatic}
        />
      </div>
    </SettingsSection>
  )
}

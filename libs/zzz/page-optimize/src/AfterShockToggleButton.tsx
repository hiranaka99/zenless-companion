import { Button } from '@mui/material'
import { damageTypeKeysMap } from '@zenless-companion/zzz/formula-ui'

export function AfterShockToggleButton({
  isAftershock,
  setAftershock,
}: {
  isAftershock: boolean
  setAftershock: (aftershock: boolean) => void
}) {
  return (
    <Button
      aria-pressed={isAftershock}
      onClick={() => setAftershock(!isAftershock)}
      color={isAftershock ? 'success' : 'secondary'}
    >
      {damageTypeKeysMap.aftershock}
    </Button>
  )
}

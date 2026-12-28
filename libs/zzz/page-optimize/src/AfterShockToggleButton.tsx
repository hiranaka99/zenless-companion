import { damageTypeKeysMap } from '@zenless-companion/zzz/formula-ui'
import { Toggle } from '@zenless-companion/zzz/kit/toggle'

export function AfterShockToggleButton({
  isAftershock,
  setAftershock,
}: {
  isAftershock: boolean
  setAftershock: (aftershock: boolean) => void
}) {
  return (
    <Toggle
      variant="outline"
      pressed={isAftershock}
      onPressedChange={setAftershock}
      className="h-11 px-3 data-[state=on]:border-primary lg:h-9"
    >
      {damageTypeKeysMap.aftershock}
    </Toggle>
  )
}

import { useBoolState } from '@zenless-companion/common/react-util'
import { Button } from '@zenless-companion/zzz/kit/button'
import { GearDialog } from '../../Components/GearDialog'

/** Only for development, so its text is not translated. */
export function ScanDebugModal({ imgs }: { imgs: Record<string, string> }) {
  const [show, onOpen, onClose] = useBoolState()
  return (
    <>
      <Button variant="outline" onClick={onOpen}>
        Debug images
      </Button>
      {show && (
        <GearDialog title="Scan debug images" onClose={onClose}>
          <div className="flex flex-col gap-4">
            {Object.entries(imgs).map(([key, url]) => (
              <figure key={key}>
                <figcaption>{key}</figcaption>
                <img alt="" loading="lazy" decoding="async" src={url} />
              </figure>
            ))}
          </div>
        </GearDialog>
      )}
    </>
  )
}

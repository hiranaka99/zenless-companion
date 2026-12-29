import { useBoolState } from '@zenless-companion/common/react-util'
import { Button } from '@zenless-companion/zzz/kit/button'
import { GearDialog } from '../../Components/GearDialog'
import { useBlobImage } from './ScanImagePreview'

/** Only for development, so its text is not translated. */
export function ScanDebugModal({ imgs }: { imgs: Record<string, Blob> }) {
  const [show, onOpen, onClose] = useBoolState()
  return (
    <>
      <Button variant="outline" onClick={onOpen}>
        Debug images
      </Button>
      {show && (
        <GearDialog title="Scan debug images" onClose={onClose}>
          <div className="flex flex-col gap-4">
            {Object.entries(imgs).map(([key, blob]) => (
              <figure key={key}>
                <figcaption>{key}</figcaption>
                <DebugImage blob={blob} />
              </figure>
            ))}
          </div>
        </GearDialog>
      )}
    </>
  )
}

function DebugImage({ blob }: { blob: Blob }) {
  const ref = useBlobImage(blob)
  return <img alt="" loading="lazy" decoding="async" ref={ref} />
}

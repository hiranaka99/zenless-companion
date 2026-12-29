import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { ScanPreview } from './useHandleScanningQueue'

export function ScanImagePreview({ preview }: { preview: ScanPreview }) {
  const { image, imageWidth, imageHeight, ocrLines, fileName } = preview
  const { t } = useTranslation('disc')
  const strokeWidth = Math.max(1.5, imageWidth / 500)
  const wordStrokeWidth = Math.max(1, imageWidth / 700)
  const attachPreview = useBlobImage(image)

  return (
    <div className="flex w-full flex-col items-center gap-4 sm:flex-row sm:items-start">
      <div
        className="relative w-full min-w-0 max-w-[350px] sm:max-w-none sm:flex-1"
        style={{ aspectRatio: `${imageWidth} / ${imageHeight}` }}
      >
        <img
          loading="lazy"
          decoding="async"
          ref={attachPreview}
          alt={fileName || t('editor.scan.imageAlt')}
          className="absolute inset-0 size-full object-contain"
        />
        {ocrLines.length > 0 && (
          <svg
            aria-hidden
            viewBox={`0 0 ${imageWidth} ${imageHeight}`}
            preserveAspectRatio="xMidYMid meet"
            className="pointer-events-none absolute inset-0 size-full fill-positive/10 stroke-positive"
          >
            {ocrLines.map((line, lineIndex) => (
              <g key={`line-${lineIndex}-${line.text}`}>
                <rect
                  x={line.x}
                  y={line.y}
                  width={line.width}
                  height={line.height}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${strokeWidth * 4} ${strokeWidth * 2}`}
                  vectorEffect="non-scaling-stroke"
                />
                {line.words.map((word, wordIndex) => (
                  <rect
                    key={`word-${lineIndex}-${wordIndex}-${word.text}`}
                    x={word.x}
                    y={word.y}
                    width={word.width}
                    height={word.height}
                    strokeWidth={wordStrokeWidth}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            ))}
          </svg>
        )}
      </div>
      {ocrLines.length > 0 && (
        <div className="w-full min-w-0 max-w-[350px] text-muted-foreground text-sm sm:max-w-none sm:flex-1">
          <div className="mb-2 flex flex-wrap gap-x-4">
            <span>
              <span className="mr-1.5 inline-block h-2.5 w-3.5 border-2 border-positive border-dashed" />
              {t('editor.scan.line')}
            </span>
            <span>
              <span className="mr-1.5 inline-block h-2.5 w-3.5 border border-positive" />
              {t('editor.scan.word')}
            </span>
          </div>
          {ocrLines.map((line, index) => (
            <div
              key={`${index}-${line.text}`}
              className="font-mono leading-snug [overflow-wrap:anywhere]"
            >
              {line.text}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function useBlobImage(image: Blob) {
  // Only the mounted preview owns a URL. Queued and discarded scans never need one.
  return useCallback(
    (element: HTMLImageElement | null) => {
      if (!element) return
      const url = URL.createObjectURL(image)
      element.src = url
      return () => URL.revokeObjectURL(url)
    },
    [image]
  )
}

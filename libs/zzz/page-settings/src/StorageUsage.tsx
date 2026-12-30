import { objMap } from '@zenless-companion/common/util'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { Progress } from '@zenless-companion/zzz/kit/progress'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@zenless-companion/zzz/kit/table'
import { SettingsSection } from '@zenless-companion/zzz/ui/settings'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const MAX_LOCAL_STORAGE_MB = 5
const WARNING_PERCENT_THRESH = 75

// Count UTF-8 bytes without copying large backups. Unpaired surrogates
// count as the three-byte replacement character, as in TextEncoder.
function byteLength(text: string) {
  // The compressed backups are base64. Let the engine scan ASCII in bulk.
  if (!/[\u0080-\uffff]/.test(text)) return text.length
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const point = text.codePointAt(i)!
    if (point < 0x80) bytes++
    else if (point < 0x800) bytes += 2
    else if (point < 0x10000) bytes += 3
    else {
      bytes += 4
      i++
    }
  }
  return bytes
}

function measureStorage() {
  const bytes = { activeZo: 0, zoDb1: 0, zoDb2: 0, zoDb3: 0, zoDb4: 0 }
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith('zzz_')) continue
    const slot = key.startsWith('zzz_extraDatabase') && key.at(-1)
    const category: keyof typeof bytes =
      slot === '1' || slot === '2' || slot === '3' || slot === '4'
        ? `zoDb${slot}`
        : 'activeZo'
    bytes[category] +=
      byteLength(key) + byteLength(localStorage.getItem(key) ?? '')
  }
  const megabytes = objMap(bytes, (n) => n / 1024 / 1024)
  return {
    megabytes,
    total: Object.values(megabytes).reduce((sum, n) => sum + n, 0),
  }
}

export function StorageUsage() {
  const { t } = useTranslation('common')
  const [usage, setUsage] = useState<ReturnType<typeof measureStorage>>()
  useEffect(() => {
    const timer = window.setTimeout(() => setUsage(measureStorage()), 0)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <SettingsSection title={t('storage.title')} about={t('storage.info')}>
      {usage && <Usage {...usage} />}
    </SettingsSection>
  )
}

function Usage({ megabytes, total }: ReturnType<typeof measureStorage>) {
  const { t } = useTranslation('common')
  const percent = Math.min((total / MAX_LOCAL_STORAGE_MB) * 100, 100)
  const used = t('storage.used', {
    used: total.toFixed(2),
    limit: MAX_LOCAL_STORAGE_MB,
  })
  const rows = Object.entries(megabytes)
    .filter(([, size]) => size)
    .sort((a, b) => b[1] - a[1])
  return (
    <>
      {percent > WARNING_PERCENT_THRESH && (
        <Notice tone="warning">{t('storage.warning')}</Notice>
      )}
      <div className="flex flex-col gap-2">
        <p>{used}</p>
        <Progress
          value={percent}
          aria-label={t('storage.title')}
          aria-valuetext={used}
          className="bg-secondary *:bg-muted-foreground"
        />
      </div>
      {rows.length > 1 && (
        <Table className="w-auto text-[0.9375rem]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="min-w-48 pl-0 text-muted-foreground">
                {t('storage.category')}
              </TableHead>
              <TableHead className="text-right text-muted-foreground">
                {t('storage.size')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(([key, size]) => (
              <TableRow key={key} className="hover:bg-transparent">
                <TableCell className="pl-0">{t(`storage.${key}`)}</TableCell>
                <TableCell className="text-right">
                  {t('storage.row', { size: size.toFixed(2) })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  )
}

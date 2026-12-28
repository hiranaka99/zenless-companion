import { Typography } from '@mui/material'
import { Stack } from '@mui/system'
import { CardThemed, ImgIcon, SqBadge } from '@zenless-companion/common/ui'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import type { DiscSlotKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { useDiscSets } from '@zenless-companion/zzz/db-ui'
import { useTranslation } from 'react-i18next'
import { ZCard } from '../Components'
import { DiscSetTooltip } from '../GameTooltip'
import { COMPACT_CARD_HEIGHT_PX, EmptyCompactCard } from '../util'
import { DiscSetName } from './DiscTrans'

export function DiscSetCardCompact({
  discs,
}: {
  discs: Record<DiscSlotKey, ICachedDisc | undefined>
}) {
  const { t } = useTranslation('disc')
  const sets = Object.entries(useDiscSets(discs))

  return sets.length ? (
    <ZCard
      bgt="dark"
      sx={{
        width: '100%',
      }}
    >
      <Stack
        sx={{ p: 0.5, minHeight: `${COMPACT_CARD_HEIGHT_PX}px` }}
        spacing={0.5}
      >
        {sets.map(([key, count]) => (
          <DiscSetTooltip key={key} setKey={key} pieces={count}>
            <CardThemed
              bgt="light"
              sx={(theme) => ({
                minHeight: `${
                  (COMPACT_CARD_HEIGHT_PX -
                    Number.parseFloat(theme.spacing(0.5 * 4))) /
                  3
                }px`,
                display: 'flex',
                px: 0.5,
                borderRadius: '12px',
                alignItems: 'center',
                gap: 1,
              })}
            >
              <ImgIcon size={2.4} src={discDefIcon(key)} />
              <Typography
                variant="body2"
                sx={{
                  fontWeight: '900',
                  overflowWrap: 'anywhere',
                  flexGrow: 1,
                }}
              >
                <DiscSetName setKey={key} />
              </Typography>
              <SqBadge
                color="success"
                sx={{
                  // White on Toggle Green is only 3.3:1
                  color: 'common.black',
                  borderRadius: '12px',
                  px: '10px',
                  py: '5px',
                  fontWeight: '900',
                }}
              >
                {count}
              </SqBadge>
            </CardThemed>
          </DiscSetTooltip>
        ))}
      </Stack>
    </ZCard>
  ) : (
    <EmptyCompactCard placeholder={t('noActiveSets')} />
  )
}

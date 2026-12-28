import { objMap } from '@zenless-companion/common/util'
import { cached, readHakushinJSON } from '../../util'

type TooltipRawData = { Name: string; Desc: string }

export const getTooltipJSONData = cached(() =>
  objMap(
    JSON.parse(readHakushinJSON('noun.json')) as Record<string, TooltipRawData>,
    ({ Name, Desc }) => ({ name: Name, desc: Desc })
  )
)

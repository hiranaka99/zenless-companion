import '@zenless-companion/zzz/i18n/routes'
import { NotFound } from '@zenless-companion/zzz/ui/not-found'
import { agentInAddress } from '@zenless-companion/zzz/util'
import { useMatch } from 'react-router-dom'
import { Agents } from './Agents'

export default function PageCharacter() {
  const requestedKey = agentInAddress(useMatch('/characters/*')?.params['*'])
  return requestedKey === null ? (
    <NotFound agent />
  ) : (
    <Agents requestedKey={requestedKey} />
  )
}

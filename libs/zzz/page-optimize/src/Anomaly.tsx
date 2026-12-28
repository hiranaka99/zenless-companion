import { Box } from '@mui/system'
import { DocumentDisplay } from '@zenless-companion/game-opt/sheet-ui'
import {
  AnomalyTiming,
  anomalyDocuments,
} from '@zenless-companion/zzz/formula-ui'

export function AnomalySection() {
  return (
    <Box>
      {anomalyDocuments.map((doc, index) => (
        <DocumentDisplay key={index} document={doc} />
      ))}
      <AnomalyTiming />
    </Box>
  )
}

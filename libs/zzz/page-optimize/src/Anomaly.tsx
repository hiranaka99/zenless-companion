import { DocumentDisplay } from '@zenless-companion/game-opt/sheet-ui'
import {
  AnomalyTiming,
  anomalyDocuments,
} from '@zenless-companion/zzz/formula-ui'

export function AnomalySection() {
  return (
    <div className="space-y-2">
      {anomalyDocuments.map((doc, index) => (
        <DocumentDisplay key={index} document={doc} />
      ))}
      <AnomalyTiming />
    </div>
  )
}

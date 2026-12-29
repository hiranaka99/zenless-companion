import { type ComponentProps, lazy, Suspense } from 'react'

const Editor = lazy(() =>
  import('./SquadEditor.js').then(({ SquadEditor }) => ({
    default: SquadEditor,
  }))
)

export function SquadEditor(props: ComponentProps<typeof Editor>) {
  return (
    <Suspense fallback={null}>
      <Editor {...props} />
    </Suspense>
  )
}

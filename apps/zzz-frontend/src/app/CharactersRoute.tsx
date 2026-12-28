import { CharacterLoading } from '@zenless-companion/zzz/ui/character-loading'
import { Suspense } from 'react'
import { lazyPage } from './pages'

const PageCharacters = lazyPage('/characters')

export function CharactersRoute() {
  return (
    <Suspense fallback={<CharacterLoading />}>
      <PageCharacters />
    </Suspense>
  )
}

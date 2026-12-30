import { isTagField } from '@zenless-companion/game-opt/sheet-ui'
import { allCharacterKeys } from '@zenless-companion/zzz/consts'
import { listTeammateTeamBuffReads } from '@zenless-companion/zzz/formula'
import { i18n } from '@zenless-companion/zzz/i18n'
import { isValidElement } from 'react'
import { assert, expect, it } from 'vitest'
import { addSourceNames, calc } from '../formulaTestUtils'
import { charSheets, loadTeamSheets } from '../teamSheets'
import { buffParagraphs } from './buffParagraphs'
import { fieldsFromDocument } from './teamBuffDocuments'

it('points squad buffs to existing paragraphs at every skill level', async () => {
  await loadTeamSheets(allCharacterKeys, [])
  addSourceNames()
  for (const agent of allCharacterKeys) {
    const reads = listTeammateTeamBuffReads(
      calc(agent, { mindscape: 6 }),
      agent,
      6
    )
    const buffs = new Set(reads.map(({ tag }) => tag.name))
    for (const { documents } of Object.values(charSheets[agent]!)) {
      // Core Passive and Additional Ability share a section, with separate headers.
      let key = ''
      for (const doc of documents) {
        if (doc.type === 'text' && doc.header) {
          const title = doc.header.text
          assert(isValidElement<{ key18: string }>(title))
          key = title.props.key18.replace(/\.name$/, '.desc')
        }
        for (const {
          fieldRef: { name },
        } of fieldsFromDocument(doc).filter(isTagField)) {
          if (
            !name ||
            (!buffs.has(name) && !('sharedTarget' in doc && doc.sharedTarget))
          )
            continue
          const desc = i18n.getResource('en', `char_${agent}_gen`, key)
          const label = `${agent} ${key} · ${name}`
          expect(desc, label).toBeDefined()
          // Core Passive and Potential descriptions vary by level.
          for (const text of Array.isArray(desc) ? desc : [desc]) {
            if (typeof text === 'string') continue
            const paragraphs = buffParagraphs(agent, name)
            expect(paragraphs, label).toBeDefined()
            for (const index of paragraphs!)
              expect(text[index], label).toBeTruthy()
          }
        }
      }
    }
  }
}, 30000)

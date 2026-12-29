import { compactCatalog, expandCatalog } from './compactCatalog'
import { formulaCatalog } from './meta/formulaCatalog'
import { targetIndex } from './meta/targetIndex'
import { buildTargetIndex } from './targetIndex'

it('preserves every listing and dimension in a compact catalog', () => {
  const packed = compactCatalog(formulaCatalog)
  const index = JSON.parse(JSON.stringify(buildTargetIndex(packed)))
  expect(index).toEqual(targetIndex)
  expect(
    expandCatalog({ templates: packed.templates, sheets: index.sheets })
  ).toEqual(formulaCatalog)
})

it('shares a catalog template regardless of tag insertion order', () => {
  const catalog = {
    stat: {
      first: {
        sheet: 'stat',
        name: 'first',
        dims: { final: { et: 'own', qt: 'final' } },
      },
      second: {
        sheet: 'stat',
        name: 'second',
        dims: { final: { qt: 'final', et: 'own' } },
      },
    },
  } as const
  const packed = compactCatalog(catalog)
  expect(packed.templates).toHaveLength(1)
  expect(expandCatalog(packed)).toEqual(catalog)
})

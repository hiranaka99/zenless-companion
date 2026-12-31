import { notSimulated } from './notSimulated'

const actions = { visits: [{}] }

it('lists parts of a Mindscape only for builds that have it', () => {
  const vivian = (mindscape?: number) =>
    notSimulated([{ key: 'Vivian', mindscape, actions }])
  expect(vivian()).toEqual([])
  expect(vivian(5)).toEqual([])
  expect(vivian(6)).toEqual([
    { key: 'Vivian', what: ['the special Abloom of Mindscape 6'] },
  ])
})

it('names missing recordings and damage types', () => {
  expect(
    notSimulated([
      { key: 'Yidhari' },
      { key: 'NangongYu', actions },
      { key: 'Velina', actions },
    ])
  ).toEqual([
    {
      key: 'Yidhari',
      what: [
        'No recordings of this Agent',
        'Decibels from lost HP',
        'Ether Veil: Wellspring',
      ],
    },
  ])
})

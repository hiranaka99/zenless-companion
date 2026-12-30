import { notSimulated } from './notSimulated'

const actions = { visits: [{}] }

it('lists parts of a Mindscape only for builds that have it', () => {
  const norma = (mindscape?: number) =>
    notSimulated([{ key: 'Norma', mindscape, actions }])
  expect(norma()).toEqual([])
  expect(norma(5)).toEqual([])
  expect(norma(6)).toEqual([
    { key: 'Norma', what: ['the missiles of Mindscape 6'] },
  ])
})

it('names missing recordings and damage types', () => {
  expect(
    notSimulated([
      { key: 'Kafka' },
      { key: 'NangongYu', actions },
      { key: 'Lucy', actions },
    ])
  ).toEqual([
    {
      key: 'Kafka',
      what: ['No recordings of this Agent', 'Polarity Disorder damage'],
    },
    { key: 'NangongYu', what: ['Abloom damage', 'Polarity Disorder damage'] },
  ])
})

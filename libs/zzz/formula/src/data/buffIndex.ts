import type { AnyNode } from '@zenless-companion/pando/engine'
import {
  type EntryType,
  givenName,
  isSameTag,
  type Sheet,
  type Tag,
  type TagMapNodeEntries,
} from './util'

type Display = { tag: Tag; value: AnyNode; entryType?: EntryType }
type ValueKey = AnyNode | Tag['q']

function add<K>(index: Map<K, Display[]>, key: K, buff: Display) {
  const group = index.get(key)
  if (group) group.push(buff)
  else index.set(key, [buff])
}

// Equipment can copy a read with a different sheet. Other values keep
// their identity even when wrapped in a tag.
export function buffValueKey(value: AnyNode): ValueKey {
  const node = untagged(value)
  return node.op === 'read' ? node.tag['q'] : node
}

const ignored = ['et', 'sheet', 'name']
const ignoreSheet = ['sheet']
export function matchesBuff(buff: Display, tag: Tag, value: AnyNode) {
  return isSameTag(buff.tag, tag, ignored) && sameValue(buff.value, value)
}

export function indexBuffs(sheet: Sheet, entries: TagMapNodeEntries) {
  const byName = new Map<Tag['name'], Display[]>()
  const byStat = new Map<Tag['q'], Map<ValueKey, Display[]>>()
  for (const { tag, value } of entries) {
    if (tag.sheet !== sheet || tag.et !== 'display') continue
    const buff: Display = { tag, value: value as AnyNode }
    add(byName, tag.name, buff)
    let values = byStat.get(tag.q)
    if (!values) {
      values = new Map()
      byStat.set(tag.q, values)
    }
    add(values, buffValueKey(buff.value), buff)
  }
  // An explicit name can point to a different stat. Keep the first matching
  // application in sheet order, whether matched by name or by value.
  for (const { tag, value } of entries) {
    if (
      tag.sheet !== sheet ||
      tag.et === 'display' ||
      tag.qt === 'listing' ||
      tag.qt === 'stackIn' ||
      value.op === 'reread'
    )
      continue
    const name = givenName(tag, value)
    if (name)
      for (const buff of byName.get(name) ?? []) buff.entryType ??= tag.et
    for (const buff of byStat.get(tag.q)?.get(buffValueKey(value)) ?? [])
      if (buff.entryType === undefined && matchesBuff(buff, tag, value))
        buff.entryType = tag.et
  }
  return { byName, byStat }
}

/** `registerEquipment` wraps each copy of a value, or a copy of a read. */
function sameValue(a: AnyNode, b: AnyNode): boolean {
  a = untagged(a)
  b = untagged(b)
  if (a === b) return true
  return (
    a.op === 'read' &&
    b.op === 'read' &&
    a.ex === b.ex &&
    isSameTag(a.tag, b.tag, ignoreSheet)
  )
}

function untagged(node: AnyNode): AnyNode {
  while (node.op === 'tag') node = node.x[0]
  return node
}

import type { AircraftProfileChecklistScaffoldItem as Checklist } from '@/core/adapters/aircraft.schema'

export function addChecklist(lists: Checklist[]): Checklist[] {
  return [...lists, { title: '', items: [] }]
}

export function removeChecklist(lists: Checklist[], index: number): Checklist[] {
  return lists.filter((_, i) => i !== index)
}

export function renameChecklist(lists: Checklist[], index: number, title: string): Checklist[] {
  return lists.map((list, i) => (i === index ? { ...list, title } : list))
}

function withItems(lists: Checklist[], index: number, edit: (items: string[]) => string[]): Checklist[] {
  return lists.map((list, i) => (i === index ? { ...list, items: edit(list.items) } : list))
}

export function addItem(lists: Checklist[], index: number): Checklist[] {
  return withItems(lists, index, (items) => [...items, ''])
}

export function editItem(lists: Checklist[], index: number, itemIndex: number, text: string): Checklist[] {
  return withItems(lists, index, (items) => items.map((item, i) => (i === itemIndex ? text : item)))
}

export function removeItem(lists: Checklist[], index: number, itemIndex: number): Checklist[] {
  return withItems(lists, index, (items) => items.filter((_, i) => i !== itemIndex))
}

/** Swaps an item with its neighbour; out-of-range moves leave the order unchanged. */
export function moveItem(lists: Checklist[], index: number, itemIndex: number, direction: -1 | 1): Checklist[] {
  return withItems(lists, index, (items) => {
    const target = itemIndex + direction
    if (target < 0 || target >= items.length || itemIndex < 0 || itemIndex >= items.length) return items
    const next = [...items]
    ;[next[itemIndex], next[target]] = [next[target]!, next[itemIndex]!]
    return next
  })
}

export function validChecklists(lists: Checklist[]): boolean {
  return lists.every((list) => list.title.trim().length > 0)
}

/** Trims text and drops empty items so blank rows are never persisted. */
export function normalizeChecklists(lists: Checklist[]): Checklist[] {
  return lists.map((list) => ({
    title: list.title.trim(),
    items: list.items.map((item) => item.trim()).filter((item) => item.length > 0),
  }))
}

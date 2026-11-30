import { describe, expect, it } from 'vitest'
import {
  addChecklist, addItem, editItem, moveItem, normalizeChecklists, removeChecklist, removeItem, renameChecklist, validChecklists,
} from './checklist-editor'

const base = [{ title: 'Pre-flight', items: ['A', 'B', 'C'] }, { title: 'Landing', items: [] }]

describe('checklist editor model', () => {
  it('adds a blank checklist without mutating the input', () => {
    const next = addChecklist(base)
    expect(next).toHaveLength(3)
    expect(next[2]).toEqual({ title: '', items: [] })
    expect(base).toHaveLength(2)
  })
  it('renames, adds, edits and removes items', () => {
    let lists = renameChecklist(base, 1, 'Approach')
    lists = addItem(lists, 1)
    lists = editItem(lists, 1, 0, 'Flaps')
    expect(lists[1]).toEqual({ title: 'Approach', items: ['Flaps'] })
    lists = removeItem(lists, 0, 1)
    expect(lists[0]!.items).toEqual(['A', 'C'])
  })
  it('moves items up and down and ignores out-of-range moves', () => {
    expect(moveItem(base, 0, 1, -1)[0]!.items).toEqual(['B', 'A', 'C'])
    expect(moveItem(base, 0, 1, 1)[0]!.items).toEqual(['A', 'C', 'B'])
    expect(moveItem(base, 0, 0, -1)[0]!.items).toEqual(['A', 'B', 'C'])
    expect(moveItem(base, 0, 2, 1)[0]!.items).toEqual(['A', 'B', 'C'])
  })
  it('deletes a checklist', () => {
    expect(removeChecklist(base, 0)).toEqual([base[1]])
  })
  it('requires a non-empty title', () => {
    expect(validChecklists(base)).toBe(true)
    expect(validChecklists(addChecklist(base))).toBe(false)
    expect(validChecklists(renameChecklist(base, 0, '   '))).toBe(false)
  })
  it('trims text and drops empty items on normalisation', () => {
    expect(normalizeChecklists([{ title: ' T ', items: [' a ', '', '  ', 'b'] }])).toEqual([{ title: 'T', items: ['a', 'b'] }])
  })
})

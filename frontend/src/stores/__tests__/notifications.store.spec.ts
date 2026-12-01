import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useNotificationsStore } from '../notifications.store'
import type { Notification } from '@/core/domain/notification.schema'

const note = (id: string, severity: Notification['severity'] = 'WARNING'): Notification => ({ id, severity, message: id, persistent: false, dismissible: true })

describe('shared notifications store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('replaces only the recalculating module and keeps the others', () => {
    const store = useNotificationsStore()
    store.replace('massBalance', [note('A')])
    store.replace('performance', [note('P1')])
    store.replace('massBalance', [note('B')])
    expect(store.all.map(n => n.id)).toEqual(['B', 'P1'])
    store.replace('performance', [note('P2')])
    expect(store.all.map(n => n.id)).toEqual(['B', 'P2'])
  })

  it('drops resolved or invalidated notifications', () => {
    const store = useNotificationsStore()
    store.replace('fuelEnergy', [note('F')])
    store.replace('wind', [note('W')])
    store.replace('fuelEnergy', [])
    expect(store.all.map(n => n.id)).toEqual(['W'])
    store.clear('wind')
    expect(store.all).toEqual([])
  })

  it('orders by the requested modules', () => {
    const store = useNotificationsStore()
    store.replace('wind', [note('W')])
    store.replace('massBalance', [note('M')])
    expect(store.forModules(['massBalance', 'fuelEnergy', 'performance']).map(n => n.id)).toEqual(['M'])
    expect(store.forModules(['wind', 'massBalance']).map(n => n.id)).toEqual(['W', 'M'])
  })

  it('holds immutable, structured-clone-safe copies detached from the input', () => {
    const store = useNotificationsStore()
    const source = [{ ...note('A'), action: { label: 'x', event: 'e' } }]
    store.replace('massBalance', source)
    source[0]!.message = 'changed'
    const [held] = store.all
    expect(held!.message).toBe('A')
    expect(Object.isFrozen(held)).toBe(true)
    expect(Object.isFrozen(held!.action)).toBe(true)
    expect(structuredClone(store.all)).toEqual(store.all)
  })
})

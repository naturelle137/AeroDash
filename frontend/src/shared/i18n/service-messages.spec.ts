import { afterEach, describe, expect, it } from 'vitest'

import { evaluateGridDraft, emptyGridDraft, parsePastedGrid, resizeGrid } from '@/modules/aircraft/services/performance-table-entry'
import { emptyClimbDraft, evaluateClimbDraft } from '@/modules/aircraft/services/climb-table-entry'
import { pohCorrectionsSummary } from '@/modules/aircraft/services/poh-corrections-form'
import { LocalizedError, coreMessageText, errorText, textOf } from './localized'
import { useLocale } from './locale'

const german = () => useLocale().setLocale('de')
afterEach(() => useLocale().setLocale('en'))

describe('messages from services follow the chosen language', () => {
  const table = () => ({ ...resizeGrid(emptyGridDraft(), ['900'], ['0'], ['15']), dirty: true })

  it('words an invalid performance table', () => {
    useLocale().setLocale('en')
    expect(evaluateGridDraft('TakeoffRoll', table())).toEqual({ status: 'invalid', errors: ['Missing distance at mass 900 kg, pressure altitude 0 ft, temperature 15 °C.'] })
    german()
    expect(evaluateGridDraft('TakeoffRoll', table())).toEqual({ status: 'invalid', errors: ['Strecke fehlt bei Masse 900 kg, Druckhöhe 0 ft, Temperatur 15 °C.'] })
  })
  it('words table warnings with the German axis name and decimal comma', () => {
    german()
    const draft = { ...resizeGrid(emptyGridDraft(), ['900'], ['0'], ['0', '20']), cells: [[['100.5', '90']]], dirty: true }
    const result = evaluateGridDraft('TakeoffRoll', draft)
    expect(result.status === 'ok' && result.warnings[0]).toContain('Die Strecke sinkt von 100,5 auf 90 m, obwohl die Temperatur von 0 auf 20 °C steigt')
  })
  it('words an invalid climb table and climb speed', () => {
    german()
    const draft = { ...emptyClimbDraft(), sourceReference: 'synthetic', dirty: true, speed: { ...emptyClimbDraft().speed, value: 'x' }, speedDirty: true }
    const result = evaluateClimbDraft(draft)
    expect(result.table).toEqual({ status: 'invalid', errors: ['Mindestens eine Druckhöhe hinzufügen.', 'Mindestens eine Temperatur hinzufügen.'] })
    expect(result.speed).toMatchObject({ errors: [expect.stringContaining('Die Steiggeschwindigkeit muss'), expect.stringContaining('POH-Seite')] })
  })
  it('words the POH corrections summary', () => {
    const one = { takeoff: { headwind: { percent: 10, perUnits: 9, appliesTo: 'total' as const, reference: 'synthetic' } } }
    german()
    expect([pohCorrectionsSummary(undefined), pohCorrectionsSummary(one)]).toEqual(['Nicht erfasst', '1 Korrektur'])
    useLocale().setLocale('en')
    expect([pohCorrectionsSummary(undefined), pohCorrectionsSummary(one)]).toEqual(['Not entered', '1 correction'])
  })
  it('re-words a held paste error and a raised failure when the language changes', () => {
    useLocale().setLocale('en')
    const paste = parsePastedGrid('x\t0\n0\tabc')
    const failure = new LocalizedError('svc.training.noName')
    if (paste.ok) throw new Error('expected a refusal')
    expect(textOf(paste.error)).toBe('"abc" is not a plain number (distance). Use a decimal point and no thousands separator.')
    expect(errorText(failure, 'fpx.train.failed')).toBe('Enter your name first.')
    german()
    expect(textOf(paste.error)).toContain('keine einfache Zahl (Strecke)')
    expect(errorText(failure, 'fpx.train.failed')).toBe('Zuerst den eigenen Namen eingeben.')
    expect(failure.message).toBe('Enter your name first.')
  })
  it('recognises core sentences and leaves unknown text alone', () => {
    german()
    expect(coreMessageText('The file is for D-EAAA. Load that aircraft first.')).toBe('Die Datei ist für D-EAAA. Zuerst dieses Flugzeug laden.')
    expect(coreMessageText('something else')).toBe('something else')
  })
})

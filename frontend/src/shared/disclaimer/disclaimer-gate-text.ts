export type DisclaimerLanguage = 'en' | 'de'

export interface DisclaimerGateText {
  readonly title: string
  readonly lede: string
  readonly intro: readonly [before: string, strong: string, after: string]
  readonly items: ReadonlyArray<{
    readonly strong: string
    readonly rest: string
    readonly strongFirst: boolean
  }>
  readonly fullText: string
  readonly licence: string
  readonly accept: string
  readonly writeFailed: string
  readonly storageUnavailable: string
  readonly switchLabel: string
}

// German translates the English text one to one; wording follows
// docs/user-guide/README-DE.md. No claim is added or changed.
export const DISCLAIMER_GATE_TEXT: Readonly<Record<DisclaimerLanguage, DisclaimerGateText>> = {
  en: {
    title: 'AeroDash is Advisory Only',
    lede: 'NO CERTIFIED AVIATION DEVICE. USE AT YOUR OWN RISK.',
    intro: [
      'AeroDash is an open-source flight preparation aid. It is ',
      'not',
      ' certified by EASA, FAA, or any aviation authority. By continuing you confirm that you are the Pilot in Command and that you accept the following non-negotiable responsibilities:',
    ],
    items: [
      {
        strong: 'Verify every calculation',
        rest: ' (Mass & Balance, Performance, Fuel & Endurance) against the official POH / AFM for the specific airframe (by serial number) before each flight.',
        strongFirst: true,
      },
      {
        strong: 'The official handbook always takes precedence.',
        rest: ' If AeroDash and the POH disagree, the POH wins — every time.',
        strongFirst: true,
      },
      {
        strong: 'does not replace',
        rest: ' mandatory flight briefings (METAR / TAF / NOTAM) from official sources.',
        strongFirst: false,
      },
      {
        strong: '',
        rest: 'Aircraft profiles, environmental models, and algorithms may contain errors or be out of date.',
        strongFirst: true,
      },
    ],
    fullText: 'Full text:',
    licence: 'EUPL-1.2 (Articles 7–8)',
    accept: 'I am the Pilot in Command — I understand and accept',
    writeFailed:
      'Could not save your acknowledgement. Your browser refused the write — you will be re-prompted on the next launch.',
    storageUnavailable:
      'Local storage is unavailable in this browser. The acknowledgement cannot be remembered between launches and you will be re-prompted each time.',
    switchLabel: 'Language',
  },
  de: {
    title: 'AeroDash dient nur der Unterstützung',
    lede: 'KEIN ZERTIFIZIERTES LUFTFAHRTGERÄT. NUTZUNG AUF EIGENE GEFAHR.',
    intro: [
      'AeroDash ist ein quelloffenes Hilfsmittel zur Flugvorbereitung. Es ist ',
      'nicht',
      ' von der EASA, der FAA oder einer anderen Luftfahrtbehörde zertifiziert. Wenn Sie fortfahren, bestätigen Sie, dass Sie der verantwortliche Luftfahrzeugführer sind und die folgenden unabdingbaren Pflichten übernehmen:',
    ],
    items: [
      {
        strong: 'Jede Berechnung prüfen',
        rest: ' (Mass & Balance, Performance, Kraftstoff & Ausdauer): vor jedem Flug anhand des offiziellen POH / AFM des konkreten Flugzeugs (nach Seriennummer).',
        strongFirst: true,
      },
      {
        strong: 'Das offizielle Handbuch hat immer Vorrang.',
        rest: ' Weichen AeroDash und das POH voneinander ab, gilt das POH — jedes Mal.',
        strongFirst: true,
      },
      {
        strong: 'ersetzt nicht',
        rest: ' die vorgeschriebenen Flugbriefings (METAR / TAF / NOTAM) aus offiziellen Quellen.',
        strongFirst: false,
      },
      {
        strong: '',
        rest: 'Flugzeugprofile, Umgebungsmodelle und Algorithmen können Fehler enthalten oder veraltet sein.',
        strongFirst: true,
      },
    ],
    fullText: 'Vollständiger Text:',
    licence: 'EUPL-1.2 (Artikel 7–8)',
    accept: 'Ich bin der verantwortliche Luftfahrzeugführer — ich habe verstanden und akzeptiere',
    writeFailed:
      'Ihre Bestätigung konnte nicht gespeichert werden. Der Browser hat das Schreiben verweigert — beim nächsten Start werden Sie erneut gefragt.',
    storageUnavailable:
      'Der lokale Speicher ist in diesem Browser nicht verfügbar. Die Bestätigung kann nicht zwischen Starts gespeichert werden; Sie werden jedes Mal erneut gefragt.',
    switchLabel: 'Sprache',
  },
}

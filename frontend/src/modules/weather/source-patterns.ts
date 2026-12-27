// The stored form of retrieved sources. A leaf module: the store, the marks and the translation all read it.
export const TAF_SOURCE = /^TAF (?<station>\S+) via wxdecoder\.com, issued (?<issued>\S+), valid (?<from>\S+) to (?<to>\S+), forecast for (?<time>[^\s,]+)(?:, group (?<group>[^;]+))?(?:; applicable winds (?<winds>[^;]+))?$/
export const METAR_SOURCE = /^METAR (?<station>\S+) via wxdecoder\.com, observed (?<time>\S+)$/
const OTHER_STATION = [/^NWS forecast via wxdecoder\.com for (.+?), valid /, /^Open-Meteo (?:DWD ICON forecast|model forecast) for (.+?) \(requested /]

/** The station or place a retrieved value was taken for; null for pilot entries. */
export function retrievedStation(source: string): string | null {
  const report = TAF_SOURCE.exec(source) ?? METAR_SOURCE.exec(source)
  if (report) return report.groups!.station!
  for (const pattern of OTHER_STATION) {
    const match = pattern.exec(source)
    if (match) return match[1]!.toUpperCase()
  }
  return null
}

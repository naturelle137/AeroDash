import { shell } from './messages/shell'
import { home } from './messages/home'
import { massBalance } from './messages/mass-balance'
import { massBalanceParts } from './messages/mass-balance-parts'
import { performance } from './messages/performance'
import { fuel } from './messages/fuel'
import { weather } from './messages/weather'
import { airport } from './messages/airport'
import { notifications } from './messages/notifications'
import { flightPrepExtras } from './messages/flight-prep-extras'
import { aircraftWizard } from './messages/wizard'
import { aircraftTables } from './messages/perftables'
import { aircraftFleet } from './messages/fleet'
import { briefingPack } from './messages/briefing-pack'
import { pages } from './messages/pages'
import { syncArea } from './messages/sync'
import { services } from './messages/services'
import { dataFile } from './messages/data-file'

/** Every area's messages; keys are namespaced `area.name` and unique across areas. */
export const AREAS = { shell, home, massBalance, massBalanceParts, performance, fuel, weather, airport, notifications, flightPrepExtras, aircraftWizard, aircraftTables, aircraftFleet, briefingPack, pages, syncArea, services, dataFile } as const

type AreaKeys<A> = A extends { en: infer E } ? keyof E & string : never

export type MessageKey = AreaKeys<(typeof AREAS)[keyof typeof AREAS]>
export type MessageParams = Readonly<Record<string, string | number>>

function merge(lang: 'en' | 'de'): Readonly<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const area of Object.values(AREAS)) Object.assign(out, area[lang])
  return out
}

export const CATALOGUE: Readonly<Record<'en' | 'de', Readonly<Record<string, string>>>> = {
  en: merge('en'),
  de: merge('de'),
}

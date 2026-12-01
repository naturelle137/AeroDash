export type Locale = 'en' | 'de'

export interface InfoTerm {
  label: string
  explanation: string
}

// Generic definitions only: no aircraft values, no operational advice.
export const INFO_TERMS = {
  qnh: {
    en: { label: 'QNH', explanation: 'The aerodrome pressure setting, reduced to mean sea level using the standard atmosphere. With it set on the altimeter, the altimeter reads altitude above mean sea level.' },
    de: { label: 'QNH', explanation: 'Die auf Meereshöhe umgerechnete Luftdruckeinstellung eines Flugplatzes (Standardatmosphäre). Am Höhenmesser eingestellt, zeigt dieser die Höhe über dem Meeresspiegel an.' },
  },
  pressureAltitude: {
    en: { label: 'Pressure altitude', explanation: 'The altitude in the standard atmosphere that corresponds to the measured pressure, i.e. the altimeter reading with 1013.25 hPa set.' },
    de: { label: 'Druckhöhe', explanation: 'Die Höhe in der Standardatmosphäre, die dem gemessenen Luftdruck entspricht, also die Anzeige des Höhenmessers bei eingestellten 1013,25 hPa.' },
  },
  safetyFactor: {
    en: { label: 'Safety factor', explanation: 'A multiplier applied to a calculated distance to add margin. A value of 1.00 adds no margin.' },
    de: { label: 'Sicherheitsfaktor', explanation: 'Ein Multiplikator auf eine berechnete Strecke, der einen Puffer hinzufügt. Ein Wert von 1,00 fügt keinen Puffer hinzu.' },
  },
  distanceBasis: {
    en: { label: 'Ground roll vs. 50 ft distance', explanation: 'Ground roll is the distance on the runway from brake release to lift-off (take-off) or from touchdown to standstill (landing). The 50 ft distance is the total distance until the aircraft passes a 50 ft height above the runway (take-off) or from passing 50 ft until standstill (landing).' },
    de: { label: 'Rollstrecke vs. 50-ft-Strecke', explanation: 'Die Rollstrecke ist die Strecke auf der Bahn vom Bremslösen bis zum Abheben (Start) bzw. vom Aufsetzen bis zum Stillstand (Landung). Die 50-ft-Strecke ist die gesamte Strecke bis zum Erreichen von 50 ft Höhe über der Bahn (Start) bzw. vom Überfliegen von 50 ft bis zum Stillstand (Landung).' },
  },
  unverified: {
    en: { label: 'Unverified', explanation: 'The value or its source has not been checked and confirmed by the pilot. It is shown as entered and is not validated data.' },
    de: { label: 'Ungeprüft', explanation: 'Der Wert oder seine Quelle wurde vom Piloten nicht geprüft und bestätigt. Er wird wie eingegeben angezeigt und ist kein validierter Datensatz.' },
  },
  usableFuel: {
    en: { label: 'Usable and unusable fuel', explanation: 'Usable fuel is the fuel available for the engine under specified conditions. Unusable fuel is the quantity that cannot be used reliably and is excluded from the usable amount.' },
    de: { label: 'Ausfliegbarer und nicht ausfliegbarer Kraftstoff', explanation: 'Ausfliegbarer Kraftstoff steht dem Triebwerk unter festgelegten Bedingungen zur Verfügung. Nicht ausfliegbarer Kraftstoff kann nicht zuverlässig genutzt werden und ist nicht in der ausfliegbaren Menge enthalten.' },
  },
  reserveFuel: {
    en: { label: 'Reserve fuel', explanation: 'Reserve fuel is fuel planned to remain available beyond the trip fuel. The pilot must choose an appropriate reserve.' },
    de: { label: 'Reservekraftstoff', explanation: 'Reservekraftstoff ist Kraftstoff, der über den Streckenverbrauch hinaus verfügbar bleiben soll. Die Pilotin oder der Pilot muss eine geeignete Reserve wählen.' },
  },
  takeoffMass: {
    en: { label: 'Takeoff Mass', explanation: 'Takeoff mass is the aircraft mass at takeoff. Ramp mass is the mass before taxi and other ground fuel use.' },
    de: { label: 'Startmasse', explanation: 'Die Startmasse ist die Masse beim Start. Die Rollmasse ist die Masse vor dem Rollen und sonstigem Kraftstoffverbrauch am Boden.' },
  },
  zeroFuelMass: {
    en: { label: 'Zero Fuel Mass', explanation: 'Zero fuel mass (ZFM) is the aircraft mass excluding usable fuel; unusable fuel remains included.' },
    de: { label: 'Nullkraftstoffmasse', explanation: 'Die Nullkraftstoffmasse (ZFM) ist die Flugzeugmasse ohne ausfliegbaren Kraftstoff; nicht ausfliegbarer Kraftstoff bleibt enthalten.' },
  },
  centerOfGravity: {
    en: { label: 'Center of gravity', explanation: 'The center of gravity (CG) is the balance point. Its arm is the distance from the reference datum; moment is mass multiplied by arm. Mean aerodynamic chord (MAC) is a reference wing chord sometimes used to express CG as a percentage.' },
    de: { label: 'Schwerpunkt', explanation: 'Der Schwerpunkt (CG) ist der Gleichgewichtspunkt. Sein Hebelarm ist der Abstand von der Bezugsebene (Datum); das Moment ist Masse mal Hebelarm. Die mittlere aerodynamische Flügeltiefe (MAC) ist eine Bezugsflügeltiefe, auf die sich eine Schwerpunktangabe in Prozent beziehen kann.' },
  },
  fuelPlan: {
    en: { label: 'Fuel planning', explanation: 'Choose a direct trip fuel mass or calculate it from the entered average consumption and flight time. The reserve is chosen separately.' },
    de: { label: 'Kraftstoffplanung', explanation: 'Die Streckenkraftstoffmasse direkt eingeben oder aus durchschnittlichem Verbrauch und Flugdauer berechnen. Die Reserve wird separat gewählt.' },
  },
  burnSequence: {
    en: { label: 'Burn sequence', explanation: 'The selected sequence specifies the order in which tanks are depleted for the arrival center-of-gravity estimate.' },
    de: { label: 'Verbrauchsreihenfolge', explanation: 'Die gewählte Reihenfolge bestimmt für die Schwerpunktabschätzung bei Ankunft, in welcher Folge Tanks geleert werden.' },
  },
  fuelBudget: {
    en: { label: 'Fuel budget', explanation: 'Endurance is usable fuel divided by the entered consumption. Trip and reserve fuel use their entered durations; the margin subtracts both from usable fuel. A negative margin is shown as a shortfall.' },
    de: { label: 'Kraftstoffbilanz', explanation: 'Die Flugdauer ergibt sich aus ausfliegbarem Kraftstoff geteilt durch den eingegebenen Verbrauch. Strecken- und Reservekraftstoff verwenden die eingegebenen Zeiten; der Rest zieht beide vom ausfliegbaren Kraftstoff ab. Ein negativer Rest erscheint als Fehlmenge.' },
  },
  arrivalEstimate: {
    en: { label: 'Arrival estimate', explanation: 'Arrival mass and fuel subtract trip fuel from the takeoff state. Arrival CG also depends on tank geometry and the selected burn sequence.' },
    de: { label: 'Ankunftsschätzung', explanation: 'Ankunftsmasse und Kraftstoff ergeben sich aus dem Startzustand abzüglich Streckenverbrauch. Der Ankunftsschwerpunkt hängt zusätzlich von Tankgeometrie und Verbrauchsreihenfolge ab.' },
  },
  energyBudget: {
    en: { label: 'Energy budget', explanation: 'Enter available energy, average power and trip duration. The pilot-added reserve is separate from the aircraft reserve floor. Estimates assume constant power.' },
    de: { label: 'Energiebilanz', explanation: 'Verfügbare Energie, durchschnittliche Leistung und Flugdauer eingeben. Die zusätzlich gewählte Reserve ist vom Mindestenergievorrat des Flugzeugs getrennt. Die Schätzung setzt konstante Leistung voraus.' },
  },
  energyResults: {
    en: { label: 'Energy results', explanation: 'Time to depletion uses available energy and average power; time above reserve stops at the profile reserve floor. Trip and added reserve energy use their entered durations. Differences compare remaining energy with that floor.' },
    de: { label: 'Energieergebnisse', explanation: 'Die Zeit bis zur Entladung verwendet verfügbare Energie und durchschnittliche Leistung; die Zeit über Reserve endet beim Mindestenergievorrat des Profils. Strecken- und Zusatzreserveenergie verwenden die eingegebenen Zeiten. Differenzen vergleichen verbleibende Energie mit diesem Mindestwert.' },
  },
  loadingStation: {
    en: { label: 'Loading station', explanation: 'Enter the load at this station in the displayed unit, including any unusable fuel for a fuel tank. The aircraft profile supplies its position and limits.' },
    de: { label: 'Beladungsstation', explanation: 'Die Beladung dieser Station in der angezeigten Einheit eingeben; bei Tanks einschließlich nicht ausfliegbarem Kraftstoff. Das Flugzeugprofil liefert Position und Grenzen.' },
  },
  landingCg: {
    en: { label: 'Landing center of gravity', explanation: 'This mass-and-balance landing point assumes all usable fuel is burned. It is distinct from the estimated trip arrival CG.' },
    de: { label: 'Landeschwerpunkt', explanation: 'Dieser Landepunkt der Massen- und Schwerpunktberechnung setzt voraus, dass der gesamte ausfliegbare Kraftstoff verbraucht wird. Er unterscheidet sich vom geschätzten Schwerpunkt bei Ankunft.' },
  },
  windComponents: {
    en: { label: 'Wind components', explanation: 'Headwind and tailwind act along the runway; crosswind acts across it. Wind direction and runway heading each need a declared reference (true or magnetic); differing references are converted only with the variation you enter.' },
    de: { label: 'Windkomponenten', explanation: 'Gegen- und Rückenwind wirken längs der Bahn, Seitenwind quer dazu. Für Windrichtung und Bahnrichtung jeweils den Bezug (rechtweisend oder missweisend) angeben; abweichende Bezüge werden nur mit der von Ihnen eingegebenen Missweisung umgerechnet.' },
  },
  performanceCorrections: {
    en: { label: 'Performance corrections', explanation: 'A multiplier scales a distance; an additive correction changes it by the entered metres. Use the aircraft manual for applicable wind, surface and slope corrections and their order. Entered source and applicability are not verified.' },
    de: { label: 'Leistungskorrekturen', explanation: 'Ein Multiplikator skaliert eine Strecke; eine additive Korrektur verändert sie um die eingegebenen Meter. Anwendbare Wind-, Oberflächen- und Neigungskorrekturen sowie deren Reihenfolge dem Flughandbuch entnehmen. Eingegebene Quelle und Anwendbarkeit werden nicht geprüft.' },
  },
  obstacle: {
    en: { label: 'Obstacle geometry', explanation: 'Enter obstacle height above the runway and horizontal distance. The geometric gradient does not check obstacle clearance.' },
    de: { label: 'Hindernisgeometrie', explanation: 'Hindernishöhe über der Bahn und horizontalen Abstand eingeben. Die geometrische Steigung prüft keine Hindernisfreiheit.' },
  },
  consumption: {
    en: { label: 'Average consumption', explanation: 'The planned fuel used per hour in kg, lb, L or US gal. Litres and US gallons use the fuel density and are unavailable if it is unknown or differs between tanks. The calculation assumes this rate remains constant throughout the trip.' },
    de: { label: 'Durchschnittsverbrauch', explanation: 'Der geplante Kraftstoffverbrauch pro Stunde in kg, lb, L oder US gal. Liter und US-Gallonen nutzen die Kraftstoffdichte und sind nicht verfügbar, wenn sie unbekannt ist oder zwischen Tanks abweicht. Die Berechnung setzt diesen Verbrauch für den gesamten Flug als konstant voraus.' },
  },
  flightDuration: {
    en: { label: 'Flight duration', explanation: 'The planned time in flight used to estimate trip fuel or energy.' },
    de: { label: 'Flugdauer', explanation: 'Die geplante Flugzeit zur Schätzung des Kraftstoff- oder Energiebedarfs.' },
  },
  reserveDuration: {
    en: { label: 'Reserve duration', explanation: 'Additional time selected by the pilot to calculate a reserve budget; no regulatory minimum is supplied.' },
    de: { label: 'Reservedauer', explanation: 'Zusätzliche, vom Piloten gewählte Zeit zur Berechnung einer Reserve; ein vorgeschriebenes Minimum wird nicht vorgegeben.' },
  },
  availableEnergy: {
    en: { label: 'Available energy', explanation: 'Current energy available for the calculation, entered by the pilot in kilowatt-hours.' },
    de: { label: 'Verfügbare Energie', explanation: 'Aktuell für die Berechnung verfügbare Energie, vom Piloten in Kilowattstunden eingegeben.' },
  },
  averagePower: {
    en: { label: 'Average power', explanation: 'The planned average electrical consumption in kilowatts; the estimate assumes constant power.' },
    de: { label: 'Durchschnittliche Leistung', explanation: 'Der geplante durchschnittliche elektrische Verbrauch in Kilowatt; die Schätzung setzt eine konstante Leistung voraus.' },
  },
  tripFuel: {
    en: { label: 'Trip fuel', explanation: 'The fuel expected to be consumed on the trip (kg, lb, L or US gal), excluding the separately planned reserve.' },
    de: { label: 'Streckenkraftstoff', explanation: 'Der auf der Strecke voraussichtlich verbrauchte Kraftstoff (kg, lb, L oder US gal) ohne die separat geplante Reserve.' },
  },
  temperature: {
    en: { label: 'Temperature', explanation: 'Outside air temperature used to look up performance for the selected conditions. Check the source and units.' },
    de: { label: 'Temperatur', explanation: 'Außenlufttemperatur für die Leistungsabfrage unter den gewählten Bedingungen. Quelle und Einheit prüfen.' },
  },
  fieldElevation: {
    en: { label: 'Field elevation', explanation: 'Elevation of the aerodrome above mean sea level, used with QNH to estimate pressure altitude.' },
    de: { label: 'Flugplatzhöhe', explanation: 'Höhe des Flugplatzes über dem Meeresspiegel, die zusammen mit dem QNH zur Schätzung der Druckhöhe verwendet wird.' },
  },
  runwayHeading: {
    en: { label: 'Runway heading', explanation: 'The direction of the runway in use. Declare whether it is true or magnetic. Retrieved METAR, TAF and model wind is true; with a magnetic heading, enter the magnetic variation yourself.' },
    de: { label: 'Bahnrichtung', explanation: 'Die Richtung der verwendeten Piste. Angeben, ob rechtweisend oder missweisend. Abgerufener METAR-, TAF- und Modellwind ist rechtweisend; bei missweisender Bahnrichtung die Missweisung selbst eingeben.' },
  },
  windDirection: {
    en: { label: 'Wind direction', explanation: 'The direction from which the wind blows, relative to true north for retrieved METAR, TAF and model wind; for manual wind, declare true or magnetic.' },
    de: { label: 'Windrichtung', explanation: 'Die Richtung, aus der der Wind kommt; bei abgerufenem METAR-, TAF- und Modellwind rechtweisend; bei manuellem Wind rechtweisend oder missweisend angeben.' },
  },
  windSpeed: {
    en: { label: 'Wind speed and gust', explanation: 'Enter the wind speed and, if known, the gust speed in the selected unit. Gust components are assessed separately.' },
    de: { label: 'Windgeschwindigkeit und Böen', explanation: 'Windgeschwindigkeit und, falls bekannt, Böengeschwindigkeit in der gewählten Einheit eingeben. Böenkomponenten werden getrennt betrachtet.' },
  },
  lookupMasses: {
    en: { label: 'Performance lookup masses', explanation: 'Takeoff mass comes from the current mass-and-balance result and is used for takeoff roll (TOR) and distance (TOD). Landing roll (LR) and distance (LD) use the estimated trip-arrival mass, not the all-usable-fuel-burned endpoint.' },
    de: { label: 'Massen für die Leistungsabfrage', explanation: 'Die Startmasse stammt aus der aktuellen Massen- und Schwerpunktberechnung und wird für Startrollstrecke (TOR) und Startstrecke (TOD) verwendet. Landerollstrecke (LR) und Landestrecke (LD) verwenden die geschätzte Ankunftsmasse, nicht den Endpunkt nach Verbrauch des gesamten ausfliegbaren Kraftstoffs.' },
  },
  contributeDefect: {
    en: { label: 'Report a defect', explanation: 'Use this when AeroDash shows a wrong number, a button does nothing, the app crashes, or something looks broken. We use these reports to fix problems.' },
    de: { label: 'Fehler melden', explanation: 'Nutze dies, wenn AeroDash eine falsche Zahl anzeigt, eine Schaltfläche nichts bewirkt, die App abstürzt oder etwas defekt aussieht. Mit diesen Meldungen beheben wir Probleme.' },
  },
  contributeFeature: {
    en: { label: 'Request a feature', explanation: "Use this when you have an idea for something AeroDash could do but currently doesn't — a new calculation, a new layout, support for a new aircraft, an extra option." },
    de: { label: 'Funktion vorschlagen', explanation: 'Nutze dies, wenn du eine Idee für etwas hast, das AeroDash noch nicht kann – eine neue Berechnung, ein neues Layout, Unterstützung für ein neues Flugzeug oder eine zusätzliche Option.' },
  },
  contributeSecurity: {
    en: { label: 'Report a security vulnerability', explanation: 'Use this when you think someone could misuse AeroDash to harm a pilot, steal data, or bypass a safety check. Security reports are handled privately on GitHub — they are not visible in the public issue list.' },
    de: { label: 'Sicherheitslücke melden', explanation: 'Nutze dies, wenn du glaubst, dass jemand AeroDash missbrauchen könnte, um Piloten zu schaden, Daten zu stehlen oder eine Sicherheitsprüfung zu umgehen. Sicherheitsmeldungen werden auf GitHub privat bearbeitet und erscheinen nicht in der öffentlichen Issue-Liste.' },
  },
} as const satisfies Record<string, Record<Locale, InfoTerm>>

export type InfoTermId = keyof typeof INFO_TERMS

/**
 * Browser language wins: index.html ships a static lang="en" that is not a user choice.
 * The document language is only a fallback when the browser reports none.
 */
export function currentLocale(): Locale {
  const lang = (typeof navigator !== 'undefined' ? navigator.language : '') || (typeof document !== 'undefined' ? document.documentElement.lang : '')
  return lang.toLowerCase().startsWith('de') ? 'de' : 'en'
}

export function infoTerm(id: InfoTermId, locale: Locale = currentLocale()): InfoTerm {
  return INFO_TERMS[id][locale]
}

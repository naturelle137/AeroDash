export type Locale = 'en' | 'de'

export interface InfoTerm {
  label: string
  explanation: string
}

// Generic definitions only: no aircraft values, no operational advice.
export const INFO_TERMS = {
  unverifiedExport: {
    en: { label: 'Unverified data', explanation: 'Unverified data can include a non-fresh aircraft profile, weather, fuel or energy entries, imported loading, pilot-typed corrections and runway entries. Acknowledging allows this action only; the entries stay unverified. Verify the profile through sign-off, copied weather with its verify checkboxes, and a saved manual runway declaration against its source or with Mark all as Verified. Some entries have no verification control.' },
    de: { label: 'Nicht verifizierte Daten', explanation: 'Nicht verifizierte Daten können ein nicht aktuelles Flugzeugprofil, Wetter-, Kraftstoff- oder Energieeingaben, importierte Beladung, eingegebene Korrekturen und Bahneingaben umfassen. Die Bestätigung erlaubt nur diese Aktion; die Einträge bleiben unverifiziert. Das Profil durch die Profilbestätigung, übernommene Wetterwerte mit ihren Prüffeldern und eine gespeicherte manuelle Bahndeklaration anhand ihrer Quelle oder mit „Mark all as Verified“ verifizieren. Einige Einträge haben keine Prüfmöglichkeit.' },
  },
  performanceProfile: {
    en: { label: 'Aircraft profile', explanation: 'Select the saved aircraft profile whose POH/AFM tables feed the lookup. The lookup uses a snapshot of that profile. A draft profile must be reviewed and verified in Fleet before computation.' },
    de: { label: 'Flugzeugprofil', explanation: 'Das gespeicherte Flugzeugprofil wählen, dessen POH/AFM-Tabellen in die Abfrage eingehen. Die Abfrage nutzt einen Snapshot dieses Profils. Ein Entwurfsprofil muss vor der Berechnung in der Flotte geprüft und verifiziert werden.' },
  },
  lookupMass: {
    en: { label: 'Lookup mass', explanation: 'Enter one aircraft mass in kg. The same mass is used for the takeoff and the landing tables. Check it against your loading and the POH/AFM.' },
    de: { label: 'Abfragemasse', explanation: 'Eine Flugzeugmasse in kg eingeben. Dieselbe Masse wird für die Start- und die Landetabellen verwendet. Sie anhand der Beladung und des POH/AFM prüfen.' },
  },
  tableRanges: {
    en: { label: 'Supported table ranges', explanation: 'These are the mass, pressure altitude and temperature ranges covered by the profile tables. Inside the ranges the lookup interpolates. Slightly beyond the upper end (worse conditions) it may extrapolate by a small fixed limit with a distance penalty; this is flagged and needs your acknowledgement. Below the lower end it never gives a benefit and uses the table minimum. Further out, the lookup is blocked.' },
    de: { label: 'Unterstützte Tabellenbereiche', explanation: 'Dies sind die Bereiche für Masse, Druckhöhe und Temperatur, die die Profiltabellen abdecken. Innerhalb der Bereiche wird interpoliert. Knapp oberhalb des oberen Endes (schlechtere Bedingungen) kann mit einer kleinen festen Grenze und einem Streckenzuschlag extrapoliert werden; das wird gekennzeichnet und muss von Ihnen bestätigt werden. Unterhalb des unteren Endes gibt es nie einen Vorteil, es gilt das Tabellenminimum. Weiter außerhalb wird die Abfrage blockiert.' },
  },
  weatherVerify: {
    en: { label: 'Weather verification', explanation: 'Tick the box once you have checked the entered value yourself against your weather source. It is your own check and does not validate the source or the data.' },
    de: { label: 'Wetterprüfung', explanation: 'Das Kästchen setzen, sobald der eingegebene Wert selbst mit der Wetterquelle abgeglichen wurde. Es ist die eigene Prüfung und bestätigt weder die Quelle noch die Daten.' },
  },
  pohMassUnit: {
    en: { label: 'POH mass unit', explanation: 'Select the mass unit used in the POH/AFM weight and balance section. Changing the unit does not convert entered numbers; check them against the source.' },
    de: { label: 'POH-Masseneinheit', explanation: 'Die Masseneinheit aus dem Abschnitt Masse und Schwerpunkt des POH/AFM wählen. Ein Einheitenwechsel rechnet eingegebene Zahlen nicht um; diese anhand der Quelle prüfen.' },
  },
  pohArmUnit: {
    en: { label: 'POH arm unit', explanation: 'Select the arm and CG length unit used in the POH/AFM weight and balance section. Changing the unit does not convert entered numbers; check them against the source.' },
    de: { label: 'POH-Hebelarmeinheit', explanation: 'Die Längeneinheit für Hebelarme und Schwerpunkt aus dem Abschnitt Masse und Schwerpunkt des POH/AFM wählen. Ein Einheitenwechsel rechnet eingegebene Zahlen nicht um; diese anhand der Quelle prüfen.' },
  },
  referenceDatum: {
    en: { label: 'Reference datum', explanation: 'The reference datum is the reference plane from which arms are measured. Copy its description and location from the POH/AFM or weighing report.' },
    de: { label: 'Bezugsebene', explanation: 'Die Bezugsebene ist die Ebene, von der aus Hebelarme gemessen werden. Beschreibung und Lage aus dem POH/AFM oder Wägebericht übernehmen.' },
  },
  stationArm: {
    en: { label: 'Station arm', explanation: 'The station arm is its distance from the reference datum. Copy the signed arm or applicable lookup data from the POH/AFM.' },
    de: { label: 'Stationshebelarm', explanation: 'Der Stationshebelarm ist der Abstand von der Bezugsebene. Den Hebelarm mit Vorzeichen oder die zugehörigen Tabellenwerte aus dem POH/AFM übernehmen.' },
  },
  stationUnit: {
    en: { label: 'Station unit', explanation: 'Select the mass or fuel volume unit used for this station in the POH/AFM or tank source. Changing it does not convert entered quantities.' },
    de: { label: 'Stationseinheit', explanation: 'Die für diese Station im POH/AFM oder in der Tankquelle verwendete Masse- oder Kraftstoffvolumeneinheit wählen. Ein Wechsel rechnet eingegebene Mengen nicht um.' },
  },
  passengerWeight: {
    en: { label: 'Passenger standard weight', explanation: 'This is a reusable passenger weight, not a measured load. Choose an appropriate weight and check the POH/AFM; existing loads do not change.' },
    de: { label: 'Passagierstandardgewicht', explanation: 'Dies ist ein wiederverwendbares Passagiergewicht und keine gemessene Beladung. Ein geeignetes Gewicht wählen und das POH/AFM prüfen; bestehende Beladungen ändern sich nicht.' },
  },
  profileSignoff: {
    en: { label: 'Profile sign-off', explanation: 'Sign-off records who checked the profile, the POH/AFM revision and the date. Compare the profile with the aircraft documentation and weighing report before signing.' },
    de: { label: 'Profilbestätigung', explanation: 'Die Bestätigung erfasst, wer das Profil geprüft hat, die POH/AFM-Revision und das Datum. Vor der Bestätigung das Profil mit den Flugzeugunterlagen und dem Wägebericht vergleichen.' },
  },
  fleetTablePhase: {
    en: { label: 'Flight phase', explanation: 'TOR means takeoff roll, TOD takeoff distance over the obstacle, LR landing roll and LD landing distance over the obstacle. Check the table conditions and obstacle definition against the POH/AFM.' },
    de: { label: 'Flugphase', explanation: 'TOR bezeichnet die Startrollstrecke, TOD die Startstrecke über das Hindernis, LR die Landerollstrecke und LD die Landestrecke über das Hindernis. Tabellenbedingungen und Hindernisdefinition mit dem POH/AFM vergleichen.' },
  },
  fleetTablePoints: {
    en: { label: 'Source and normalized points', explanation: 'Source points are the imported values as supplied. Normalized points are converted copies used by the lookup; the original values remain unchanged. Compare the source points with the POH/AFM.' },
    de: { label: 'Quell- und normalisierte Punkte', explanation: 'Quellpunkte sind die importierten Werte wie angegeben. Normalisierte Punkte sind umgerechnete Kopien für die Abfrage; die Originalwerte bleiben unverändert. Die Quellpunkte mit dem POH/AFM vergleichen.' },
  },
  fleetTableUnits: {
    en: { label: 'Performance source units', explanation: 'Each table declares source units separately for aircraft mass, pressure altitude, outside air temperature and the resulting takeoff or landing distance. These units are independent of mass and balance units. Compare each axis with the POH/AFM.' },
    de: { label: 'Einheiten der Leistungsquelle', explanation: 'Jede Tabelle deklariert Quelleinheiten getrennt für Flugzeugmasse, Druckhöhe, Außenlufttemperatur und die resultierende Start- oder Landestrecke. Diese Einheiten sind unabhängig von denen für Masse und Schwerpunkt. Jede Achse mit dem POH/AFM vergleichen.' },
  },
  fleetTableUnavailable: {
    en: { label: 'Lookup unavailable', explanation: 'The source units or values could not be normalized, so this table cannot be used for lookup. Check the imported table and units against the POH/AFM and correct the source file before importing again.' },
    de: { label: 'Abfrage nicht verfügbar', explanation: 'Die Quelleinheiten oder Werte konnten nicht normalisiert werden; diese Tabelle kann daher nicht abgefragt werden. Die importierte Tabelle und Einheiten mit dem POH/AFM vergleichen und die Quelldatei vor einem erneuten Import korrigieren.' },
  },
  asda: {
    en: { label: 'ASDA', explanation: 'Accelerate-stop distance available is the declared distance for accelerating and stopping after an abandoned takeoff. AeroDash stores the declared value but does not calculate or compare accelerate-stop distance.' },
    de: { label: 'ASDA', explanation: 'Die verfügbare Startabbruchstrecke ist die veröffentlichte Strecke zum Beschleunigen und Anhalten nach einem Startabbruch. AeroDash speichert den eingegebenen Wert, berechnet oder vergleicht aber keine Startabbruchstrecke.' },
  },
  runwaySource: {
    en: { label: 'Runway source', explanation: 'Copy declared distances, elevation and the current surface condition from official sources (AIP/aerodrome chart, NOTAM). No airport database or online lookup is used.' },
    de: { label: 'Quelle der Bahndaten', explanation: 'Verfügbare Strecken, Flugplatzhöhe und aktuellen Bahnzustand aus amtlichen Quellen (AIP/Flugplatzkarte, NOTAM) übernehmen. Es wird weder eine Flugplatzdatenbank noch eine Online-Abfrage verwendet.' },
  },
  runwayFieldElevation: {
    en: { label: 'Field elevation', explanation: 'Elevation above mean sea level; values below sea level are allowed. It is not pressure altitude and is not used for the table lookup.' },
    de: { label: 'Flugplatzhöhe', explanation: 'Höhe über dem mittleren Meeresspiegel; Werte unter dem Meeresspiegel sind zulässig. Sie ist nicht die Druckhöhe und wird nicht für die Tabellenablesung verwendet.' },
  },
  pressureAltitudeEntry: {
    en: { label: 'Pressure altitude', explanation: 'Pressure altitude is the altitude in the standard atmosphere corresponding to the pressure at the location. Enter it in ft or m directly, or derive it from QNH and field elevation. QNH is the aerodrome pressure setting reduced to mean sea level. Enter the current setting for this aerodrome in hPa or inHg, with field elevation in ft or m.' },
    de: { label: 'Druckhöhe', explanation: 'Die Druckhöhe ist die Höhe in der Standardatmosphäre, die dem Luftdruck am Ort entspricht. Direkt in ft oder m eingeben oder aus QNH und Flugplatzhöhe herleiten. Das QNH ist der auf mittleren Meeresspiegel reduzierte Luftdruckwert des Flugplatzes. Den aktuellen Wert für diesen Flugplatz in hPa oder inHg und die Flugplatzhöhe in ft oder m eingeben.' },
  },
  // One list item per line.
  fuelPlanning: {
    en: { label: 'Fuel planning', explanation: [
      'Consumption is assumed constant. Choose your own reserve; no regulatory minimum is supplied.',
      'Inputs are saved locally per aircraft.',
      'Endurance = usable kg ÷ kg/h × 60. Required fuel = (trip min + reserve min) ÷ 60 × kg/h. Margin = usable − required kg.',
      'Arrival mass = takeoff mass − trip fuel; reserve stays on board. Separate from the M&B all-usable-burned landing point.',
      'Arrival CG supports fixed-arm and lookup tanks. Multiple tanks need a complete named burn sequence. A lookup table must ascend from zero and cover the load.',
      'Does not determine operational or landing suitability.',
    ].join('\n') },
    de: { label: 'Kraftstoffplanung', explanation: [
      'Der Verbrauch wird als konstant angenommen. Die Reserve selbst wählen; ein vorgeschriebenes Minimum wird nicht vorgegeben.',
      'Eingaben werden je Flugzeug lokal gespeichert.',
      'Höchstflugdauer = ausfliegbare kg ÷ kg/h × 60. Erforderlicher Kraftstoff = (Flugzeit in min + Reserve in min) ÷ 60 × kg/h. Spielraum = ausfliegbare − erforderliche kg.',
      'Ankunftsmasse = Startmasse − Streckenkraftstoff; die Reserve bleibt an Bord. Getrennt vom Landepunkt der M&B-Rechnung, bei dem der gesamte ausfliegbare Kraftstoff verbraucht ist.',
      'Der Schwerpunkt bei Ankunft wird für Tanks mit festem Hebelarm und mit Wertetabelle unterstützt. Mehrere Tanks erfordern eine vollständige, benannte Verbrauchsreihenfolge. Eine Wertetabelle muss bei null beginnen, aufsteigen und die Beladung abdecken.',
      'Die Eignung für Betrieb oder Landung wird nicht beurteilt.',
    ].join('\n') },
  },
  fuelPlanningDirect: {
    en: { label: 'Fuel planning', explanation: [
      'Trip fuel is the mass you expect to burn; no duration, consumption or reserve is calculated.',
      'Inputs are saved locally per aircraft.',
      'Arrival mass = takeoff mass − trip fuel; reserve stays on board. Separate from the M&B all-usable-burned landing point.',
      'Arrival CG supports fixed-arm and lookup tanks. Multiple tanks need a complete named burn sequence. A lookup table must ascend from zero and cover the load.',
      'Does not determine operational or landing suitability.',
    ].join('\n') },
    de: { label: 'Kraftstoffplanung', explanation: [
      'Der Streckenkraftstoff ist die Masse, deren Verbrauch erwartet wird; Flugdauer, Verbrauch und Reserve werden nicht berechnet.',
      'Eingaben werden je Flugzeug lokal gespeichert.',
      'Ankunftsmasse = Startmasse − Streckenkraftstoff; die Reserve bleibt an Bord. Getrennt vom Landepunkt der M&B-Rechnung, bei dem der gesamte ausfliegbare Kraftstoff verbraucht ist.',
      'Der Schwerpunkt bei Ankunft wird für Tanks mit festem Hebelarm und mit Wertetabelle unterstützt. Mehrere Tanks erfordern eine vollständige, benannte Verbrauchsreihenfolge. Eine Wertetabelle muss bei null beginnen, aufsteigen und die Beladung abdecken.',
      'Die Eignung für Betrieb oder Landung wird nicht beurteilt.',
    ].join('\n') },
  },
  runwaySlope: {
    en: { label: 'Runway slope', explanation: 'Runway slope describes the change in elevation along the runway in the direction of use. Check the direction and applicable corrections in the aircraft POH/AFM, which remains authoritative.' },
    de: { label: 'Bahnneigung', explanation: 'Die Bahnneigung beschreibt die Höhenänderung entlang der Bahn in Benutzungsrichtung. Richtung und anwendbare Korrekturen im maßgeblichen Flughandbuch (POH/AFM) prüfen.' },
  },
  boundedExtrapolation: {
    en: { label: 'Bounded extrapolation', explanation: 'Outside the table, AeroDash limits extrapolation and applies a penalty to the estimate. The aircraft POH/AFM remains authoritative; the estimate does not extend its approved data.' },
    de: { label: 'Begrenzte Extrapolation', explanation: 'Außerhalb der Tabelle begrenzt AeroDash die Extrapolation und versieht die Schätzung mit einem Zuschlag. Das Flughandbuch (POH/AFM) bleibt maßgeblich; die Schätzung erweitert dessen genehmigte Daten nicht.' },
  },
  fsmEstimate: {
    en: { label: 'FSM estimate', explanation: 'This marking identifies an estimated correction based on LBA FSM 3/75. The aircraft POH/AFM remains authoritative.' },
    de: { label: 'FSM-Schätzung', explanation: 'Diese Kennzeichnung bezeichnet eine geschätzte Korrektur nach LBA FSM 3/75. Das Flughandbuch (POH/AFM) bleibt maßgeblich.' },
  },
  caaEstimate: {
    en: { label: 'CAA estimate', explanation: 'This marking identifies an estimated distance based on CAA SSL 07. The aircraft POH/AFM remains authoritative.' },
    de: { label: 'CAA-Schätzung', explanation: 'Diese Kennzeichnung bezeichnet eine geschätzte Strecke nach CAA SSL 07. Das Flughandbuch (POH/AFM) bleibt maßgeblich.' },
  },
  runwayMargin: {
    en: { label: 'Runway margin', explanation: 'The margin is available runway distance minus required distance. Its percentage is relative to the required distance. Check the aircraft POH/AFM and declared runway distances.' },
    de: { label: 'Bahnreserve', explanation: 'Die Bahnreserve ist die verfügbare Bahnstrecke abzüglich der benötigten Strecke. Der Prozentwert bezieht sich auf die benötigte Strecke. Flughandbuch (POH/AFM) und erklärte Bahnstrecken prüfen.' },
  },
  qnh: {
    en: { label: 'QNH', explanation: 'The aerodrome pressure setting, reduced to mean sea level using the standard atmosphere. With it set on the altimeter, the altimeter reads altitude above mean sea level.' },
    de: { label: 'QNH', explanation: 'Die auf Meereshöhe umgerechnete Luftdruckeinstellung eines Flugplatzes (Standardatmosphäre). Am Höhenmesser eingestellt, zeigt dieser die Höhe über dem Meeresspiegel an.' },
  },
  pressureAltitude: {
    en: { label: 'Pressure altitude', explanation: 'The altitude in the standard atmosphere that corresponds to the measured pressure, i.e. the altimeter reading with 1013.25 hPa set.' },
    de: { label: 'Druckhöhe', explanation: 'Die Höhe in der Standardatmosphäre, die dem gemessenen Luftdruck entspricht, also die Anzeige des Höhenmessers bei eingestellten 1013,25 hPa.' },
  },
  densityAltitude: {
    en: { label: 'Density altitude', explanation: 'The altitude in the standard atmosphere with the same air density. AeroDash approximates it from pressure altitude and temperature; it is not a POH value and is never used for table lookups. The high density altitude advisory threshold is a software hint, not an aircraft limit. The aircraft POH/AFM remains authoritative.' },
    de: { label: 'Dichtehöhe', explanation: 'Die Höhe in der Standardatmosphäre mit gleicher Luftdichte. AeroDash berechnet sie näherungsweise aus Druckhöhe und Temperatur; sie ist kein POH-Wert und wird nie zum Ablesen der Tabellen verwendet. Die Schwelle für den Hinweis auf große Dichtehöhe ist ein Hinweis der Software, keine Betriebsgrenze des Luftfahrzeugs. Das Flughandbuch (POH/AFM) bleibt maßgeblich.' },
  },
  safetyFactor: {
    en: { label: 'Safety factor', explanation: 'A multiplier applied to a calculated distance to add margin. A value of 1.00 adds no margin.' },
    de: { label: 'Sicherheitsfaktor', explanation: 'Ein Multiplikator auf eine berechnete Strecke, der einen Puffer hinzufügt. Ein Wert von 1,00 fügt keinen Puffer hinzu.' },
  },
  distanceBasis: {
    en: { label: 'Ground roll vs. 50 ft distance', explanation: 'Ground roll is the distance on the runway from brake release to lift-off (take-off) or from touchdown to standstill (landing). The 50 ft distance is the total distance until the aircraft passes a 50 ft height above the runway (take-off) or from passing 50 ft until standstill (landing).' },
    de: { label: 'Rollstrecke vs. 50-ft-Strecke', explanation: 'Die Rollstrecke ist die Strecke auf der Bahn vom Bremslösen bis zum Abheben (Start) bzw. vom Aufsetzen bis zum Stillstand (Landung). Die 50-ft-Strecke ist die gesamte Strecke bis zum Erreichen von 50 ft Höhe über der Bahn (Start) bzw. vom Überfliegen von 50 ft bis zum Stillstand (Landung).' },
  },
  baseDistances: {
    en: { label: 'Base distances', explanation: 'Base distances are the table values for the entered conditions before any correction, safety factor or runway comparison. They are not a take-off or landing distance to plan with; check the aircraft POH/AFM.' },
    de: { label: 'Basisstrecken', explanation: 'Basisstrecken sind die Tabellenwerte für die eingegebenen Bedingungen vor Korrekturen, Sicherheitsfaktor und Bahnvergleich. Sie sind keine Start- oder Landestrecke zum Planen; Flughandbuch (POH/AFM) prüfen.' },
  },
  windComponentResult: {
    en: { label: 'Headwind, tailwind and crosswind', explanation: 'The result splits the entered wind along and across the runway: head- or tailwind along it, crosswind from the right or left. It is a calculation from your entries, not a measured or forecast value. Limits from the aircraft profile are compared separately in the wind warnings; if none are defined, no limit is checked. Neither is an approval to fly.' },
    de: { label: 'Gegen-, Rückenwind und Seitenwind', explanation: 'Das Ergebnis zerlegt den eingegebenen Wind längs und quer zur Bahn: Gegen- oder Rückenwind längs, Seitenwind von rechts oder links. Es wird aus Ihren Eingaben berechnet, ist kein gemessener oder vorhergesagter Wert, Grenzwerte aus dem Flugzeugprofil werden getrennt in den Windwarnungen verglichen; sind keine hinterlegt, wird kein Grenzwert geprüft. Beides ist keine Freigabe zum Flug.' },
  },
  windGustResult: {
    en: { label: 'Gust results', explanation: 'The gust components apply the entered gust speed to the same runway direction. They show how much stronger the head-, tail- or crosswind can briefly become; they are not a forecast.' },
    de: { label: 'Böenkomponenten', explanation: 'Die Böenkomponenten wenden die eingegebene Böengeschwindigkeit auf dieselbe Bahnrichtung an. Sie zeigen, wie viel stärker Gegen-, Rückenwind oder Seitenwind kurzzeitig werden kann; sie sind keine Vorhersage.' },
  },
  massBalanceAircraft: {
    en: { label: 'Aircraft', explanation: 'The aircraft profile whose loading stations, envelope and mass limits are used. Profiles come from your local fleet. A draft or expired profile is unverified and needs your acknowledgement before it loads.' },
    de: { label: 'Flugzeug', explanation: 'Das Flugzeugprofil, dessen Beladestationen, Envelope und Massegrenzen verwendet werden. Die Profile stammen aus Ihrer lokalen Flotte. Ein Entwurfs- oder abgelaufenes Profil ist ungeprüft und muss vor dem Laden von Ihnen bestätigt werden.' },
  },
  massBalanceCategory: {
    en: { label: 'Certification category', explanation: 'The category selects the POH envelope and the mass and CG limits of that certification category, for example Normal or Utility. Choose the category the flight is operated in, according to the POH.' },
    de: { label: 'Zulassungskategorie', explanation: 'Die Kategorie wählt die Envelope und die Masse- und Schwerpunktgrenzen dieser Zulassungskategorie aus dem POH, zum Beispiel Normal oder Utility. Die Kategorie wählen, in der der Flug laut POH durchgeführt wird.' },
  },
  resultMass: {
    en: { label: 'Mass column', explanation: 'The mass of each load station as used in the calculation, shown in the selected result mass unit. Fuel counts usable fuel only.' },
    de: { label: 'Spalte Masse', explanation: 'Die Masse jeder Beladestation, wie sie in der Berechnung verwendet wird, in der gewählten Ergebnis-Masseeinheit. Beim Kraftstoff zählt nur die ausfliegbare Menge.' },
  },
  resultArm: {
    en: { label: 'Arm column', explanation: 'The distance of each load station from the reference datum, shown in the selected result arm unit.' },
    de: { label: 'Spalte Hebelarm', explanation: 'Der Abstand jeder Beladestation von der Bezugsebene, in der gewählten Ergebnis-Hebelarmeinheit.' },
  },
  resultMoment: {
    en: { label: 'Moment column', explanation: 'The moment of each load station is its mass multiplied by its arm, in the displayed units. The centre of gravity is the total moment divided by the total mass.' },
    de: { label: 'Spalte Moment', explanation: 'Das Moment jeder Beladestation ist ihre Masse multipliziert mit ihrem Hebelarm, in den angezeigten Einheiten. Der Schwerpunkt ist das Gesamtmoment geteilt durch die Gesamtmasse.' },
  },
  resultUnits: {
    en: { label: 'Result units', explanation: 'Changes only how the results are displayed. The calculation itself is not affected and your entries and the aircraft profile keep their own units.' },
    de: { label: 'Ergebniseinheiten', explanation: 'Ändert nur die Darstellung der Ergebnisse. Die Berechnung selbst bleibt unberührt, Ihre Eingaben und das Flugzeugprofil behalten ihre eigenen Einheiten.' },
  },
  verdictNoSource: {
    en: { label: 'No source available', explanation: 'No inspected document covers this correction for this operation, so it cannot be applied. The corrected distance is not available from this correction.' },
    de: { label: 'Keine Quelle verfügbar', explanation: 'Kein geprüftes Dokument deckt diese Korrektur für diesen Vorgang ab, sie kann daher nicht angewendet werden. Aus dieser Korrektur ergibt sich keine korrigierte Strecke.' },
  },
  verdictAircraftCandidate: {
    en: { label: 'Aircraft manual not applicable', explanation: 'A manual for this aircraft type was found, but it is not established as applicable to this aircraft or configuration. It is not used. Check the source details.' },
    de: { label: 'Flugzeughandbuch nicht anwendbar', explanation: 'Ein Handbuch für diesen Flugzeugtyp wurde gefunden, ist aber für dieses Flugzeug oder diese Konfiguration nicht als anwendbar festgestellt. Es wird nicht verwendet. Siehe Quellendetails.' },
  },
  verdictGenericCandidate: {
    en: { label: 'Generic guidance not accepted', explanation: 'Only generic guidance was found. It is not accepted as a source for this correction and is not used. Check the source details.' },
    de: { label: 'Allgemeine Hinweise nicht akzeptiert', explanation: 'Es wurden nur allgemeine Hinweise gefunden. Sie werden für diese Korrektur nicht als Quelle akzeptiert und nicht verwendet. Siehe Quellendetails.' },
  },
  verdictSourceIdentified: {
    en: { label: 'Source identified', explanation: 'A source applies to this correction. It is used for the corrected distance once the inputs it needs are entered. Verify it against the official POH/AFM.' },
    de: { label: 'Quelle identifiziert', explanation: 'Eine Quelle gilt für diese Korrektur. Sie wird für die korrigierte Strecke verwendet, sobald die dafür nötigen Eingaben vorliegen. Anhand des offiziellen POH/AFM prüfen.' },
  },
  unverified: {
    en: { label: 'Unverified', explanation: 'The value or its source has not been checked and confirmed by the pilot. It is shown as entered and is not validated data.' },
    de: { label: 'Ungeprüft', explanation: 'Der Wert oder seine Quelle wurde vom Piloten nicht geprüft und bestätigt. Er wird wie eingegeben angezeigt und ist kein validierter Datensatz.' },
  },
  usableFuel: {
    en: { label: 'Usable and unusable fuel', explanation: 'Usable fuel is the fuel available for the engine under specified conditions. Unusable fuel is the quantity that cannot be used reliably and is excluded from the usable amount. Tank capacity and unusable quantity come from the aircraft profile and the POH/AFM.' },
    de: { label: 'Ausfliegbarer und nicht ausfliegbarer Kraftstoff', explanation: 'Ausfliegbarer Kraftstoff steht dem Triebwerk unter festgelegten Bedingungen zur Verfügung. Nicht ausfliegbarer Kraftstoff kann nicht zuverlässig genutzt werden und ist nicht in der ausfliegbaren Menge enthalten. Tankinhalt und nicht ausfliegbare Menge stehen im Flugzeugprofil und im Flughandbuch (POH/AFM).' },
  },
  reserveFuel: {
    en: { label: 'Reserve fuel', explanation: 'Reserve fuel is fuel planned to remain available beyond the trip fuel. The pilot must choose an appropriate reserve; enter it as reserve duration in the fuel plan.' },
    de: { label: 'Reservekraftstoff', explanation: 'Reservekraftstoff ist Kraftstoff, der über den Streckenverbrauch hinaus verfügbar bleiben soll. Die Pilotin oder der Pilot muss eine geeignete Reserve wählen und sie als Reservedauer im Kraftstoffplan eingeben.' },
  },
  takeoffMass: {
    en: { label: 'Takeoff Mass', explanation: 'Takeoff mass is the aircraft mass at takeoff. Ramp mass is the mass before taxi and other ground fuel use.' },
    de: { label: 'Startmasse', explanation: 'Die Startmasse ist die Masse beim Start. Die Rollmasse ist die Masse vor dem Rollen und sonstigem Kraftstoffverbrauch am Boden.' },
  },
  zeroFuelMass: {
    en: { label: 'Zero Fuel Mass', explanation: 'Zero fuel mass (ZFM) is the aircraft mass excluding usable fuel; unusable fuel remains included. It is calculated from the loading entered above; the aircraft profile supplies the maximum.' },
    de: { label: 'Nullkraftstoffmasse', explanation: 'Die Nullkraftstoffmasse (ZFM) ist die Flugzeugmasse ohne ausfliegbaren Kraftstoff; nicht ausfliegbarer Kraftstoff bleibt enthalten. Sie ergibt sich aus der oben eingegebenen Beladung; das Flugzeugprofil liefert den Höchstwert.' },
  },
  centerOfGravity: {
    en: { label: 'Center of gravity', explanation: 'The center of gravity (CG) is the balance point. Its arm is the distance from the reference datum; moment is mass multiplied by arm. Mean aerodynamic chord (MAC) is a reference wing chord sometimes used to express CG as a percentage. Station arms and the datum are in the aircraft profile and the POH/AFM weight and balance section.' },
    de: { label: 'Schwerpunkt', explanation: 'Der Schwerpunkt (CG) ist der Gleichgewichtspunkt. Sein Hebelarm ist der Abstand von der Bezugsebene (Datum); das Moment ist Masse mal Hebelarm. Die mittlere aerodynamische Flügeltiefe (MAC) ist eine Bezugsflügeltiefe, auf die sich eine Schwerpunktangabe in Prozent beziehen kann. Hebelarme der Stationen und das Datum stehen im Flugzeugprofil und im Abschnitt Masse und Schwerpunkt des Flughandbuchs (POH/AFM).' },
  },
  fuelPlan: {
    en: { label: 'Fuel planning', explanation: 'Choose a direct trip fuel mass or calculate it from the entered average consumption and flight time. The reserve is chosen separately.' },
    de: { label: 'Kraftstoffplanung', explanation: 'Die Streckenkraftstoffmasse direkt eingeben oder aus durchschnittlichem Verbrauch und Flugdauer berechnen. Die Reserve wird separat gewählt.' },
  },
  burnSequence: {
    en: { label: 'Burn sequence', explanation: 'The selected sequence specifies the order in which tanks are depleted for the arrival center-of-gravity estimate. Choose one of the sequences defined in the aircraft profile.' },
    de: { label: 'Verbrauchsreihenfolge', explanation: 'Die gewählte Reihenfolge bestimmt für die Schwerpunktabschätzung bei Ankunft, in welcher Folge Tanks geleert werden. Eine der im Flugzeugprofil definierten Reihenfolgen wählen.' },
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
    en: { label: 'Energy budget', explanation: 'Enter available energy, average power and trip duration. The pilot-added reserve is separate from the aircraft reserve floor. Estimates assume constant power. The usable energy is the available energy above the reserve floor defined in the aircraft profile; the battery state comes from the aircraft instruments.' },
    de: { label: 'Energiebilanz', explanation: 'Verfügbare Energie, durchschnittliche Leistung und Flugdauer eingeben. Die zusätzlich gewählte Reserve ist vom Mindestenergievorrat des Flugzeugs getrennt. Die Schätzung setzt konstante Leistung voraus. Nutzbare Energie ist die verfügbare Energie oberhalb des im Flugzeugprofil festgelegten Mindestenergievorrats; den Ladezustand liefern die Instrumente des Flugzeugs.' },
  },
  energyResults: {
    en: { label: 'Energy results', explanation: 'Time to depletion uses available energy and average power; time above reserve stops at the profile reserve floor. Trip and added reserve energy use their entered durations. Differences compare remaining energy with that floor.' },
    de: { label: 'Energieergebnisse', explanation: 'Die Zeit bis zur Entladung verwendet verfügbare Energie und durchschnittliche Leistung; die Zeit über Reserve endet beim Mindestenergievorrat des Profils. Strecken- und Zusatzreserveenergie verwenden die eingegebenen Zeiten. Differenzen vergleichen verbleibende Energie mit diesem Mindestwert.' },
  },
  loadingStation: {
    en: { label: 'Loading station', explanation: 'Enter the load at this station in the displayed unit, including any unusable fuel for a fuel tank. The aircraft profile supplies its position (arm) and limits; the moment is mass times that arm.' },
    de: { label: 'Beladungsstation', explanation: 'Die Beladung dieser Station in der angezeigten Einheit eingeben; bei Tanks einschließlich nicht ausfliegbarem Kraftstoff. Das Flugzeugprofil liefert Position (Hebelarm) und Grenzen; das Moment ist Masse mal dieser Hebelarm.' },
  },
  landingCg: {
    en: { label: 'Center of gravity with tanks empty', explanation: 'This mass-and-balance point assumes all usable fuel is burned. It is not the landing and is distinct from the estimated trip arrival CG.' },
    de: { label: 'Schwerpunkt bei leeren Tanks', explanation: 'Dieser Punkt der Massen- und Schwerpunktberechnung setzt voraus, dass der gesamte ausfliegbare Kraftstoff verbraucht wird. Er ist nicht die Landung und unterscheidet sich vom geschätzten Schwerpunkt bei Ankunft.' },
  },
  windComponents: {
    en: { label: 'Wind components', explanation: 'Headwind and tailwind act along the runway; crosswind acts across it. Wind direction and runway heading each need a declared reference (true or magnetic); differing references are converted only with the variation you enter.' },
    de: { label: 'Windkomponenten', explanation: 'Gegen- und Rückenwind wirken längs der Bahn, Seitenwind quer dazu. Für Windrichtung und Bahnrichtung jeweils den Bezug (rechtweisend oder missweisend) angeben; abweichende Bezüge werden nur mit der von Ihnen eingegebenen Missweisung umgerechnet.' },
  },
  windCorrectionInput: {
    en: { label: 'POH wind correction', explanation: 'Enter either a multiplier or a signed additive correction in metres, only when the aircraft manual applies it to both distances. It is applied after the ground corrections and before the safety factor, unless the wind order selection says otherwise. Entered source and applicability are not verified.' },
    de: { label: 'POH-Windkorrektur', explanation: 'Entweder einen Multiplikator oder eine vorzeichenbehaftete additive Korrektur in Metern eingeben, nur wenn das Flughandbuch sie auf beide Strecken anwendet. Sie wird nach den Bodenkorrekturen und vor dem Sicherheitsfaktor angewendet, sofern die Auswahl der Windreihenfolge nichts anderes bestimmt. Eingegebene Quelle und Anwendbarkeit werden nicht geprüft.' },
  },
  surfaceCorrectionInput: {
    en: { label: 'POH surface correction', explanation: 'Enter either a multiplier or a signed additive correction in metres, only when the aircraft manual applies it to the ground roll. It is applied after the built-in corrections and before pilot-entered wind and safety factors. Entered source and applicability are not verified.' },
    de: { label: 'POH-Oberflächenkorrektur', explanation: 'Entweder einen Multiplikator oder eine vorzeichenbehaftete additive Korrektur in Metern eingeben, nur wenn das Flughandbuch sie auf die Rollstrecke anwendet. Sie wird nach den eingebauten Korrekturen und vor den eingegebenen Wind- und Sicherheitsfaktoren angewendet. Eingegebene Quelle und Anwendbarkeit werden nicht geprüft.' },
  },
  slopeCorrectionInput: {
    en: { label: 'POH slope correction', explanation: 'Enter either a multiplier or a signed additive correction in metres, only when the aircraft manual applies it to the ground roll for these conditions. It is applied after the built-in corrections and before pilot-entered wind and safety factors. Entered source and applicability are not verified.' },
    de: { label: 'POH-Neigungskorrektur', explanation: 'Entweder einen Multiplikator oder eine vorzeichenbehaftete additive Korrektur in Metern eingeben, nur wenn das Flughandbuch sie für diese Bedingungen auf die Rollstrecke anwendet. Sie wird nach den eingebauten Korrekturen und vor den eingegebenen Wind- und Sicherheitsfaktoren angewendet. Eingegebene Quelle und Anwendbarkeit werden nicht geprüft.' },
  },
  groundCorrectionOrder: {
    en: { label: 'Ground correction order', explanation: 'Sets whether the pilot-entered surface correction or the slope correction is applied first. Choose the order the aircraft manual gives; the result is verified against the manual by you, not by the app.' },
    de: { label: 'Reihenfolge der Bodenkorrekturen', explanation: 'Legt fest, ob zuerst die eingegebene Oberflächen- oder die Neigungskorrektur angewendet wird. Die vom Flughandbuch vorgegebene Reihenfolge wählen; das Ergebnis prüfen Sie am Flughandbuch, nicht die App.' },
  },
  windCorrectionOrder: {
    en: { label: 'Wind correction order', explanation: 'Sets whether the pilot-entered wind correction is applied after or before the ground corrections. Choose the order the aircraft manual gives; the result is verified against the manual by you, not by the app.' },
    de: { label: 'Reihenfolge der Windkorrektur', explanation: 'Legt fest, ob die eingegebene Windkorrektur nach oder vor den Bodenkorrekturen angewendet wird. Die vom Flughandbuch vorgegebene Reihenfolge wählen; das Ergebnis prüfen Sie am Flughandbuch, nicht die App.' },
  },
  performanceCorrections: {
    en: { label: 'Performance corrections', explanation: 'A multiplier scales a distance; an additive correction changes it by the entered metres. Use the aircraft manual for applicable wind, surface and slope corrections and their order. Entered source and applicability are not verified.' },
    de: { label: 'Leistungskorrekturen', explanation: 'Ein Multiplikator skaliert eine Strecke; eine additive Korrektur verändert sie um die eingegebenen Meter. Anwendbare Wind-, Oberflächen- und Neigungskorrekturen sowie deren Reihenfolge dem Flughandbuch entnehmen. Eingegebene Quelle und Anwendbarkeit werden nicht geprüft.' },
  },
  obstacle: {
    en: { label: 'Obstacle geometry', explanation: 'Obstacles are saved with the runway: height above the runway or sea level and distance beyond the end of TODA. The decision view estimates the aircraft\'s height at each from the aircraft profile\'s POH climb table; the estimate is not a clearance check.' },
    de: { label: 'Hindernisgeometrie', explanation: 'Hindernisse werden mit der Bahn gespeichert: Höhe über Bahn oder Meer und Abstand hinter dem Ende der TODA. Die Entscheidungsansicht schätzt die Flughöhe an jedem Hindernis aus der POH-Steigflugtabelle des Flugzeugprofils; die Schätzung ist keine Freigabeprüfung.' },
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
  alternateTime: {
    en: { label: 'Time to alternate', explanation: 'Flight time from the destination to the planned alternate, entered by the pilot. Its fuel is added to the trip and reserve fuel at the planned consumption.' },
    de: { label: 'Zeit zum Ausweichflugplatz', explanation: 'Flugzeit vom Zielflugplatz zum geplanten Ausweichflugplatz, vom Piloten eingegeben. Der Kraftstoff dafür wird mit dem geplanten Verbrauch zu Strecken- und Reservekraftstoff addiert.' },
  },
  alternateFuel: {
    en: { label: 'Alternate fuel', explanation: 'Fuel for the flight from the destination to the planned alternate, entered by the pilot. It is added to the trip fuel; no reserve is added.' },
    de: { label: 'Kraftstoff zum Ausweichflugplatz', explanation: 'Kraftstoff für den Flug vom Zielflugplatz zum geplanten Ausweichflugplatz, vom Piloten eingegeben. Er wird zum Streckenkraftstoff addiert; keine Reserve wird ergänzt.' },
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
  magneticVariation: {
    en: { label: 'Magnetic variation', explanation: 'The angle between true north and magnetic north at the place. It is used only to convert between a true and a magnetic direction when the runway heading and the wind direction have different references. Take it from a chart or the aerodrome data; the value you enter is unverified.' },
    de: { label: 'Missweisung', explanation: 'Der Winkel zwischen geografisch Nord und magnetisch Nord am Ort. Sie dient nur zur Umrechnung zwischen rechtweisender und missweisender Richtung, wenn Bahnrichtung und Windrichtung verschiedene Bezüge haben. Den Wert aus einer Karte oder den Flugplatzdaten entnehmen; der eingegebene Wert ist ungeprüft.' },
  },
  variationDirection: {
    en: { label: 'Variation direction', explanation: 'East or west: the side on which magnetic north lies from true north, as stated for the magnetic variation. Enter it together with the variation value; without it the conversion is not made.' },
    de: { label: 'Missweisungsrichtung', explanation: 'Ost oder West: die Seite, auf der magnetisch Nord von geografisch Nord aus liegt, wie bei der Missweisung angegeben. Zusammen mit dem Wert der Missweisung eingeben; ohne sie wird nicht umgerechnet.' },
  },
  windGust: {
    en: { label: 'Gust speed', explanation: 'The peak wind speed reported or observed, in the same unit as the wind speed. It is optional. The gust components apply it to the same runway direction and are assessed separately from the steady wind.' },
    de: { label: 'Böengeschwindigkeit', explanation: 'Die gemeldete oder beobachtete Spitzenwindgeschwindigkeit, in derselben Einheit wie die Windgeschwindigkeit. Sie ist optional. Die Böenkomponenten wenden sie auf dieselbe Bahnrichtung an und werden getrennt vom stetigen Wind betrachtet.' },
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
  metar: {
    en: { label: 'METAR', explanation: 'A METAR is a coded report of observed weather at an aerodrome. Enter the four-letter ICAO code of the aerodrome; the observation time is part of the report. Find the code on the aerodrome chart or in the airport directory.' },
    de: { label: 'METAR', explanation: 'Ein METAR ist eine verschlüsselte Meldung des beobachteten Wetters an einem Flugplatz. Gib den vierstelligen ICAO-Code des Flugplatzes ein; die Beobachtungszeit ist Teil der Meldung. Den Code findest du auf der Flugplatzkarte oder im Flugplatzverzeichnis.' },
  },
  taf: {
    en: { label: 'TAF', explanation: 'A TAF is a coded forecast of weather at an aerodrome for a stated validity period. Enter the four-letter ICAO code of the aerodrome. Issue time and validity period are part of the forecast.' },
    de: { label: 'TAF', explanation: 'Ein TAF ist eine verschlüsselte Wettervorhersage für einen Flugplatz über einen angegebenen Gültigkeitszeitraum. Gib den vierstelligen ICAO-Code des Flugplatzes ein. Ausgabezeit und Gültigkeitszeitraum sind Teil der Vorhersage.' },
  },
  qnhSource: {
    en: { label: 'QNH source and validity time', explanation: 'The source names where the QNH came from, for example a METAR, TAF or an official briefing. The validity time states when that value applies; the time type tells whether the time is the issue time or the retrieval time. Both are printed on the source.' },
    de: { label: 'QNH-Quelle und Gültigkeitszeit', explanation: 'Die Quelle nennt, woher das QNH stammt, zum Beispiel ein METAR, TAF oder ein amtliches Briefing. Die Gültigkeitszeit gibt an, wann der Wert gilt; die Zeitart zeigt, ob die Zeit die Ausgabe- oder die Abrufzeit ist. Beides steht auf der Quelle.' },
  },
  windReference: {
    en: { label: 'True or magnetic direction', explanation: 'Wind direction is measured from true north or from magnetic north. METAR, TAF and model winds are reported relative to true north. Wind from an aerodrome wind indicator or ATIS is usually magnetic; the source states which applies.' },
    de: { label: 'Rechtweisende oder missweisende Richtung', explanation: 'Die Windrichtung wird auf geografisch Nord (rechtweisend) oder magnetisch Nord (missweisend) bezogen. Wind aus METAR, TAF und Modellen ist rechtweisend angegeben. Wind aus ATIS ist meist missweisend; die Quelle nennt den Bezug.' },
  },
  modelQnh: {
    en: { label: 'Model QNH estimate', explanation: 'A pressure value derived from forecast model data with the standard atmosphere. It is not an official aviation QNH. Obtain the QNH from an authorised source such as a METAR or the aerodrome information.' },
    de: { label: 'Modell-QNH-Schätzung', explanation: 'Ein aus Vorhersagemodelldaten mit der Standardatmosphäre abgeleiteter Druckwert. Er ist kein amtliches Flug-QNH. Das QNH stammt aus einer zugelassenen Quelle, etwa einem METAR oder der Flugplatzinformation.' },
  },
  tora: {
    en: { label: 'TORA', explanation: 'Take-off run available: the length of runway declared available for the ground run of an aircraft taking off. Find it in the aerodrome chart or AIP data for the runway and direction.' },
    de: { label: 'TORA', explanation: 'Verfügbare Startrollstrecke: die als verfügbar erklärte Bahnlänge für den Startlauf. Du findest sie in der Flugplatzkarte oder den AIP-Daten für Bahn und Richtung.' },
  },
  toda: {
    en: { label: 'TODA', explanation: 'Take-off distance available: the take-off run available plus any declared clearway. Find it in the aerodrome chart or AIP data; leave it empty if none is declared.' },
    de: { label: 'TODA', explanation: 'Verfügbare Startstrecke: die verfügbare Startrollstrecke plus eine erklärte Freifläche. Du findest sie in der Flugplatzkarte oder den AIP-Daten; leer lassen, wenn keine angegeben ist.' },
  },
  lda: {
    en: { label: 'LDA', explanation: 'Landing distance available: the length of runway declared available for the ground run of a landing aircraft. Find it in the aerodrome chart or AIP data for the runway and direction.' },
    de: { label: 'LDA', explanation: 'Verfügbare Landestrecke: die als verfügbar erklärte Bahnlänge für den Landelauf. Du findest sie in der Flugplatzkarte oder den AIP-Daten für Bahn und Richtung.' },
  },
  surfaceCondition: {
    en: { label: 'Surface condition', explanation: 'The state of the runway surface, for example dry, wet or covered. Choose the surface type first. The current condition comes from the aerodrome operator, a runway condition report or your own observation.' },
    de: { label: 'Bahnzustand', explanation: 'Der Zustand der Bahnoberfläche, zum Beispiel trocken, nass oder bedeckt. Wähle zuerst die Oberflächenart. Den aktuellen Zustand liefern der Flugplatzbetreiber, ein Bahnzustandsbericht oder deine eigene Beobachtung.' },
  },
  basicEmptyMass: {
    en: { label: 'Basic empty mass', explanation: 'Basic empty mass (BEM) is the mass of the aircraft as weighed, including the fixed equipment and the unusable fluids defined by the manufacturer, without crew, payload or usable fuel. Find it in the weighing report and the weight and balance section of the POH/AFM.' },
    de: { label: 'Rüstmasse', explanation: 'Die Rüstmasse (BEM) ist die gewogene Masse des Flugzeugs mit fester Ausrüstung und den vom Hersteller festgelegten nicht ausfliegbaren Betriebsstoffen, ohne Besatzung, Zuladung und ausfliegbaren Kraftstoff. Sie steht im Wägebericht und im Abschnitt Masse und Schwerpunkt des Flughandbuchs (POH/AFM).' },
  },
  emptyCg: {
    en: { label: 'Empty center of gravity', explanation: 'The empty CG is the balance point of the aircraft in its basic empty condition, given as an arm from the reference datum. Find it in the weighing report and the weight and balance section of the POH/AFM, in the same length unit as the station arms.' },
    de: { label: 'Leerschwerpunkt', explanation: 'Der Leerschwerpunkt ist der Gleichgewichtspunkt des Flugzeugs im Rüstzustand, angegeben als Hebelarm von der Bezugsebene (Datum). Er steht im Wägebericht und im Abschnitt Masse und Schwerpunkt des Flughandbuchs (POH/AFM), in derselben Längeneinheit wie die Hebelarme der Stationen.' },
  },
  envelopeBasis: {
    en: { label: 'Envelope basis', explanation: 'The CG envelope is the polygon of mass and balance position within which the aircraft is certified. It is published either with the arm (CG position) or with the moment on its horizontal axis; choose the form used in the POH/AFM chart and enter the points in that form and its units. Moment is mass multiplied by arm.' },
    de: { label: 'Bezugsgröße der Schwerpunktgrenzen', explanation: 'Der Schwerpunktbereich ist das Polygon aus Masse und Schwerpunktlage, in dem das Flugzeug zugelassen ist. Er wird entweder mit dem Hebelarm (Schwerpunktlage) oder mit dem Moment auf der waagerechten Achse veröffentlicht. Die im Diagramm des Flughandbuchs (POH/AFM) verwendete Form wählen und die Punkte in dieser Form und Einheit eingeben. Das Moment ist Masse mal Hebelarm.' },
  },
  maxTakeoffMass: {
    en: { label: 'Maximum take-off mass', explanation: 'Maximum take-off mass (MTOM) is the highest mass at which the aircraft may take off in the selected certification category. Find it in the limitations section of the POH/AFM; it can differ between categories.' },
    de: { label: 'Höchstabflugmasse', explanation: 'Die Höchstabflugmasse (MTOM) ist die höchste Masse, mit der das Flugzeug in der gewählten Zulassungskategorie starten darf. Sie steht im Abschnitt Betriebsgrenzen des Flughandbuchs (POH/AFM) und kann je Kategorie verschieden sein.' },
  },
  unusableFuel: {
    en: { label: 'Unusable fuel', explanation: 'The fuel quantity of this tank that cannot be used reliably by the engine. It is part of the basic empty mass or stated separately, depending on the manufacturer. Find it in the weighing report and the weight and balance or fuel system section of the POH/AFM, in the unit of this station.' },
    de: { label: 'Nicht ausfliegbarer Kraftstoff', explanation: 'Die Kraftstoffmenge dieses Tanks, die das Triebwerk nicht zuverlässig nutzen kann. Je nach Hersteller ist sie in der Rüstmasse enthalten oder gesondert angegeben. Sie steht im Wägebericht und im Abschnitt Masse und Schwerpunkt oder Kraftstoffanlage des Flughandbuchs (POH/AFM), in der Einheit dieser Station.' },
  },
  usableEnergy: {
    en: { label: 'Usable energy', explanation: 'The energy of the battery pack that can be drawn in operation, in kilowatt-hours, after the manufacturer-defined unusable portion. Find it in the POH/AFM limitations or systems section.' },
    de: { label: 'Nutzbare Energie', explanation: 'Die Energie des Batteriepakets in Kilowattstunden, die im Betrieb entnommen werden kann, nach Abzug des vom Hersteller festgelegten nicht nutzbaren Anteils. Sie steht im Abschnitt Betriebsgrenzen oder Systeme des Flughandbuchs (POH/AFM).' },
  },
  reserveFloor: {
    en: { label: 'Reserve floor', explanation: 'The remaining energy, in kilowatt-hours, below which the profile flags the energy budget. Enter the value stated for this aircraft in the POH/AFM; it must be lower than the usable energy.' },
    de: { label: 'Reserveuntergrenze', explanation: 'Die verbleibende Energie in Kilowattstunden, unterhalb derer das Profil die Energiebilanz kennzeichnet. Den im Flughandbuch (POH/AFM) für dieses Flugzeug genannten Wert eingeben; er muss unter der nutzbaren Energie liegen.' },
  },
  windClassification: {
    en: { label: 'Demonstrated and limit wind', explanation: 'A demonstrated wind value is the highest wind shown in certification flight testing and is advisory. A limit is a limitation stated in the POH/AFM. Use the classification the POH/AFM gives for the value; find it in the limitations or performance section.' },
    de: { label: 'Demonstrierter Wind und Windgrenze', explanation: 'Ein demonstrierter Windwert ist der höchste in der Zulassungsflugerprobung gezeigte Wind und gilt als Hinweis. Eine Grenze ist eine im Flughandbuch (POH/AFM) genannte Betriebsgrenze. Die Einstufung des Flughandbuchs für den Wert übernehmen; sie steht im Abschnitt Betriebsgrenzen oder Flugleistungen.' },
  },
  weatherInputs: {
    en: { label: 'Weather inputs', explanation: 'Enter temperature, wind and QNH once; Performance reuses them unless you set an override there. Works offline. Values you type are yours; values copied from a METAR, TAF or forecast start unverified. Weather inputs are only replaced when you choose an action. Current METAR temperature and QNH can fill empty Performance inputs, and wind can be used for runway components when the saved runway station matches and no wind is entered. METAR, TAF and model wind directions are true; declare the runway heading reference in Performance and enter a magnetic variation yourself if it is magnetic. Verify all values with an authorised source.' },
    de: { label: 'Wettereingaben', explanation: 'Temperatur, Wind und QNH nur einmal eingeben; Performance übernimmt sie, sofern dort kein abweichender Wert gesetzt ist. Funktioniert offline. Selbst eingetippte Werte sind eigene Angaben; aus METAR, TAF oder Vorhersage übernommene Werte sind zunächst nicht verifiziert. Wettereingaben werden nur ersetzt, wenn eine entsprechende Aktion gewählt wird. Temperatur und QNH aus dem aktuellen METAR können leere Performance-Eingaben füllen; der Wind kann für Bahnkomponenten verwendet werden, wenn die Station der gespeicherten Bahn übereinstimmt und kein Wind eingegeben ist. Windrichtungen aus METAR, TAF und Modellen sind rechtweisend; den Bezug der Bahnrichtung in Performance angeben und bei missweisendem Bezug die Ortsmissweisung selbst eingeben. Alle Werte mit einer zugelassenen Quelle prüfen.' },
  },
  pastedMetar: {
    en: { label: 'Pasted METAR', explanation: 'Liquid precipitation may suggest a runway surface condition; verify the actual runway condition.' },
    de: { label: 'Eingefügtes METAR', explanation: 'Flüssiger Niederschlag kann auf einen Zustand der Bahnoberfläche hindeuten; den tatsächlichen Bahnzustand prüfen.' },
  },
  forecastLocation: {
    en: { label: 'Forecast location', explanation: 'The airport or place the forecast is for. A four-letter ICAO code that matches the METAR or TAF station lets that report be matched to this selection. Changing it clears pilot-entered forecast values.' },
    de: { label: 'Vorhersageort', explanation: 'Der Flugplatz oder Ort, für den die Vorhersage gilt. Ein vierstelliger ICAO-Code, der zur METAR- oder TAF-Station passt, ordnet diesen Bericht der Auswahl zu. Eine Änderung löscht selbst eingegebene Vorhersagewerte.' },
  },
  forecastTime: {
    en: { label: 'Forecast time', explanation: 'The date and time the forecast applies to, in the device local time zone. The time is converted to UTC for retrieval. During a clock change the time can be missing or occur twice; check the UTC time shown. Changing it clears pilot-entered forecast values.' },
    de: { label: 'Vorhersagezeit', explanation: 'Datum und Uhrzeit, für die die Vorhersage gilt, in der lokalen Zeitzone des Geräts. Für den Abruf wird die Zeit in UTC umgerechnet. Bei einer Zeitumstellung kann die Zeit fehlen oder doppelt vorkommen; die angezeigte UTC-Zeit prüfen. Eine Änderung löscht selbst eingegebene Vorhersagewerte.' },
  },
  forecastLatitude: {
    en: { label: 'Latitude', explanation: 'Latitude in decimal degrees, north positive, from -90 to 90. It selects the model grid point for the forecast, which may differ from this location. Model data is a forecast, not an observation, and stays unverified.' },
    de: { label: 'Breitengrad', explanation: 'Breitengrad in Dezimalgrad, Nord positiv, von -90 bis 90. Er wählt den Modellgitterpunkt für die Vorhersage, der vom Ort abweichen kann. Modelldaten sind eine Vorhersage, keine Beobachtung, und bleiben ungeprüft.' },
  },
  forecastLongitude: {
    en: { label: 'Longitude', explanation: 'Longitude in decimal degrees, east positive, from -180 to 180. It selects the model grid point for the forecast, which may differ from this location. Model data is a forecast, not an observation, and stays unverified.' },
    de: { label: 'Längengrad', explanation: 'Längengrad in Dezimalgrad, Ost positiv, von -180 bis 180. Er wählt den Modellgitterpunkt für die Vorhersage, der vom Ort abweichen kann. Modelldaten sind eine Vorhersage, keine Beobachtung, und bleiben ungeprüft.' },
  },
  timeSpecificForecast: {
    en: { label: 'Time-specific forecast', explanation: 'Enter your own forecast values for the selected location and device local time. These pilot-entered values are not an official forecast. Entries are not saved or sent. Changing the selection, including the flight time, clears these entries.' },
    de: { label: 'Zeitbezogene Vorhersage', explanation: 'Eigene Vorhersagewerte für den gewählten Ort und die lokale Zeit des Geräts eingeben. Diese vom Piloten eingegebenen Werte sind keine amtliche Vorhersage. Die Eingaben werden weder gespeichert noch gesendet. Eine Änderung der Auswahl, auch der Flugzeit, löscht diese Eingaben.' },
  },
  usForecastSources: {
    en: { label: 'US forecast sources', explanation: 'Sources: NOAA/NWS Aviation Weather Center, National Weather Service and FAA.' },
    de: { label: 'Quellen der US-Vorhersage', explanation: 'Quellen: NOAA/NWS Aviation Weather Center, National Weather Service und FAA.' },
  },
  pilotForecastValues: {
    en: { label: 'Pilot-entered forecast values', explanation: 'Obtain aviation QNH from an authorised source and enter it here; do not substitute model sea-level pressure. Wind direction is true; gusts are not applied. Values require a future time and are applied only when selected. QNH entries and their source details are kept separately for each unit; switching units does not convert the entry. Optional QNH validity: enter both local times; the selected flight time must be within the interval (end excluded). The pilot declares and verifies this interval.' },
    de: { label: 'Selbst eingegebene Vorhersagewerte', explanation: 'Das Flug-QNH aus einer zugelassenen Quelle beziehen und hier eingeben; nicht durch den Modell-Luftdruck auf Meereshöhe ersetzen. Die Windrichtung ist rechtweisend; Böen werden nicht berücksichtigt. Die Werte erfordern einen Zeitpunkt in der Zukunft und werden nur auf Auswahl übernommen. QNH-Eingaben und ihre Quellenangaben werden je Einheit getrennt gehalten; ein Einheitenwechsel rechnet die Eingabe nicht um. Optionale QNH-Gültigkeit: beide Ortszeiten eingeben; die gewählte Flugzeit muss innerhalb des Zeitraums liegen (Ende ausgeschlossen). Der Pilot erklärt und prüft diesen Zeitraum.' },
  },
  envelopeChart: {
    en: { label: 'Loading envelope chart', explanation: 'The outlined area is the center-of-gravity envelope stored in the aircraft profile for the selected category. TOM is the takeoff point of the entered loading. ZFM is the zero-fuel point: no usable fuel, unusable fuel remains included. TE is the tanks-empty endpoint with all usable fuel burned, so it has the same position as ZFM; it is not the landing and not trip arrival. The separate Estimated trip arrival marker appears only while a trip arrival estimate is available. Lines show calculated fuel-burn paths. The chart is advisory, not flight approval.' },
    de: { label: 'Beladungs- und Schwerpunktdiagramm', explanation: 'Die umrandete Fläche ist der im Flugzeugprofil für die gewählte Kategorie gespeicherte Schwerpunktbereich. TOM ist der Startpunkt der eingegebenen Beladung. ZFM ist der Nullkraftstoffpunkt: ohne ausfliegbaren Kraftstoff, nicht ausfliegbarer Kraftstoff bleibt enthalten. TE ist der Endpunkt mit leeren Tanks, an dem der gesamte ausfliegbare Kraftstoff verbraucht ist; er liegt daher an derselben Stelle wie ZFM und ist weder die Landung noch die Ankunft am Ziel. Die eigene Markierung „Estimated trip arrival“ (geschätzte Ankunft) erscheint nur, solange eine Ankunftsschätzung vorliegt. Linien zeigen berechnete Verbrauchsverläufe. Das Diagramm dient nur zur Information und ist keine Flugfreigabe.' },
  },
  burnDownRegion: {
    en: { label: 'Burn-down region', explanation: 'The hatched area encloses the paths of all burn sequences. It is a drawing aid only and may cover positions that no sequence reaches. It never decides CRIT-MB-003 (center of gravity leaves the envelope during fuel burn); that check uses each calculated sequence path.' },
    de: { label: 'Verbrauchsbereich', explanation: 'Die schraffierte Fläche umschließt die Verläufe aller Verbrauchsreihenfolgen. Sie ist nur eine Zeichenhilfe und kann Lagen abdecken, die keine Reihenfolge erreicht. Sie entscheidet nie über CRIT-MB-003 (Schwerpunkt verlässt beim Kraftstoffverbrauch den zulässigen Bereich); dafür wird jeder berechnete Verlauf einzeln geprüft.' },
  },
  windLimitsSummary: {
    en: { label: 'Demonstrated and limit wind', explanation: 'A demonstrated wind value is the highest wind shown in certification flight testing and is advisory. A limit is a limitation stated in the POH/AFM. This summary lists the stored values for manual comparison with the reported wind; gusts are not assessed here. The POH/AFM remains authoritative.' },
    de: { label: 'Demonstrierter Wind und Windgrenze', explanation: 'Ein demonstrierter Windwert ist der höchste in der Zulassungsflugerprobung gezeigte Wind und gilt als Hinweis. Eine Grenze ist eine im Flughandbuch (POH/AFM) genannte Betriebsgrenze. Diese Übersicht listet die gespeicherten Werte zum manuellen Vergleich mit dem gemeldeten Wind; Böen werden hier nicht bewertet. Das Flughandbuch (POH/AFM) bleibt maßgeblich.' },
  },
  tripDistance: {
    en: { label: 'Trip distance', explanation: 'Distance of the planned trip in the unit chosen next to it. With the ground speed it gives the trip time shown below; the result is only a helper value.' },
    de: { label: 'Streckenlänge', explanation: 'Länge der geplanten Strecke in der daneben gewählten Einheit. Zusammen mit der Geschwindigkeit über Grund ergibt sie die darunter angezeigte Flugzeit; das Ergebnis ist nur ein Hilfswert.' },
  },
  tripGroundSpeed: {
    en: { label: 'Planned ground speed', explanation: 'Your own planned speed over the ground in the unit chosen next to it. AeroDash does not correct it for wind and does not derive it from the aircraft profile.' },
    de: { label: 'Geplante Geschwindigkeit über Grund', explanation: 'Die selbst geplante Geschwindigkeit über Grund in der daneben gewählten Einheit. AeroDash korrigiert sie nicht um den Wind und leitet sie nicht aus dem Flugzeugprofil ab.' },
  },
  tripTimeApply: {
    en: { label: 'Apply trip time', explanation: 'The helper divides distance by ground speed and rounds the minutes up. The result fills the duration field only when you press the button; typing a duration yourself never changes the helper entries. No wind correction is applied.' },
    de: { label: 'Flugzeit übernehmen', explanation: 'Die Hilfe teilt die Strecke durch die Geschwindigkeit über Grund und rundet die Minuten auf. Das Ergebnis wird nur beim Drücken der Schaltfläche in das Dauerfeld übernommen; eine selbst eingegebene Dauer ändert die Hilfseingaben nie. Es erfolgt keine Windkorrektur.' },
  },
  unitPreferences: {
    en: { label: 'Unit preferences', explanation: 'A preference sets only the unit of an entry that is still empty. A value you have typed converts only through its own unit selector. Calculation stays in the entered or source units.' },
    de: { label: 'Einheitenvorgaben', explanation: 'Eine Vorgabe bestimmt nur die Einheit eines noch leeren Eintrags. Ein eingetippter Wert wird nur über seine eigene Einheitenauswahl umgerechnet. Die Berechnung bleibt in den eingegebenen bzw. Quelleneinheiten.' },
  },
  manualConfiguration: {
    en: { label: 'Applicable manual configuration', explanation: 'Choose the configuration of the aircraft manual that applies to this flight. A manual-based correction source is assessed only when it matches your choice; with unknown or other configuration, those sources stay unconfirmed.' },
    de: { label: 'Anwendbare Handbuchkonfiguration', explanation: 'Die Konfiguration des Flughandbuchs wählen, die für diesen Flug gilt. Eine handbuchbasierte Korrekturquelle wird nur bewertet, wenn sie zu Ihrer Auswahl passt; bei unbekannter oder anderer Konfiguration bleiben diese Quellen unbestätigt.' },
  },
  briefingOutput: {
    en: { label: 'Print and PDF', explanation: 'Print and Download PDF both use the same snapshot of the preview. Changing any input after opening the preview invalidates it; reopen the Briefing Pack to refresh it.' },
    de: { label: 'Drucken und PDF', explanation: 'Drucken und PDF-Download nutzen denselben Snapshot der Vorschau. Jede Änderung einer Eingabe nach dem Öffnen macht ihn ungültig; das Briefing Pack zum Aktualisieren neu öffnen.' },
  },
  briefingUnverified: {
    en: { label: 'Unverified marking', explanation: 'After you acknowledge, every unverified value is marked [UNVERIFIED] inline in the printout or PDF. Marking the data as verified, where offered, confirms only the saved manual runway against its entered source; aircraft profiles, weather and estimated results keep their own verification status.' },
    de: { label: 'Markierung unverifizierter Daten', explanation: 'Nach der Bestätigung wird jeder unverifizierte Wert im Ausdruck oder PDF direkt mit [UNVERIFIED] markiert. Eine angebotene Verifizierung bestätigt nur die gespeicherte manuelle Piste gegen ihre eingegebene Quelle; Flugzeugprofile, Wetter und geschätzte Ergebnisse behalten ihren eigenen Verifizierungsstatus.' },
  },
  briefingHandover: {
    en: { label: 'Unapproved handover copy', explanation: 'The copy is labelled unapproved and can carry student and instructor names and a note, all printed as self-declared and unverified. AeroDash does not store these entries and does not record an instructor review or signature.' },
    de: { label: 'Nicht freigegebene Übergabekopie', explanation: 'Die Kopie ist als nicht freigegeben gekennzeichnet und kann Namen von Schüler und Fluglehrer sowie eine Notiz tragen, alle als selbst angegeben und unverifiziert gedruckt. AeroDash speichert diese Eingaben nicht und erfasst weder Fluglehrerprüfung noch Unterschrift.' },
  },
  briefingDisabled: {
    en: { label: 'Why unavailable', explanation: 'The Briefing Pack is available only when an aircraft and category are selected and the mass and balance calculation succeeded without a blocking error. Complete or correct the inputs in preparation to enable it.' },
    de: { label: 'Warum nicht verfügbar', explanation: 'Das Briefing Pack ist nur verfügbar, wenn Flugzeug und Kategorie gewählt sind und die Masse-und-Schwerpunkt-Berechnung ohne blockierenden Fehler gelungen ist. Eingaben in der Vorbereitung vervollständigen oder korrigieren, um es freizuschalten.' },
  },
  operatingCost: {
    en: { label: 'Flight-hour cost', explanation: 'An optional amount per flight hour in your own currency. No currency is assumed and nothing is converted. Leave it empty to store nothing. It has no effect on Mass & Balance, performance or fuel results and is left out of exports unless you opt in.' },
    de: { label: 'Kosten je Flugstunde', explanation: 'Ein optionaler Betrag je Flugstunde in Ihrer eigenen Währung. Es wird keine Währung angenommen und nichts umgerechnet. Leer lassen, um nichts zu speichern. Der Wert beeinflusst weder Masse und Schwerpunkt noch Flugleistung oder Kraftstoffergebnisse und bleibt aus Exporten ausgeschlossen, solange Sie ihn nicht ausdrücklich einschließen.' },
  },
  operatingCostFuel: {
    en: { label: 'Fuel in cost', explanation: 'Tick this if the amount per flight hour already includes the cost of fuel. It only records how you entered the amount and changes no calculation.' },
    de: { label: 'Kraftstoff in Kosten', explanation: 'Ankreuzen, wenn der Betrag je Flugstunde die Kraftstoffkosten bereits enthält. Es hält nur fest, wie Sie den Betrag eingegeben haben, und ändert keine Berechnung.' },
  },
  modelManufacturer: {
    en: { label: 'Manufacturer', explanation: 'The aircraft manufacturer. Choose Other to type a model that is not in the list. Nothing is verified against the aircraft; check all values against the POH/AFM.' },
    de: { label: 'Hersteller', explanation: 'Der Hersteller des Luftfahrzeugs. „Other“ wählen, um ein Muster einzugeben, das nicht in der Liste steht. Es wird nichts am Luftfahrzeug geprüft; alle Werte anhand des POH/AFM prüfen.' },
  },
  modelName: {
    en: { label: 'Model', explanation: 'The aircraft model. Picking a known model only pre-fills what the app already provides, such as the ICAO type designator. Check every value against the POH/AFM.' },
    de: { label: 'Modell', explanation: 'Das Luftfahrzeugmuster. Die Wahl eines bekannten Musters füllt nur aus, was die App bereits liefert, etwa den ICAO-Musterkennbuchstaben. Jeden Wert anhand des POH/AFM prüfen.' },
  },
  icaoTypeDesignator: {
    en: { label: 'ICAO Type Designator', explanation: 'The ICAO Doc 8643 type designator of the aircraft model, up to four characters, for example C172. It is not the registration. Check it against the POH/AFM or the aircraft documents.' },
    de: { label: 'ICAO-Musterkennung', explanation: 'Die Musterkennung nach ICAO Doc 8643 für das Luftfahrzeugmuster, bis zu vier Zeichen, zum Beispiel C172. Sie ist nicht das Kennzeichen. Anhand des POH/AFM oder der Bordpapiere prüfen.' },
  },
  trainingRole: {
    en: { label: 'Training role', explanation: 'Choose whether this device is used by a student, an instructor or not for training. The role is self-declared on this device and is not checked against any account or licence. It only decides which actions the counter-sign panel offers.' },
    de: { label: 'Ausbildungsrolle', explanation: 'Wählen, ob dieses Gerät von einem Schüler, einem Fluglehrer oder nicht für die Ausbildung genutzt wird. Die Rolle wird auf diesem Gerät selbst angegeben und nicht gegen ein Konto oder eine Lizenz geprüft. Sie bestimmt nur, welche Aktionen das Gegenzeichnungs-Feld anbietet.' },
  },
  trainingName: {
    en: { label: 'Training name', explanation: 'The name written into submission and decision files and the review record. It is self-declared and unverified; it does not prove who you are.' },
    de: { label: 'Name in der Ausbildung', explanation: 'Der Name, der in Einreichungs- und Entscheidungsdateien und im Prüfprotokoll steht. Er wird selbst angegeben und nicht verifiziert; er beweist nicht, wer Sie sind.' },
  },
  trainingDecisionFile: {
    en: { label: 'Instructor decision file', explanation: 'The decision file is the JSON file your instructor saved after counter-signing or returning your plan. It is read on this device, works offline and nothing is uploaded.' },
    de: { label: 'Entscheidungsdatei des Fluglehrers', explanation: 'Die Entscheidungsdatei ist die JSON-Datei, die Ihr Fluglehrer nach dem Gegenzeichnen oder Zurückgeben Ihres Plans gespeichert hat. Sie wird auf diesem Gerät gelesen, funktioniert offline und es wird nichts hochgeladen.' },
  },
  trainingKeyCompare: {
    en: { label: 'Key comparison in person', explanation: 'The key is shown on the instructor device and in the decision file. Only comparing it in person or by a channel you trust shows that the file comes from that instructor; a file alone cannot prove it. Trust the key only after it matched. This is a local check, not an authenticated identity or a legal signature.' },
    de: { label: 'Schlüsselvergleich vor Ort', explanation: 'Der Schlüssel wird auf dem Gerät des Fluglehrers und in der Entscheidungsdatei angezeigt. Nur der Vergleich vor Ort oder über einen vertrauenswürdigen Weg zeigt, dass die Datei von diesem Fluglehrer stammt; die Datei allein kann das nicht belegen. Den Schlüssel erst vertrauen, wenn er übereinstimmt. Das ist eine lokale Prüfung, keine authentifizierte Identität und keine rechtsgültige Unterschrift.' },
  },
  fleetProfileStatus: {
    en: { label: 'Profile status', explanation: 'Draft profiles have not been verified by the user. Verified profiles have a recorded sign-off; verification can expire and then requires re-verification. Selecting a draft or expired profile in Mass & Balance asks for acknowledgement before it loads; calculations with a draft profile show a draft warning. The CRIT-UI-001 gate blocks save, export and Briefing Pack printing until unverified data is acknowledged.' },
    de: { label: 'Profilstatus', explanation: 'Entwürfe wurden vom Nutzer noch nicht verifiziert. Verifizierte Profile haben eine dokumentierte Bestätigung; diese kann ablaufen und erfordert dann eine erneute Verifizierung. Die Auswahl eines Entwurfs oder abgelaufenen Profils in Masse und Schwerpunkt verlangt vor dem Laden eine Bestätigung; Berechnungen mit einem Entwurf zeigen eine Entwurfswarnung. Die Abfrage CRIT-UI-001 sperrt Speichern, Export und Drucken des Briefing Packs, bis nicht verifizierte Daten bestätigt sind.' },
  },
  fleetBackupRestore: {
    en: { label: 'Restore fleet backup', explanation: 'Choose a bulk fleet JSON backup exported from Privacy. Restore adds aircraft as unverified drafts after review; existing aircraft and preparation are not replaced. The file is read locally on this device.' },
    de: { label: 'Flottensicherung wiederherstellen', explanation: 'Eine unter Datenschutz exportierte JSON-Flottensicherung auswählen. Nach der Prüfung fügt die Wiederherstellung Flugzeuge als nicht verifizierte Entwürfe hinzu; bestehende Flugzeuge und Vorbereitungen werden nicht ersetzt. Die Datei wird lokal auf diesem Gerät gelesen.' },
  },
  fleetTableImport: {
    en: { label: 'Supply POH performance tables', explanation: 'Enter the performance tables from your aircraft’s POH/AFM in the aircraft wizard or editor, or in an exchange JSON imported as a draft. AeroDash supplies no performance values. Review the points, units and source before verification.' },
    de: { label: 'POH-Flugleistungstabellen bereitstellen', explanation: 'Die Flugleistungstabellen aus dem POH/AFM Ihres Flugzeugs im Flugzeug-Assistenten oder -Editor eintragen, oder in einer als Entwurf importierten Austauschdatei im JSON-Format. AeroDash liefert keine Flugleistungswerte. Punkte, Einheiten und Quelle vor der Verifizierung prüfen.' },
  },
  annotationResult: {
    en: { label: 'Note result', explanation: 'The result or warning this note belongs to. The note is shown next to it. It is advisory and never clears or changes the result or a warning.' },
    de: { label: 'Ergebnis der Notiz', explanation: 'Das Ergebnis oder die Warnung, zu der die Notiz gehört. Die Notiz wird daneben angezeigt. Sie ist ein Hinweis und löscht oder ändert weder das Ergebnis noch eine Warnung.' },
  },
  annotationAuthor: {
    en: { label: 'Note author', explanation: 'The name shown with the note. It is self-declared and unverified, and stored only on this device.' },
    de: { label: 'Autor der Notiz', explanation: 'Der Name, der bei der Notiz angezeigt wird. Er wird selbst angegeben, nicht verifiziert und nur auf diesem Gerät gespeichert.' },
  },
  annotationNote: {
    en: { label: 'Note text', explanation: 'Your advisory teaching note for the selected result. It is stored on this device only and is not part of the calculation.' },
    de: { label: 'Notiztext', explanation: 'Ihre beratende Lehrnotiz zum gewählten Ergebnis. Sie wird nur auf diesem Gerät gespeichert und ist nicht Teil der Berechnung.' },
  },
  handoverSave: {
    en: { label: 'Handover file contents', explanation: 'Saves the entries as typed, with the loading weights, as a JSON file on this device. Anyone can edit it. The file is unreviewed and unsigned and carries no instructor approval. If entries are unverified, saving asks you to acknowledge that first.' },
    de: { label: 'Inhalt der Übergabedatei', explanation: 'Speichert die Eingaben wie getippt, mit den Beladungsgewichten, als JSON-Datei auf diesem Gerät. Jeder kann sie ändern. Die Datei ist ungeprüft und unsigniert und enthält keine Freigabe eines Fluglehrers. Sind Eingaben unverifiziert, müssen Sie das vor dem Speichern bestätigen.' },
  },
  handoverOpen: {
    en: { label: 'Handover file import', explanation: 'Replaces the current loading and entries with those in the file. A file larger than 256 KB, for another aircraft or station layout, or with an approval field is refused and nothing is imported. Imported values count as unverified for the Briefing Pack, Save and Export until you verify them again. Acknowledgements are not imported and the file carries no instructor approval.' },
    de: { label: 'Import der Übergabedatei', explanation: 'Ersetzt die aktuelle Beladung und die Eingaben durch die der Datei. Eine Datei über 256 KB, für ein anderes Flugzeug oder eine andere Stationsaufteilung oder mit einem Freigabefeld wird abgelehnt und nichts wird importiert. Importierte Werte gelten für Briefing Pack, Speichern und Export als unverifiziert, bis Sie sie erneut verifizieren. Bestätigungen werden nicht importiert und die Datei enthält keine Freigabe eines Fluglehrers.' },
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

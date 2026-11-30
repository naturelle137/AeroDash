# AeroDash-Benutzerhandbuch

[English](README.md)

AeroDash unterstützt die Flugvorbereitung und ist kein zertifiziertes Luftfahrtgerät. Der verantwortliche Luftfahrzeugführer muss Eingaben und Ergebnisse anhand des offiziellen POH/AFM des konkreten Flugzeugs prüfen und vorgeschriebenes Wetter, NOTAMs und Briefing aus offiziellen Quellen einholen. Siehe [Haftungsausschluss](../../DISCLAIMER.md) und [Annahmen](../../ASSUMPTIONS.md). Die Profilverifizierung dokumentiert die eigene Prüfung; sie ist keine unabhängige Validierung oder Freigabe.

## 1. Flugzeug hinzufügen und prüfen

Unter **Fleet** ein Flugzeug anlegen oder eine eigene Austauschdatei im JSON-Format importieren. Ein Flotten-Backup lässt sich nach Prüfung seines Inhalts ebenfalls wiederherstellen; wiederhergestellte Profile sind Draft. Der Import bestätigt nicht die Richtigkeit. Kennzeichen, Wägebericht, Stationen, Grenzwerte, Schwerpunktbereich, Kraftstoffdaten sowie Leistungstabellen und deren Quelleneinheiten mit den Unterlagen des tatsächlichen Flugzeugs vergleichen. Fleet zeigt importierte Tabellenpunkte in Original- und normalisierten Einheiten. Flugzeugspezifische Standard-Leistungstabellen werden nicht mitgeliefert.

**Verify** erst nach der Prüfung verwenden; Initialen, POH/AFM-Revision und Prüfdatum eingeben. Bei Aufforderung erneut prüfen, insbesondere nach geändertem Wägebericht (auch wenn ein im Voraus erfasster Bericht gültig wird) oder abgelaufener Bestätigung. Draft, nicht zugeordnete oder abgelaufene Daten sind ungeprüft; eine Profiländerung kann erneute Prüfung erfordern. Flugzeug für die Flugvorbereitung auswählen. Für eine separate Kopie lokaler Profile ein Flotten-Backup exportieren.

## 2. Beladung und Schwerpunkt prüfen

In **Flight Preparation** die passende Kategorie wählen und Insassen, Gepäck und Tankmengen für die tatsächliche Beladung eingeben. Angezeigte Einheiten und nicht ausfliegbaren Kraftstoff prüfen; fehlende oder ungültige Eingaben korrigieren. Massenlimits, Schwerpunktdiagramm und alle Hinweise prüfen. Ein leerer optionaler Sitz ist etwas anderes als ein Insasse ohne Massenangabe. Der Endpunkt nach Verbrauch des gesamten nutzbaren Kraftstoffs ist weder die flugspezifische Ankunft noch eine Landeeignungsbewertung. Änderungen an Beladung, Kategorie oder Flugzeug aktualisieren oder verwerfen abhängige Ergebnisse.

## 3. Kraftstoff oder elektrische Energie planen

Bei Verbrennern eine manuelle Kraftstoffplanungsmethode wählen. Die zeitbasierte Planung nutzt ausdrücklich eingegebenen Durchschnittsverbrauch, Flugzeit und Reserve; sie nimmt konstanten Verbrauch an und gibt keine regulatorische Mindestreserve vor. Die direkte Eingabe der Trip-Fuel-Masse benötigt keine zeitbasierte Ausdauer- oder Reserveplanung. Nicht ausfliegbarer Kraftstoff und in der Kategorie nicht verfügbare Tanks zählen nicht zum nutzbaren Vorrat. Zuerst eine gültige Beladung eingeben. Angezeigte Ankunftsmasse, Restkraftstoff und Reservewarnung prüfen; die Schätzung ist keine Landefreigabe. Der Ankunftsschwerpunkt benötigt unterstützte Tankgeometrie und bei mehreren verfügbaren Tanks eine ausdrücklich gewählte vollständige benannte Verbrauchsreihenfolge. Fehlt das Ergebnis, den angezeigten Grund lesen und keinen Schwerpunkt annehmen.

Bei einem Elektroprofil verfügbare Energie und mittlere Leistung sowie für die Flugbilanz die Flugzeit eingeben. Ausdauer und Reservemarge sind Schätzungen. Manuelle Kraftstoffplanung wird bei Flugzeugwechsel oder erneutem Öffnen der Ansicht zurückgesetzt; Eingaben erneut vornehmen und prüfen.

## 4. Wetter, Piste und Leistung

Wetter kann online auf Anfrage METAR und TAF abrufen und ausgewählte Vorhersagen sowie manuelle Eingaben anbieten. Station, Beobachtungs- oder Ausgabezeit, Gültigkeit, Quelle und Warnungen prüfen. Meldungen können fehlen, veraltet oder nicht unterstützt sein. Dienste und Modellvorhersagen sind Orientierungshilfen und kein offizielles Briefing; vorgeschriebene Informationen aus autorisierten Quellen beziehen. Angebotene Werte ausdrücklich auswählen und automatisch angezeigte ungeprüfte Beobachtungswerte kontrollieren. Manuelle Eingaben bleiben offline möglich.

In Performance Temperatur und entweder Druckhöhe direkt eingeben oder die Methode mit QNH und Platzhöhe wählen. Eine **manuelle Piste** mit deklariertem TORA, LDA, Platzhöhe, Oberfläche und jeweiligen Einheiten eingeben und speichern. Sie ist eine Pilotenangabe, kein mit Flugplatzdaten validierter Datensatz. Angeben, ob Pistenrichtung und manuelle Windrichtung rechtweisend oder missweisend sind; abgerufener METAR-, TAF- und Modellwind ist rechtweisend. Abweichende Bezüge werden nur mit einer selbst eingegebenen Missweisung umgerechnet (ungeprüft, kein eingebauter Wert). Sonst werden die Windkomponenten als mit nicht abgeglichenen Bezügen berechnet markiert. Der Hindernisgradient ist reine Geometrie und belegt keine Hindernisfreiheit.

Der Start verwendet die gültige Startmasse aus M&B; die Landung verwendet die gültige Ankunftsmasse aus der Kraftstoffplanung. Fehlende Eingaben können eine Phase blockieren. Tabellenstrecken und verfügbare Korrekturen mit dem Flughandbuch vergleichen. Rohe Tabellenstrecken sind unkorrigiert. Korrekturen und Pistenvergleiche hängen von unterstützten Quellen und Eingaben ab; ein unvollständiger Vergleich belegt keine ausreichende Pistenlänge. Selbst eingegebene Korrekturen und Wetterwerte müssen geprüft werden. Geschlossene Datenlücken und extrapolierte Strecken sind als **ESTIMATED** markiert; unterstützte manuelle Werte haben Vorrang. Extrapolation verlangt eine ausdrückliche Bestätigung für die aktuellen Eingaben und kann außerhalb unterstützter Grenzen blockiert sein. Diese Bestätigung ist keine Betriebsfreigabe.

## 5. Warnungen, Einheiten und Briefing

Eingabefehler und kritische Warnungen lesen und beheben, bevor Ergebnisse verwendet werden. Warnungen weisen auf zu prüfende Zustände hin; eine Bestätigung macht Daten weder richtig noch ersetzt sie die Entscheidung des Piloten. Draft-, abgelaufene oder nicht zugeordnete Profildaten und zutreffende externe Werte können als ungeprüft gekennzeichnet sein. Das Briefing markiert betroffene Werte mit **[UNVERIFIED]** und geschätzte Leistungswerte mit **ESTIMATED**. Herkunft, Annahmen und Warnungen zu kleiner Marge oder unvollständigen Korrekturen prüfen.

Einheiten an den jeweiligen Eingaben wählen und bei jedem Ergebnis kontrollieren. Standardwerte in Performance sind unter anderem hPa für QNH, ft für Druck- und Platzhöhe sowie m für Pistenlängen; unterstützte Auswahlen behalten ihre expliziten Einheiten. Quelleneinheiten der Tabellen können von Anzeigeeinheiten abweichen: vor der Verifizierung beides prüfen.

Das **Briefing Pack** öffnen, sobald es verfügbar ist. Aktuellen Stand und Warnungen prüfen; bei Aufforderung ungeprüfte Daten oder eine kleine Sicherheitsmarge bestätigen oder zur Korrektur zurückkehren. Über den Browser drucken oder das lokal erzeugte PDF herunterladen. Änderungen an der Vorbereitung verwerfen eine offene Vorschau: vor Druck oder Download erneut öffnen und prüfen. Das Paket dokumentiert die aktuelle Vorbereitung und ist keine Flugfreigabe. Eine optionale Schülerübergabe dokumentiert keine Freigabe durch einen Fluglehrer.

## 6. Offline und lokale Daten

Die Anwendung zuerst online laden, damit die Produktionsversion zwischengespeichert wird, und das Flugzeug auf dem Gerät vorhalten. Danach können Vorbereitung sowie Briefing-Druck und PDF offline funktionieren. Wetterabruf benötigt eine Verbindung; offline ist keine aktuelle entfernte Sicherheitsversionsprüfung möglich. Profile, Sitzungsdaten und Einstellungen liegen im Browser auf diesem Gerät; das Löschen des Browserspeichers kann sie entfernen. Vor Löschen oder Gerätewechsel Backups exportieren. Cloud-Synchronisierung ist derzeit nicht verfügbar.

## 7. Benachrichtigungsreferenz

Benachrichtigungen zeigen einen Code. Die Tabelle nennt jeden Code, den die App anzeigen kann, mit Bedeutung, Auslöser und Prüfmöglichkeiten. Die Schwere steckt im Code (CRIT kritisch, ERR Fehler, WARN Warnung, INFO Information). Eine Benachrichtigung macht ein Ergebnis weder richtig noch gibt sie es frei; mit dem POH/AFM des Flugzeugs und offiziellen Quellen vergleichen.

| Code | Bedeutung | Wann sie erscheint | Was geprüft werden kann |
| --- | --- | --- | --- |
| `CRIT-MB-001` | Schwerpunkt außerhalb der Flugzeughüllkurve | Der berechnete Schwerpunkt liegt außerhalb der im Profil definierten Hüllkurve. | Beladung, Hebelarme und Hüllkurve im Profil gegen das POH/AFM. |
| `CRIT-MB-002` | Höchstzulässige Startmasse überschritten | Die Gesamtmasse überschreitet die MTOM des Profils. | Massen von Insassen, Gepäck und Kraftstoff samt Einheiten; die MTOM im Profil. |
| `CRIT-MB-003` | Schwerpunktwanderung verlässt die Hüllkurve beim Kraftstoffverbrauch | Die Trendlinie oder der Verbrauchsbereich des Schwerpunkts verlässt die Hüllkurve an irgendeiner Stelle. | Tankfüllungen, Verbrauchsfolge und Hüllkurvendiagramm. |
| `CRIT-MB-004` | Höchstzulässige Masse ohne Kraftstoff überschritten | Die Masse ohne Kraftstoff überschreitet die MZFM des Profils. | Beladung ohne Kraftstoff und die MZFM im Profil. |
| `CRIT-PF-002` | Piste für die erforderliche Strecke nicht ausreichend | Die betrieblich erforderliche Strecke überschreitet die verfügbare Strecke (TORA oder LDA). | Deklarierte Pistenwerte, Tabellenstrecken, Korrekturen und Sicherheitsfaktor. |
| `CRIT-SYS-001` | Kein gültiger Wägebericht | Das Flugzeugprofil enthält keinen heute (UTC) gültigen Wägebericht, oder mehrere haben dasselbe späteste Gültig-ab-Datum. Ein im Voraus erfasster Bericht wird erst ab seinem Gültig-ab-Datum verwendet. | Die Wägeberichte des Flugzeugs in Fleet. |
| `CRIT-SYS-002` | Berechnung unerwartet fehlgeschlagen | Die Berechnung von Masse und Schwerpunkt hat einen unerwarteten Fehler ausgelöst. | Eingaben und Profildaten; korrigieren und erneut versuchen. |
| `CRIT-UI-001` | Ungeprüfte Daten vorhanden | Speichern oder Export werden verwendet, während die Verifizierung des Profils nicht aktuell ist (Entwurf, nicht zugeordnet oder abgelaufen), oder das Briefing Pack enthält als [UNVERIFIED] markierte Werte. Diese Aktionen bleiben bis zur Bestätigung gesperrt. | Prüfstatus des Profils und etwaige [UNVERIFIED]-Werte; Profil nach Prüfung der Daten verifizieren oder zurückgehen und korrigieren. In der Briefing-Pack-Bestätigung listet **Review unverified data** jeden [UNVERIFIED]-Wert mit Einheit und Quelle; Ansehen bestätigt nichts. |
| `CRIT-UI-002` | Niedriger Sicherheitsfaktor | Druck oder PDF-Export des Briefing Packs werden mit einem Sicherheitsfaktor unter dem größeren Wert aus POH-Minimum und Grundwert (Start 1,25, Landung 1,43) verwendet. Diese Aktionen bleiben bis zur Bestätigung gesperrt. | Gewählter Sicherheitsfaktor und der Faktor im POH/AFM; oder zurückgehen und korrigieren. |
| `CRIT-WX-001` | Wind oder Böe überschreitet einen gespeicherten Grenzwert | Eine Wind- oder Böenkomponente überschreitet einen gespeicherten Limit-Wert. | Windeingaben und Richtungsbezug; Grenzwert und Quelle im Profil. |
| `ERR-SYS-001` | Eingabevalidierung fehlgeschlagen | Eine Eingabe besteht die Validierung nicht. Die Meldung nennt Feld oder Tank und den Grund. | Den genannten Eintrag, seine Einheit und den gültigen Bereich; Tankfüllungen unterhalb des nicht ausfliegbaren Kraftstoffs. |
| `INFO-AC-001` | Flugzeugprofil beim Laden übersprungen | Ein gespeichertes Profil konnte nicht migriert oder gelesen werden und wurde übersprungen, nicht gelöscht. | Die Details der Meldung; Profil bei Bedarf aus einem Backup erneut importieren. |
| `INFO-SYS-001` | Update verfügbar oder gespeicherte Sitzung nicht wiederhergestellt | Eine neue App-Version wurde erkannt und bietet ein Neuladen an, oder gespeicherte Vorbereitungsdaten wurden nicht wiederhergestellt (neuere App-Version oder beschädigte Daten). | Bei Gelegenheit neu laden; Vorbereitungsdaten erneut eingeben, falls sie nicht wiederhergestellt wurden. |
| `WARN-AC-001` | Doppelte Kennung | Die Kennung existiert bereits in der Flotte. | Die Kennung jedes Profils. |
| `WARN-AC-002` | Entwurfsprofil in Verwendung | Eine Berechnung nutzt ein ungeprüftes Entwurfsprofil (Draft). | Das Profil gegen das POH/AFM prüfen, dann in Fleet verifizieren. |
| `WARN-FE-001` | Kraftstoff für den geplanten Flug nicht ausreichend | Die geplante Flugzeit einschließlich Reserve überschreitet die berechnete Flugdauer. | Flugdauer, Verbrauch, Reserve und verfügbarer Kraftstoff. |
| `WARN-FE-002` | Unbekannte Kraftstoffsorte | Die erste zulässige Kraftstoffsorte eines Tanks fehlt oder wird nicht erkannt; es wird eine konservative Ersatzdichte verwendet. | Zulässige Kraftstoffsorte im Profil und die resultierende Kraftstoffmasse. |
| `WARN-MB-005` | Stationsgrenze überschritten | Die Beladung einer Station überschreitet deren definierte Grenze. | Beladung und Einheit der genannten Station gegen die Profilgrenze. |
| `WARN-PF-001` | Ungeprüfte Hindernisdaten in Verwendung | Ein vom Piloten definiertes Hindernis ist aktiv. | Entfernung und Höhe des Hindernisses gegen offizielle Quellen. |
| `WARN-PF-002` | Sicherheitsfaktor unter dem empfohlenen Minimum | Der gewählte Sicherheitsfaktor liegt unter dem größeren Wert aus POH-Vorgabe und Grundwert (Start 1,25, Landung 1,43). | Gewählter Sicherheitsfaktor und der Faktor im POH/AFM. |
| `WARN-UI-001` | Eingabe außerhalb des Standardbereichs | QNH außerhalb 950–1100 hPa, Temperatur außerhalb −40–50 °C oder eine andere Eingabe außerhalb ihres üblichen Betriebsbereichs. Die Meldung nennt die Eingabe. | Den eingegebenen Wert und seine Einheit. |
| `WARN-UQ-001` | Insassenstation mit Masse null | Eine erforderliche Insassenstation hat die Masse null. Die Meldung nennt die Station. | Ob die Station besetzt ist; die eingegebene Masse. |
| `WARN-WX-001` | Wind oder Böe überschreitet einen demonstrierten Grenzwert | Eine Wind- oder Böenkomponente überschreitet einen gespeicherten Demonstrated-Wert. | Windeingaben und Richtungsbezug; Grenzwert und Quelle im Profil. |

Bei elektrischen Flugzeugen werden Energie, Leistung, Flugzeit und Reserve im lokalen Flugzeugentwurf gespeichert und in Übergabedateien übernommen. Wiederhergestellte Eingaben müssen geprüft werden; Ergebnisse und Bestätigungen werden nicht gespeichert. Das Löschen des Entwurfs entfernt diese Eingaben.

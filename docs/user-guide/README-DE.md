# AeroDash-Benutzerhandbuch

[English](README.md)

AeroDash unterstützt die Flugvorbereitung und ist kein zertifiziertes Luftfahrtgerät. Der verantwortliche Luftfahrzeugführer muss Eingaben und Ergebnisse anhand des offiziellen POH/AFM des konkreten Flugzeugs prüfen und vorgeschriebenes Wetter, NOTAMs und Briefing aus offiziellen Quellen einholen. Siehe [Haftungsausschluss](../../DISCLAIMER.md) und [Annahmen](../../ASSUMPTIONS.md). Die Profilverifizierung dokumentiert die eigene Prüfung; sie ist keine unabhängige Validierung oder Freigabe.

## 1. Flugzeug hinzufügen und prüfen

Unter **Fleet** ein Flugzeug anlegen oder eine eigene Austauschdatei im JSON-Format importieren. Ein Flotten-Backup lässt sich nach Prüfung seines Inhalts ebenfalls wiederherstellen; wiederhergestellte Profile sind Draft. Der Import bestätigt nicht die Richtigkeit. Kennzeichen, Wägebericht, Stationen, Grenzwerte, Schwerpunktbereich, Kraftstoffdaten sowie Leistungstabellen und deren Quelleneinheiten mit den Unterlagen des tatsächlichen Flugzeugs vergleichen. Fleet zeigt importierte Tabellenpunkte in Original- und normalisierten Einheiten. Flugzeugspezifische Standard-Leistungstabellen werden nicht mitgeliefert.

**Verify** erst nach der Prüfung verwenden; Initialen, POH/AFM-Revision und Prüfdatum eingeben. Bei Aufforderung erneut prüfen, insbesondere nach geändertem Wägebericht oder abgelaufener Bestätigung. Draft, nicht zugeordnete oder abgelaufene Daten sind ungeprüft; eine Profiländerung kann erneute Prüfung erfordern. Flugzeug für die Flugvorbereitung auswählen. Für eine separate Kopie lokaler Profile ein Flotten-Backup exportieren.

## 2. Beladung und Schwerpunkt prüfen

In **Flight Preparation** die passende Kategorie wählen und Insassen, Gepäck und Tankmengen für die tatsächliche Beladung eingeben. Angezeigte Einheiten und nicht ausfliegbaren Kraftstoff prüfen; fehlende oder ungültige Eingaben korrigieren. Massenlimits, Schwerpunktdiagramm und alle Hinweise prüfen. Ein leerer optionaler Sitz ist etwas anderes als ein Insasse ohne Massenangabe. Der Endpunkt nach Verbrauch des gesamten nutzbaren Kraftstoffs ist weder die flugspezifische Ankunft noch eine Landeeignungsbewertung. Änderungen an Beladung, Kategorie oder Flugzeug aktualisieren oder verwerfen abhängige Ergebnisse.

## 3. Kraftstoff oder elektrische Energie planen

Bei Verbrennern eine manuelle Kraftstoffplanungsmethode wählen. Die zeitbasierte Planung nutzt ausdrücklich eingegebenen Durchschnittsverbrauch, Flugzeit und Reserve; sie nimmt konstanten Verbrauch an und gibt keine regulatorische Mindestreserve vor. Die direkte Eingabe der Trip-Fuel-Masse benötigt keine zeitbasierte Ausdauer- oder Reserveplanung. Nicht ausfliegbarer Kraftstoff und in der Kategorie nicht verfügbare Tanks zählen nicht zum nutzbaren Vorrat. Zuerst eine gültige Beladung eingeben. Angezeigte Ankunftsmasse, Restkraftstoff und Reservewarnung prüfen; die Schätzung ist keine Landefreigabe. Der Ankunftsschwerpunkt benötigt unterstützte Tankgeometrie und bei mehreren verfügbaren Tanks eine ausdrücklich gewählte vollständige benannte Verbrauchsreihenfolge. Fehlt das Ergebnis, den angezeigten Grund lesen und keinen Schwerpunkt annehmen.

Bei einem Elektroprofil verfügbare Energie und mittlere Leistung sowie für die Flugbilanz die Flugzeit eingeben. Ausdauer und Reservemarge sind Schätzungen. Manuelle Kraftstoffplanung wird bei Flugzeugwechsel oder erneutem Öffnen der Ansicht zurückgesetzt; Eingaben erneut vornehmen und prüfen.

## 4. Wetter, Piste und Leistung

Wetter kann online auf Anfrage METAR und TAF abrufen und ausgewählte Vorhersagen sowie manuelle Eingaben anbieten. Station, Beobachtungs- oder Ausgabezeit, Gültigkeit, Quelle und Warnungen prüfen. Meldungen können fehlen, veraltet oder nicht unterstützt sein. Dienste und Modellvorhersagen sind Orientierungshilfen und kein offizielles Briefing; vorgeschriebene Informationen aus autorisierten Quellen beziehen. Angebotene Werte ausdrücklich auswählen und automatisch angezeigte ungeprüfte Beobachtungswerte kontrollieren. Manuelle Eingaben bleiben offline möglich.

In Performance Temperatur und entweder Druckhöhe direkt eingeben oder die Methode mit QNH und Platzhöhe wählen. Eine **manuelle Piste** mit deklariertem TORA, LDA, Platzhöhe, Oberfläche und jeweiligen Einheiten eingeben und speichern. Sie ist eine Pilotenangabe, kein mit Flugplatzdaten validierter Datensatz. Für angezeigte Windkomponenten müssen Pistenrichtung und Wind denselben Richtungsbezug verwenden. Der Hindernisgradient ist reine Geometrie und belegt keine Hindernisfreiheit.

Der Start verwendet die gültige Startmasse aus M&B; die Landung verwendet die gültige Ankunftsmasse aus der Kraftstoffplanung. Fehlende Eingaben können eine Phase blockieren. Tabellenstrecken und verfügbare Korrekturen mit dem Flughandbuch vergleichen. Rohe Tabellenstrecken sind unkorrigiert. Korrekturen und Pistenvergleiche hängen von unterstützten Quellen und Eingaben ab; ein unvollständiger Vergleich belegt keine ausreichende Pistenlänge. Selbst eingegebene Korrekturen und Wetterwerte müssen geprüft werden. Geschlossene Datenlücken und extrapolierte Strecken sind als **ESTIMATED** markiert; unterstützte manuelle Werte haben Vorrang. Extrapolation verlangt eine ausdrückliche Bestätigung für die aktuellen Eingaben und kann außerhalb unterstützter Grenzen blockiert sein. Diese Bestätigung ist keine Betriebsfreigabe.

## 5. Warnungen, Einheiten und Briefing

Eingabefehler und kritische Warnungen lesen und beheben, bevor Ergebnisse verwendet werden. Warnungen weisen auf zu prüfende Zustände hin; eine Bestätigung macht Daten weder richtig noch ersetzt sie die Entscheidung des Piloten. Draft-, abgelaufene oder nicht zugeordnete Profildaten und zutreffende externe Werte können als ungeprüft gekennzeichnet sein. Das Briefing markiert betroffene Werte mit **[UNVERIFIED]** und geschätzte Leistungswerte mit **ESTIMATED**. Herkunft, Annahmen und Warnungen zu kleiner Marge oder unvollständigen Korrekturen prüfen.

Einheiten an den jeweiligen Eingaben wählen und bei jedem Ergebnis kontrollieren. Standardwerte in Performance sind unter anderem hPa für QNH, ft für Druck- und Platzhöhe sowie m für Pistenlängen; unterstützte Auswahlen behalten ihre expliziten Einheiten. Quelleneinheiten der Tabellen können von Anzeigeeinheiten abweichen: vor der Verifizierung beides prüfen.

Das **Briefing Pack** öffnen, sobald es verfügbar ist. Aktuellen Stand und Warnungen prüfen; bei Aufforderung ungeprüfte Daten oder eine kleine Sicherheitsmarge bestätigen oder zur Korrektur zurückkehren. Über den Browser drucken oder das lokal erzeugte PDF herunterladen. Änderungen an der Vorbereitung verwerfen eine offene Vorschau: vor Druck oder Download erneut öffnen und prüfen. Das Paket dokumentiert die aktuelle Vorbereitung und ist keine Flugfreigabe. Eine optionale Schülerübergabe dokumentiert keine Freigabe durch einen Fluglehrer.

## 6. Offline und lokale Daten

Die Anwendung zuerst online laden, damit die Produktionsversion zwischengespeichert wird, und das Flugzeug auf dem Gerät vorhalten. Danach können Vorbereitung sowie Briefing-Druck und PDF offline funktionieren. Wetterabruf benötigt eine Verbindung; offline ist keine aktuelle entfernte Sicherheitsversionsprüfung möglich. Profile, Sitzungsdaten und Einstellungen liegen im Browser auf diesem Gerät; das Löschen des Browserspeichers kann sie entfernen. Vor Löschen oder Gerätewechsel Backups exportieren. Cloud-Synchronisierung ist derzeit nicht verfügbar.

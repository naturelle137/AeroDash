import { defineMessages } from '../define-messages'

export const pages = defineMessages({
  en: {
    // Settings
    'pg.settings.title': 'Settings',
    'pg.settings.account': 'Account',
    'pg.settings.status.signed-out': 'You are not signed in.',
    'pg.settings.status.signing-in': 'Signing in…',
    'pg.settings.status.signed-in': 'You are signed in.',
    'pg.settings.status.expired': 'Your sign-in expired. Sign in again to continue.',
    'pg.settings.status.error': 'Sign-in failed. Try again.',
    'pg.settings.signedInAs': 'Signed in as',
    'pg.settings.pilot': 'Pilot',
    'pg.settings.workspace': 'Workspace',
    'pg.settings.signOut': 'Sign out',
    'pg.settings.signIn': 'Sign in',
    'pg.settings.note':
      'Signing out removes the offline copy of organization aircraft from this device. Signing in does not upload your local fleet; synchronisation is off until you switch it on below. AeroDash works the same offline and without an account.',

    // About
    'pg.about.title': 'About AeroDash',
    'pg.about.version': 'Version',
    'pg.about.releaseDate': 'Release date',
    'pg.about.unknown': 'unknown',
    'pg.about.disclaimer': 'Disclaimer / Haftungsausschluss',
    'pg.about.help': 'Help',

    // Disclaimer switch
    'pg.disclaimer.languageSuffix': ' / Language',

    // Contribute
    'pg.contrib.heading.category': 'Help us improve AeroDash',
    'pg.contrib.heading.defect': 'Report a defect',
    'pg.contrib.heading.feature': 'Request a feature',
    'pg.contrib.heading.security': 'Report a security vulnerability',
    'pg.contrib.intro':
      "Found something that doesn't work? Have an idea for an improvement? Noticed a security concern? Pick the closest match below — we'll guide you through what to write, then hand off to GitHub for submission.",
    'pg.contrib.handoff': 'Your report was handed to GitHub and has been cleared here. Submit it there to send it.',
    'pg.contrib.popupBlocked': 'Your browser blocked the new tab. Open this link in a new tab to finish submitting on GitHub:',
    'pg.contrib.popupLink': 'Open GitHub submission ↗',

    'pg.contrib.grid.aria': 'Pick a contribution category',
    'pg.contrib.grid.defect.label': 'Report a defect',
    'pg.contrib.grid.defect.summary': "Something doesn't work the way it should.",
    'pg.contrib.grid.feature.label': 'Request a feature',
    'pg.contrib.grid.feature.summary': 'Suggest something new or an improvement.',
    'pg.contrib.grid.security.label': 'Report a security vulnerability',
    'pg.contrib.grid.security.summary': "You've found a way the app could be abused.",

    'pg.contrib.form.back': '← Back',
    'pg.contrib.form.submit': 'Open GitHub to submit ↗',
    'pg.contrib.form.submitAria': 'Open GitHub to submit (opens github.com in a new tab)',
    'pg.contrib.form.submitDisabledAria': 'Fill all required fields to enable submission',
    'pg.contrib.form.title': 'Title',
    'pg.contrib.form.titleTooLong': 'Title must be {max} characters or fewer.',
    'pg.contrib.form.advanced': 'Advanced (optional)',
    'pg.contrib.form.offline': 'You need a connection to open GitHub — try again when online.',

    'pg.contrib.bug.intro': "Tell us what happened. We'll move you to GitHub in the next step — you can edit anything before submitting there.",
    'pg.contrib.bug.titleHelp': 'A short summary — what went wrong, in one line.',
    'pg.contrib.bug.description': 'Bug description',
    'pg.contrib.bug.descriptionHelp': 'What happened? Be as detailed as you can.',
    'pg.contrib.bug.descriptionPlaceholder': 'When calculating x, the moment arm was y.',
    'pg.contrib.bug.reproduction': 'Steps to reproduce',
    'pg.contrib.bug.reproductionHelp': 'How can someone else make the same thing happen?',
    'pg.contrib.bug.reproductionPlaceholder': '1. Go to page ...\n2. Enter ...\n3. Select ...\n4. Click on ...',
    'pg.contrib.bug.severity': 'Severity & safety relevance',
    'pg.contrib.bug.severityHelp': 'How badly did this affect you?',
    'pg.contrib.bug.choose': 'Choose…',
    'pg.contrib.bug.sev.minor': 'Minor: Cosmetic or minor workaround available',
    'pg.contrib.bug.sev.major': 'Major: Core functionality impaired, no workaround',
    'pg.contrib.bug.sev.critical': 'CRITICAL: Incorrect calculations/data (Safety Hazard!)',
    'pg.contrib.bug.sev.blocker': 'Blocker: App does not start / Crash',
    'pg.contrib.bug.environment': 'Environment',
    'pg.contrib.bug.environmentHelp': 'Browser, OS, device. We auto-fill what we can detect; please add anything missing.',
    'pg.contrib.bug.hazard': 'Safety hazard reference',
    'pg.contrib.bug.hazardHelp': 'Skip if unsure — leave blank. Format: H-XXX.',

    'pg.contrib.feat.intro': "Tell us your idea. We'll move you to GitHub in the next step — you can edit anything before submitting there.",
    'pg.contrib.feat.titleHelp': 'A short summary of the idea, in one line.',
    'pg.contrib.feat.problem': 'Problem statement / use case',
    'pg.contrib.feat.problemHelp': 'What are you trying to do? Try the form: "As a pilot, I want to … so that …".',
    'pg.contrib.feat.problemPlaceholder': 'As a pilot, I want to ... so that ...',
    'pg.contrib.feat.solution': 'Proposed solution',
    'pg.contrib.feat.solutionHelp': 'How could AeroDash help? Describe your ideal version.',
    'pg.contrib.feat.dod': 'Definition of Done / checklist',
    'pg.contrib.feat.dodHelp': 'What would need to be done for this to be "finished"? A short checklist is fine.',
    'pg.contrib.feat.req': 'Related requirement',
    'pg.contrib.feat.reqHelp': 'Skip if unsure. Format: REQ-SYS-XXX.',
    'pg.contrib.feat.safety': 'Potential safety impact',
    'pg.contrib.feat.safetyHelp': "Could this feature affect a Go/No-Go decision? Skip if you don't know.",

    'pg.contrib.sec.title': 'Security reports are handled privately',
    'pg.contrib.sec.body':
      'Security reports go to a form on GitHub that only the maintainers can read — they are not visible in the public issue list. This protects both pilots and the project while we work on a fix.',
    'pg.contrib.sec.bullet1': "Don't post exploit details in a normal bug report — use this path instead.",
    'pg.contrib.sec.bullet2': "We will reach out via the GitHub advisory thread once we've reproduced the issue.",
    'pg.contrib.sec.openAria': 'Open the private security form on GitHub (opens github.com in a new tab)',
    'pg.contrib.sec.open': 'Open the private security form on GitHub ↗',

    'pg.contrib.promo.title': 'How else can you help?',
    'pg.contrib.promo.body':
      "AeroDash is built in the open. Contribution isn't only writing code — telling us what didn't work, suggesting what could work better, improving the wording in the manual, or sharing a real-world flight-prep edge case all directly improve the next version.",
    'pg.contrib.promo.item1': 'Report a defect you noticed.',
    'pg.contrib.promo.item2': 'Suggest a feature.',
    'pg.contrib.promo.item3': 'Improve the documentation.',
    'pg.contrib.promo.item4': 'Share a real-world edge case in a discussion.',
    'pg.contrib.promo.issues': 'Browse open issues ↗',
    'pg.contrib.promo.repo': 'Open the GitHub repository ↗',

    // Privacy
    'pg.priv.title': 'Privacy & Local Data',
    'pg.priv.intro':
      'AeroDash stores your aircraft fleet and saved session entirely on this device. Use the actions below to exercise your data-subject rights — export or full deletion — without leaving the app.',
    'pg.priv.fleetLoadFailed':
      "Your saved fleet could not be read from this device's storage, so the profile count below is unavailable — it does not mean your data is gone. Reload AeroDash and try again before exporting or deleting.",
    'pg.priv.unreadable.one':
      'Warning: 1 profile saved on this device cannot be read by this version of AeroDash and will NOT be included in an export. Update AeroDash to recover it before deleting all data — a wipe erases it permanently.',
    'pg.priv.unreadable.many':
      'Warning: {count} profiles saved on this device cannot be read by this version of AeroDash and will NOT be included in an export. Update AeroDash to recover them before deleting all data — a wipe erases them permanently.',
    'pg.priv.exportNotice': 'Bulk JSON export generated at {at}.',
    'pg.priv.exportOmitted': 'The copy is incomplete: {details}. Recover the unavailable data before deleting it.',
    'pg.priv.unreadableProfile': 'Unreadable aircraft profile',
    'pg.priv.exportFailed': 'Export failed',
    'pg.priv.exportFailedUnknown': 'Export failed: unknown error',
    'pg.priv.wipeFailedUnknown': 'Delete-All-Data failed: unknown error',

    'pg.priv.export.title': 'Bulk JSON Export (Art. 15 / Art. 20)',
    'pg.priv.export.body':
      'Download a local copy of aircraft profiles and saved flight preparations. The nested fleet envelope can be restored separately. Credentials and caches are excluded.',
    'pg.priv.export.count': 'Profiles available: {count}',
    'pg.priv.export.unavailable': 'unavailable',
    'pg.priv.export.personal': 'Download personal data as JSON',
    'pg.priv.export.fleet': 'Download fleet backup for restore',

    'pg.priv.lock.title': 'App Lock (optional)',
    'pg.priv.lock.body1': 'Hides AeroDash behind a passcode on this device, also offline. It is ',
    'pg.priv.lock.notEncryption': 'not encryption',
    'pg.priv.lock.body2':
      ": profiles stay readable in browser storage and in exports, and anyone with browser developer tools or copied browser files can read them. Use your device's own lock and disk encryption for real protection.",
    'pg.priv.lock.limit1': 'Every new tab or reload asks for the passcode; “Lock AeroDash” locks all open tabs.',
    'pg.priv.lock.limit2': 'Export and restore need an unlocked app. Export before locking if you may need a copy.',
    'pg.priv.lock.limit3':
      'A forgotten passcode cannot be recovered: there is no account or backup copy. The only way back is deleting all local data from the lock screen.',
    'pg.priv.lock.current': 'Current passcode',
    'pg.priv.lock.new': 'New passcode',
    'pg.priv.lock.repeat': 'Repeat passcode',
    'pg.priv.lock.remove': 'Remove app lock',
    'pg.priv.lock.enable': 'Enable app lock',
    'pg.priv.lock.now': 'Lock now',
    'pg.priv.lock.mismatch': 'The two passcodes do not match.',
    'pg.priv.lock.enabled': 'App lock enabled. Other open tabs are not locked until you lock them.',
    'pg.priv.lock.tooShort': 'Use a passcode of at least {min} characters.',
    'pg.priv.lock.unsupported': 'This browser cannot create the passcode check, so no lock was set.',
    'pg.priv.lock.refused': 'The browser refused to save the lock; no lock was set.',
    'pg.priv.lock.removed': 'App lock removed.',
    'pg.priv.lock.wrong': 'Wrong passcode.',
    'pg.priv.lock.removeFailed': 'The lock could not be removed in this browser.',

    'pg.priv.wipe.title': 'Delete All Local Data (Art. 17)',
    'pg.priv.wipe.body':
      'Permanently clear every aircraft profile, the saved Mass & Balance session payload, and all AeroDash storage keys (IndexedDB, localStorage, sessionStorage). This action cannot be undone — export first if you may still need the data.',
    'pg.priv.wipe.request': 'Delete all local data…',
    'pg.priv.wipe.noticeUnknown': 'Local data cleared at {at} (profiles removed: count unavailable).',
    'pg.priv.wipe.noticeOne': 'Local data cleared at {at} — 1 aircraft profile removed.',
    'pg.priv.wipe.noticeMany': 'Local data cleared at {at} — {count} aircraft profiles removed.',
    'pg.priv.wipe.incompleteOne':
      "Erasure incomplete — 1 item could not be deleted and may remain on this device. Retry the deletion, then use your browser's “Clear site data” for this site if it still fails.",
    'pg.priv.wipe.incompleteMany':
      "Erasure incomplete — {count} items could not be deleted and may remain on this device. Retry the deletion, then use your browser's “Clear site data” for this site if it still fails.",
    'pg.priv.contribute': 'Report a problem or suggest an improvement →',

    'pg.priv.dialog.title': 'Confirm: delete all local data',
    'pg.priv.dialog.body':
      'You are about to delete every aircraft profile and clear all AeroDash storage on this device. This action cannot be undone.',
    'pg.priv.dialog.loadFailed':
      "Your saved fleet could not be read from this device's storage, so it could not be exported and its contents are unknown here. Deleting now still erases whatever remains — permanently and with no backup. Reload AeroDash and export first if you may still need the data.",
    'pg.priv.dialog.unreadableOne':
      '1 profile on this device cannot be read by this version and is not included in any export. Deleting now destroys it permanently — update AeroDash first to recover it.',
    'pg.priv.dialog.unreadableMany':
      '{count} profiles on this device cannot be read by this version and are not included in any export. Deleting now destroys them permanently — update AeroDash first to recover them.',
    'pg.priv.dialog.confirmPre': 'To confirm, type',
    'pg.priv.dialog.confirmPost': 'exactly into the field below.',
    'pg.priv.dialog.phraseLabel': 'Confirmation phrase',
    'pg.priv.dialog.phraseAria': 'Type the confirmation phrase to enable the delete button',
    'pg.priv.dialog.cancel': 'Cancel',
    'pg.priv.dialog.confirm': 'Delete everything',
  },
  de: {
    'pg.settings.title': 'Einstellungen',
    'pg.settings.account': 'Konto',
    'pg.settings.status.signed-out': 'Du bist nicht angemeldet.',
    'pg.settings.status.signing-in': 'Anmeldung läuft…',
    'pg.settings.status.signed-in': 'Du bist angemeldet.',
    'pg.settings.status.expired': 'Deine Anmeldung ist abgelaufen. Melde dich erneut an, um fortzufahren.',
    'pg.settings.status.error': 'Anmeldung fehlgeschlagen. Versuche es erneut.',
    'pg.settings.signedInAs': 'Angemeldet als',
    'pg.settings.pilot': 'Pilot',
    'pg.settings.workspace': 'Arbeitsbereich',
    'pg.settings.signOut': 'Abmelden',
    'pg.settings.signIn': 'Anmelden',
    'pg.settings.note':
      'Beim Abmelden wird die Offline-Kopie der Organisationsflugzeuge von diesem Gerät entfernt. Beim Anmelden wird deine lokale Flotte nicht hochgeladen; die Synchronisierung bleibt aus, bis du sie unten einschaltest. AeroDash funktioniert offline und ohne Konto genauso.',

    'pg.about.title': 'Über AeroDash',
    'pg.about.version': 'Version',
    'pg.about.releaseDate': 'Veröffentlichungsdatum',
    'pg.about.unknown': 'unbekannt',
    'pg.about.disclaimer': 'Disclaimer / Haftungsausschluss',
    'pg.about.help': 'Hilfe',

    'pg.disclaimer.languageSuffix': ' / Language',

    'pg.contrib.heading.category': 'Hilf uns, AeroDash zu verbessern',
    'pg.contrib.heading.defect': 'Fehler melden',
    'pg.contrib.heading.feature': 'Funktion vorschlagen',
    'pg.contrib.heading.security': 'Sicherheitslücke melden',
    'pg.contrib.intro':
      'Etwas funktioniert nicht? Du hast eine Idee für eine Verbesserung? Dir ist ein Sicherheitsproblem aufgefallen? Wähle unten die passendste Kategorie — wir führen dich durch das, was du schreiben sollst, und übergeben dann zum Absenden an GitHub.',
    'pg.contrib.handoff': 'Deine Meldung wurde an GitHub übergeben und hier gelöscht. Sende sie dort ab, damit sie ankommt.',
    'pg.contrib.popupBlocked': 'Dein Browser hat den neuen Tab blockiert. Öffne diesen Link in einem neuen Tab, um das Absenden auf GitHub abzuschließen:',
    'pg.contrib.popupLink': 'GitHub-Meldung öffnen ↗',

    'pg.contrib.grid.aria': 'Beitragskategorie wählen',
    'pg.contrib.grid.defect.label': 'Fehler melden',
    'pg.contrib.grid.defect.summary': 'Etwas funktioniert nicht so, wie es sollte.',
    'pg.contrib.grid.feature.label': 'Funktion vorschlagen',
    'pg.contrib.grid.feature.summary': 'Schlage etwas Neues oder eine Verbesserung vor.',
    'pg.contrib.grid.security.label': 'Sicherheitslücke melden',
    'pg.contrib.grid.security.summary': 'Du hast einen Weg gefunden, die App zu missbrauchen.',

    'pg.contrib.form.back': '← Zurück',
    'pg.contrib.form.submit': 'GitHub zum Absenden öffnen ↗',
    'pg.contrib.form.submitAria': 'GitHub zum Absenden öffnen (öffnet github.com in einem neuen Tab)',
    'pg.contrib.form.submitDisabledAria': 'Fülle alle Pflichtfelder aus, um das Absenden zu ermöglichen',
    'pg.contrib.form.title': 'Titel',
    'pg.contrib.form.titleTooLong': 'Der Titel darf höchstens {max} Zeichen lang sein.',
    'pg.contrib.form.advanced': 'Erweitert (optional)',
    'pg.contrib.form.offline': 'Zum Öffnen von GitHub brauchst du eine Verbindung — versuche es erneut, wenn du online bist.',

    'pg.contrib.bug.intro': 'Erzähl uns, was passiert ist. Im nächsten Schritt wechselst du zu GitHub — dort kannst du vor dem Absenden alles bearbeiten.',
    'pg.contrib.bug.titleHelp': 'Eine kurze Zusammenfassung — was schiefgelaufen ist, in einer Zeile.',
    'pg.contrib.bug.description': 'Fehlerbeschreibung',
    'pg.contrib.bug.descriptionHelp': 'Was ist passiert? Beschreibe es so genau wie möglich.',
    'pg.contrib.bug.descriptionPlaceholder': 'Bei der Berechnung von x war der Hebelarm y.',
    'pg.contrib.bug.reproduction': 'Schritte zur Reproduktion',
    'pg.contrib.bug.reproductionHelp': 'Wie kann jemand anderes dasselbe auslösen?',
    'pg.contrib.bug.reproductionPlaceholder': '1. Gehe zur Seite ...\n2. Gib ... ein\n3. Wähle ... aus\n4. Klicke auf ...',
    'pg.contrib.bug.severity': 'Schweregrad und Sicherheitsrelevanz',
    'pg.contrib.bug.severityHelp': 'Wie stark hat dich das beeinträchtigt?',
    'pg.contrib.bug.choose': 'Auswählen…',
    'pg.contrib.bug.sev.minor': 'Gering: kosmetisch oder mit einfacher Umgehung',
    'pg.contrib.bug.sev.major': 'Schwer: Kernfunktion beeinträchtigt, keine Umgehung',
    'pg.contrib.bug.sev.critical': 'KRITISCH: falsche Berechnungen/Daten (Sicherheitsrisiko!)',
    'pg.contrib.bug.sev.blocker': 'Blockierend: App startet nicht / Absturz',
    'pg.contrib.bug.environment': 'Umgebung',
    'pg.contrib.bug.environmentHelp': 'Browser, Betriebssystem, Gerät. Wir füllen aus, was wir erkennen können; ergänze bitte, was fehlt.',
    'pg.contrib.bug.hazard': 'Referenz zur Sicherheitsgefährdung',
    'pg.contrib.bug.hazardHelp': 'Bei Unsicherheit leer lassen. Format: H-XXX.',

    'pg.contrib.feat.intro': 'Erzähl uns deine Idee. Im nächsten Schritt wechselst du zu GitHub — dort kannst du vor dem Absenden alles bearbeiten.',
    'pg.contrib.feat.titleHelp': 'Eine kurze Zusammenfassung der Idee in einer Zeile.',
    'pg.contrib.feat.problem': 'Problembeschreibung / Anwendungsfall',
    'pg.contrib.feat.problemHelp': 'Was möchtest du erreichen? Probiere die Form: „Als Pilot möchte ich … damit …“.',
    'pg.contrib.feat.problemPlaceholder': 'Als Pilot möchte ich ..., damit ...',
    'pg.contrib.feat.solution': 'Vorgeschlagene Lösung',
    'pg.contrib.feat.solutionHelp': 'Wie könnte AeroDash helfen? Beschreibe deine ideale Variante.',
    'pg.contrib.feat.dod': 'Fertigkeitskriterien / Checkliste',
    'pg.contrib.feat.dodHelp': 'Was müsste erledigt sein, damit das „fertig“ ist? Eine kurze Checkliste genügt.',
    'pg.contrib.feat.req': 'Zugehörige Anforderung',
    'pg.contrib.feat.reqHelp': 'Bei Unsicherheit überspringen. Format: REQ-SYS-XXX.',
    'pg.contrib.feat.safety': 'Mögliche Auswirkung auf die Sicherheit',
    'pg.contrib.feat.safetyHelp': 'Könnte diese Funktion eine Go/No-Go-Entscheidung beeinflussen? Überspringen, wenn du es nicht weißt.',

    'pg.contrib.sec.title': 'Sicherheitsmeldungen werden vertraulich behandelt',
    'pg.contrib.sec.body':
      'Sicherheitsmeldungen gehen an ein Formular auf GitHub, das nur die Maintainer lesen können — sie erscheinen nicht in der öffentlichen Issue-Liste. Das schützt Piloten und Projekt, während wir an einer Lösung arbeiten.',
    'pg.contrib.sec.bullet1': 'Veröffentliche keine Details zum Ausnutzen der Lücke in einem normalen Fehlerbericht — nutze stattdessen diesen Weg.',
    'pg.contrib.sec.bullet2': 'Wir melden uns über den GitHub-Advisory-Thread, sobald wir das Problem nachvollzogen haben.',
    'pg.contrib.sec.openAria': 'Das private Sicherheitsformular auf GitHub öffnen (öffnet github.com in einem neuen Tab)',
    'pg.contrib.sec.open': 'Das private Sicherheitsformular auf GitHub öffnen ↗',

    'pg.contrib.promo.title': 'Wie kannst du sonst noch helfen?',
    'pg.contrib.promo.body':
      'AeroDash entsteht offen. Mitmachen heißt nicht nur Code schreiben — wenn du uns sagst, was nicht funktioniert hat, vorschlägst, was besser gehen könnte, Formulierungen im Handbuch verbesserst oder einen realen Sonderfall aus der Flugvorbereitung teilst, verbessert das direkt die nächste Version.',
    'pg.contrib.promo.item1': 'Melde einen Fehler, der dir aufgefallen ist.',
    'pg.contrib.promo.item2': 'Schlage eine Funktion vor.',
    'pg.contrib.promo.item3': 'Verbessere die Dokumentation.',
    'pg.contrib.promo.item4': 'Teile einen realen Sonderfall in einer Diskussion.',
    'pg.contrib.promo.issues': 'Offene Issues ansehen ↗',
    'pg.contrib.promo.repo': 'GitHub-Repository öffnen ↗',

    'pg.priv.title': 'Datenschutz und lokale Daten',
    'pg.priv.intro':
      'AeroDash speichert deine Flugzeugflotte und die gespeicherte Sitzung vollständig auf diesem Gerät. Nutze die folgenden Aktionen, um deine Betroffenenrechte — Export oder vollständige Löschung — wahrzunehmen, ohne die App zu verlassen.',
    'pg.priv.fleetLoadFailed':
      'Deine gespeicherte Flotte konnte nicht aus dem Speicher dieses Geräts gelesen werden, daher ist die Profilanzahl unten nicht verfügbar — das heißt nicht, dass deine Daten weg sind. Lade AeroDash neu und versuche es erneut, bevor du exportierst oder löschst.',
    'pg.priv.unreadable.one':
      'Achtung: 1 auf diesem Gerät gespeichertes Profil kann von dieser AeroDash-Version nicht gelesen werden und wird NICHT in einen Export aufgenommen. Aktualisiere AeroDash, um es wiederherzustellen, bevor du alle Daten löschst — eine Löschung entfernt es dauerhaft.',
    'pg.priv.unreadable.many':
      'Achtung: {count} auf diesem Gerät gespeicherte Profile können von dieser AeroDash-Version nicht gelesen werden und werden NICHT in einen Export aufgenommen. Aktualisiere AeroDash, um sie wiederherzustellen, bevor du alle Daten löschst — eine Löschung entfernt sie dauerhaft.',
    'pg.priv.exportNotice': 'JSON-Gesamtexport erstellt am {at}.',
    'pg.priv.exportOmitted': 'Die Kopie ist unvollständig: {details}. Stelle die nicht verfügbaren Daten wieder her, bevor du sie löschst.',
    'pg.priv.unreadableProfile': 'Nicht lesbares Flugzeugprofil',
    'pg.priv.exportFailed': 'Export fehlgeschlagen',
    'pg.priv.exportFailedUnknown': 'Export fehlgeschlagen: unbekannter Fehler',
    'pg.priv.wipeFailedUnknown': 'Löschen aller Daten fehlgeschlagen: unbekannter Fehler',

    'pg.priv.export.title': 'JSON-Gesamtexport (Art. 15 / Art. 20)',
    'pg.priv.export.body':
      'Lade eine lokale Kopie der Flugzeugprofile und gespeicherten Flugvorbereitungen herunter. Die enthaltene Flotten-Datei kann separat wiederhergestellt werden. Zugangsdaten und Zwischenspeicher sind ausgeschlossen.',
    'pg.priv.export.count': 'Verfügbare Profile: {count}',
    'pg.priv.export.unavailable': 'nicht verfügbar',
    'pg.priv.export.personal': 'Persönliche Daten als JSON herunterladen',
    'pg.priv.export.fleet': 'Flottensicherung zur Wiederherstellung herunterladen',

    'pg.priv.lock.title': 'App-Sperre (optional)',
    'pg.priv.lock.body1': 'Verbirgt AeroDash auf diesem Gerät hinter einem Passcode, auch offline. Es ist ',
    'pg.priv.lock.notEncryption': 'keine Verschlüsselung',
    'pg.priv.lock.body2':
      ': Profile bleiben im Browserspeicher und in Exporten lesbar, und wer Browser-Entwicklerwerkzeuge oder kopierte Browserdateien hat, kann sie lesen. Nutze für echten Schutz die Gerätesperre und die Festplattenverschlüsselung deines Geräts.',
    'pg.priv.lock.limit1': 'Jeder neue Tab und jedes Neuladen fragt nach dem Passcode; „AeroDash sperren“ sperrt alle geöffneten Tabs.',
    'pg.priv.lock.limit2': 'Export und Wiederherstellung brauchen eine entsperrte App. Exportiere vor dem Sperren, wenn du eine Kopie brauchen könntest.',
    'pg.priv.lock.limit3':
      'Ein vergessener Passcode kann nicht wiederhergestellt werden: Es gibt kein Konto und keine Sicherungskopie. Der einzige Weg zurück ist, auf dem Sperrbildschirm alle lokalen Daten zu löschen.',
    'pg.priv.lock.current': 'Aktueller Passcode',
    'pg.priv.lock.new': 'Neuer Passcode',
    'pg.priv.lock.repeat': 'Passcode wiederholen',
    'pg.priv.lock.remove': 'App-Sperre entfernen',
    'pg.priv.lock.enable': 'App-Sperre aktivieren',
    'pg.priv.lock.now': 'Jetzt sperren',
    'pg.priv.lock.mismatch': 'Die beiden Passcodes stimmen nicht überein.',
    'pg.priv.lock.enabled': 'App-Sperre aktiviert. Andere geöffnete Tabs sind erst gesperrt, wenn du sie sperrst.',
    'pg.priv.lock.tooShort': 'Verwende einen Passcode mit mindestens {min} Zeichen.',
    'pg.priv.lock.unsupported': 'Dieser Browser kann die Passcode-Prüfung nicht erzeugen, daher wurde keine Sperre eingerichtet.',
    'pg.priv.lock.refused': 'Der Browser hat das Speichern der Sperre verweigert; es wurde keine Sperre eingerichtet.',
    'pg.priv.lock.removed': 'App-Sperre entfernt.',
    'pg.priv.lock.wrong': 'Falscher Passcode.',
    'pg.priv.lock.removeFailed': 'Die Sperre konnte in diesem Browser nicht entfernt werden.',

    'pg.priv.wipe.title': 'Alle lokalen Daten löschen (Art. 17)',
    'pg.priv.wipe.body':
      'Löscht dauerhaft jedes Flugzeugprofil, die gespeicherte Sitzung für Masse und Schwerpunkt sowie alle AeroDash-Speicherschlüssel (IndexedDB, localStorage, sessionStorage). Das lässt sich nicht rückgängig machen — exportiere vorher, falls du die Daten noch brauchen könntest.',
    'pg.priv.wipe.request': 'Alle lokalen Daten löschen…',
    'pg.priv.wipe.noticeUnknown': 'Lokale Daten am {at} gelöscht (entfernte Profile: Anzahl nicht verfügbar).',
    'pg.priv.wipe.noticeOne': 'Lokale Daten am {at} gelöscht — 1 Flugzeugprofil entfernt.',
    'pg.priv.wipe.noticeMany': 'Lokale Daten am {at} gelöscht — {count} Flugzeugprofile entfernt.',
    'pg.priv.wipe.incompleteOne':
      'Löschung unvollständig — 1 Element konnte nicht gelöscht werden und befindet sich möglicherweise noch auf diesem Gerät. Wiederhole die Löschung und nutze danach „Websitedaten löschen“ deines Browsers für diese Seite, falls es weiterhin fehlschlägt.',
    'pg.priv.wipe.incompleteMany':
      'Löschung unvollständig — {count} Elemente konnten nicht gelöscht werden und befinden sich möglicherweise noch auf diesem Gerät. Wiederhole die Löschung und nutze danach „Websitedaten löschen“ deines Browsers für diese Seite, falls es weiterhin fehlschlägt.',
    'pg.priv.contribute': 'Ein Problem melden oder eine Verbesserung vorschlagen →',

    'pg.priv.dialog.title': 'Bestätigen: alle lokalen Daten löschen',
    'pg.priv.dialog.body':
      'Du bist dabei, jedes Flugzeugprofil zu löschen und den gesamten AeroDash-Speicher auf diesem Gerät zu leeren. Das lässt sich nicht rückgängig machen.',
    'pg.priv.dialog.loadFailed':
      'Deine gespeicherte Flotte konnte nicht aus dem Speicher dieses Geräts gelesen werden, daher konnte sie nicht exportiert werden und ihr Inhalt ist hier unbekannt. Das Löschen entfernt trotzdem alles, was noch vorhanden ist — dauerhaft und ohne Sicherung. Lade AeroDash neu und exportiere zuerst, falls du die Daten noch brauchen könntest.',
    'pg.priv.dialog.unreadableOne':
      '1 Profil auf diesem Gerät kann von dieser Version nicht gelesen werden und ist in keinem Export enthalten. Das Löschen zerstört es dauerhaft — aktualisiere zuerst AeroDash, um es wiederherzustellen.',
    'pg.priv.dialog.unreadableMany':
      '{count} Profile auf diesem Gerät können von dieser Version nicht gelesen werden und sind in keinem Export enthalten. Das Löschen zerstört sie dauerhaft — aktualisiere zuerst AeroDash, um sie wiederherzustellen.',
    'pg.priv.dialog.confirmPre': 'Zur Bestätigung gib',
    'pg.priv.dialog.confirmPost': 'genau so in das Feld unten ein.',
    'pg.priv.dialog.phraseLabel': 'Bestätigungsphrase',
    'pg.priv.dialog.phraseAria': 'Gib die Bestätigungsphrase ein, um die Löschen-Schaltfläche zu aktivieren',
    'pg.priv.dialog.cancel': 'Abbrechen',
    'pg.priv.dialog.confirm': 'Alles löschen',
  },
})

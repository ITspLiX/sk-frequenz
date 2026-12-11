# Changelog

## 1.2.0 — 2026-12-11

- Open-Source-Veröffentlichung unter MIT mit bereinigten Beispielen, Installationsanleitung, Beitrags- und Sicherheitshinweisen sowie GitHub-Tests.
- Name, Logo-Kürzel oder HTTPS-Logo, Akzentfarbe, Login-Schriftzug, Standardsprache, Betreiberkontakt und TeamSpeak-Raumname über die Serverkonfiguration anpassbar.
- Eigene Discord-Anwendungs-ID erforderlich; keine fest eingebaute Produktionsadresse oder private Netzwerkadresse in den Installationsvorgaben. Docker veröffentlicht standardmäßig nur auf Loopback.
- Öffentliche Branding-Werte werden validiert und escaped. OAuth-Secrets und Bot-Tokens bleiben aus der öffentlichen Konfiguration ausgeschlossen.
- 60 Tests bestanden, einschließlich Konfiguration, HTML-Escaping und Secret-Isolation.

## 2026-12-11

- GitHub- und Google-OAuth-Clients registriert und Zugangsdaten ausschließlich in der Serverkonfiguration hinterlegt. Beide Anbieter im Browser erfolgreich angemeldet und mit dem vorhandenen Discord-Konto verknüpft; identische Discord-/TeamSpeak-Räume und vorhandene Playlist bestätigt. Google-Veröffentlichungsstatus: In Produktion.
- GitHubs aktuellen OAuth-Issuer `https://github.com/login/oauth` korrekt validiert; gültige Rückleitungen wurden zuvor abgewiesen. Regressionstest ergänzt.
- Verständlicher Einstieg für Konten ohne Musikraum; Musiksuche und zufällige Home-Auswahl sind bereits vor der Raumverknüpfung verfügbar. Wiedergabe bleibt durch bestehende Raumrechte geschützt.
- Unveränderte Songkarten bleiben bei Statusupdates im DOM; Cover und Tastaturfokus werden nicht mehr alle zwei Sekunden neu aufgebaut.
- Blockierter Browserspeicher verhindert den Seitenstart nicht mehr. Verspätete Antworten können eine neu geladene Vorschlagsliste mit demselben Titel nicht überschreiben.
- Loginfehler nennen nicht mehr fälschlich immer Discord. Leere Wiedergabe- und Queue-Bereiche werden ohne Musikraum ausgeblendet. HTML-Vorlage lesbar gegliedert.
- Anmeldeanbieter und verknüpfte Logins in der Kontoverwaltung sichtbar. TeamSpeak erhält passende Hinweise; ein leerer Player wird ohne laufenden Titel nicht als großer Inhaltsblock angezeigt. Wiedergabe und Eingaben stehen vor langen Empfehlungslisten.
- Gezieltere Zufallssuchen für einzelne Songs statt langer Zusammenstellungen. Zwei Live-Suchabfragen lieferten jeweils 24 Treffer; Lo-Fi zeigte 24 Vorschläge im Dashboard.
- Öffentliche Datenschutz- und Nutzungsinformationen ergänzt und im Login sowie Google-Branding verlinkt.
- Live geprüft: „Neue Auswahl“ wechselte von 24 auf 24 Songs ohne Überschneidung zwischen den beiden Listen.
- 58 automatisierte Tests bestanden. Discord, GitHub und Google samt Raumzuordnung im Desktopbrowser geprüft. Audiowiedergabe wurde bei diesen Login-Tests nicht gestartet; eine native Handyprüfung steht aus.

## 2026-12-10

### Hinzugefügt

- Automatische Songvorschläge auf Home ohne vorherige Suche oder laufenden Titel; bis zu 24 Songs pro Auswahl.
- Zufällige Auswahl aus zwei wechselnden Suchrichtungen je Musikstil, zufällige Reihenfolge und Button „Neue Auswahl“. Bis zu 144 zuletzt angezeigte Song-URLs werden lokal pro Konto und Musikstil berücksichtigt; bisher nicht angezeigte Songs werden bevorzugt. Laufende und bereits eingereihte Titel werden ausgeschlossen. Die Zufallsauswahl bezieht sich auf Suchtreffer, nicht auf den gesamten Musikkatalog.
- Apple-Music-Einzeltitel und Albumlinks mit ausgewähltem Song (`?i=…`): Titel, Künstler, Laufzeit und Cover über Apples Lookup; passende YouTube-Aufnahme als Audioquelle. Alben und Playlists werden nicht importiert.
- Optionale GitHub- und Google-Anmeldung zusätzlich zu Discord, mit PKCE und expliziter Verknüpfung zu einem bestehenden Discord-Konto. Ohne verknüpftes Discord-Konto entstehen keine Discord- oder TeamSpeak-Rechte. Beide Anbieter bleiben bis zur Einrichtung ihrer OAuth-Client-ID und ihres Secrets deaktiviert.
- Kleiner Schriftzug „One Bot, One Solution“ auf der Loginseite.

### Verbessert

- Dunkles Dashboard mit mintgrünen Akzenten, hervorgehobenem laufendem Titel, überarbeiteten Musikkarten, schwebendem Player und angepasster Handyansicht.
- Größere YouTube-Cover, soweit verfügbar, mit Rückfall bei fehlendem Bild oder Platzhalter. Spotify verwendet das größte gelieferte Cover.
- Lo-Fi-Suche vermeidet Radio-, Mix-, Playlist- und Compilation-Treffer, damit kurze Songs den Filter erreichen.
- Suchauswahl bleibt während normaler Statusaktualisierungen stabil. Verspätete Ergebnisse werden verworfen; bei Ausfall einer der beiden Suchrichtungen können Treffer der anderen verwendet werden.

### Prüfung und Stand

- 55 automatisierte Tests bestanden für den Stand `25067c6`, einschließlich Zufallsauswahl, Vermeidung kürzlich angezeigter Titel, Bild-Fallbacks, Apple-Music-Linkverarbeitung und zusätzlichen Login-Flows.
- Änderungen bis einschließlich `25067c6` in der bestehenden Installation ausgerollt; öffentlicher Healthcheck meldet Discord verbunden.
- Apple-Music-Testlink auf dem Server erfolgreich zu einer YouTube-Aufnahme aufgelöst. Audiowiedergabe und vollständige Browserdarstellung wurden nicht live geprüft.

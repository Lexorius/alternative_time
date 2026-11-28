# Changelog

Alle nennenswerten Änderungen an dieser Integration werden hier dokumentiert.
Das Format orientiert sich an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/);
die Versionsnummerierung folgt grob [Semantic Versioning](https://semver.org/lang/de/)
mit optionaler vierter Build-Komponente.

## [Unreleased]

### Dokumentation
- README neu aufgebaut: Kurzbeschreibung mit den Begriffen, nach denen man
  sucht, alle Funktionen auf einen Blick, eine vollständige Tabelle aller
  45 Zeitsysteme mit Sensor-ID und Aktualisierungstakt (aus den Kalendern
  selbst erzeugt), zwei Bilder der Sonnensystem-Karte, dazu Abschnitte zum
  nachträglichen Ändern der Optionen und zum Hinzufügen der Karte.
- `tests/test_docs.py`: das README muss jedes Zeitsystem nennen, darf keines
  nennen, das es nicht gibt, und muss richtig zählen.

## [2.8.0] — 2026-11-28

Eine Dashboard-Karte für das Sonnensystem: drehen, zoomen, beliebiges Datum.
In einem echten Dashboard erprobt (zwei Vorabversionen gingen voraus).

### Hinzugefügt
- **Sonnensystem-Karte** (`type: custom:alternative-time-solar-system-card`).
  Sie wird mit der Integration ausgeliefert und meldet sich selbst an — kein
  zweiter HACS-Eintrag, keine Ressource von Hand.
  - **Drehen und Zoomen**: nach einem Klick oder Tipp ins Bild dreht und
    kippt Ziehen, Mausrad oder zwei Finger zoomen, Doppelklick zentriert auf
    ein Objekt. Vorher scrollen Mausrad und Wischen das Dashboard wie
    gewohnt; die Zoom-Knöpfe gehen immer.
  - **Beliebiges Datum von 3000 v. Chr. bis 3000 n. Chr.**, zum Beispiel der
    1.1.1125, dazu ein Zeitraffer. Daten vor dem 15.10.1582 gelten als
    julianischer Kalender, Jahr 0 ist 1 v. Chr.
  - **Auswählbare Objekte**: 8 Planeten, 9 Zwergplaneten und Kandidaten,
    13 Asteroiden und 21 Monde. Die Mondsysteme von Erde, Mars, Jupiter,
    Saturn (mit Ringen), Uranus, Neptun und Pluto sind maßstäblich.
  - **Nichts im Recorder**: die Karte rechnet im Browser, legt keine Entity
    an und schreibt keinen State.
  - **Quellen stehen in der Karte**: Planeten nach NASA JPL, „Approximate
    Positions of the Planets" (Standish und Williams, Tabelle 2a/2b,
    unverändert übernommen); Zwergplaneten, Asteroiden und Monde an NASA JPL
    Horizons angepasst; Erdmond nach Meeus, „Astronomical Algorithms".
  - **Ehrliche Genauigkeit**: jedes Objekt nennt die Jahre, für die es gegen
    das JPL geprüft ist, und seinen größten Fehler. Außerhalb dieser Jahre
    wird es hohl mit gestrichelter Bahn gezeichnet, weil die Position dann
    nur hochgerechnet ist (Horizons kennt Asteroiden erst ab 1600).
- `scripts/build_solar_system_data.py`: holt die Bahndaten beim JPL, passt
  die Bahnen an und schreibt die Prüfwerte. Die Tabelle der Planeten wird
  dabei nicht abgetippt, sondern aus der JPL-Seite gelesen.
- `tests_js/`: vergleicht die Rechnung der Karte mit 478 Positionen aus JPL
  Horizons (neuer CI-Job, der auch Releases absichert). Gemessen: Planeten
  höchstens 0,33° daneben (innere Planeten 0,04°), Erdmond 0,06°, die meisten
  Kleinkörper und Monde unter 1° bis 2°.
- `tests_ha/`: die Karte wird in einem echten Home Assistant genau einmal
  angemeldet und ausgeliefert; ohne Web-Oberfläche laufen die Sensoren weiter.

### Geändert
- `manifest.json`: `after_dependencies: [frontend, http]` für die Karte.

### Hinweis
- Nach dem Update den Browser einmal neu laden, dann steht die Karte in der
  Kartenauswahl.
- Die Karte spricht Deutsch und Englisch, andere Sprachen sehen Englisch.
- Die bisherige SVG/PNG-Karte des Sonnensystem-Sensors bleibt unverändert.
- Rahmen und Trennlinien der Karte leiten sich aus der Textfarbe ab, nicht
  aus `--divider-color`: manche Themes setzen diese Farbe auf durchsichtig
  (in beta.1 waren Knöpfe und Felder dort unsichtbar).
- Monde und Asteroiden sind Näherungen: Triton (Bahnebene bis 19°), Bennu
  (5,6°), Miranda, Titan, Japetus und Mimas (3–5°) weichen am stärksten ab.

## [2.7.0] — 2026-11-15

Ergebnis eines vollständigen Audits in zwei Durchläufen: falsche Werte in
mehreren Kalendern korrigiert, den Kern verschlankt und die Rechenlogik
erstmals gegen veröffentlichte Sollwerte getestet. Zusätzlich läuft die
Integration jetzt in der CI in einem echten Home-Assistant-Kern.

### Behoben — falsche Werte
- **Swatch-Zeit** lag in der Sommerzeit eine Stunde (41,7 Beats) zu hoch: die
  „Biel Mean Time" ist fest UTC+1, der Code nutzte aber `Europe/Zurich` mit
  Sommerzeit. Beispiel aus einem echten Log: `@939` statt `@898`.
- **Sieben Kalender ignorierten alle ihre Optionen** (31 Stück): `stardate`,
  `discworld`, `eve`, `islamic`, `rivendell`, `shire`, `tamriel` definierten
  `set_options()`, das nie aufgerufen wurde. Wer z. B. Stardate auf „TOS"
  gestellt hatte, sah weiter TNG.
- **Warcraft** stürzte an 52 Tagen im Jahr mit `IndexError` ab (Mondphasen-
  Index lief bis 9 bei 8 Einträgen).
- **Julianisches Datum** war immer einen halben Tag zu niedrig
  (1.1.2000 12:00 UTC ergab 2451544,5 statt 2451545,0).
- **Mars-Zeit**: der Mars Sol Date war 4,4 Sols zu hoch (Startwert vom
  6.1.2000 auf den 1.1.2000 angewendet), dazu wurde eine naive UTC-Zeit als
  Ortszeit gelesen. Die Jahreszeit (Ls) wurde linear geraten und die Tabelle
  der Lande-Sols war bei fünf von sieben Missionen falsch.
- **Darian-Kalender** zeigte Jahr 85 statt 221: Verhältnis Sol/Tag verkehrt
  herum gerechnet, Zählung ab 1873 statt 1609, Monatslängen an den falschen
  Stellen (Summe 667 statt 668), keine Schaltjahre, Wochentag falsch.
- **Sonnensystem**: „geozentrische" Länge und Sichtbarkeit zogen zwei
  heliozentrische Winkel voneinander ab. Saturn in Opposition galt als
  „nicht sichtbar". Jetzt echte Geometrie; Rückläufigkeit wird berechnet
  statt fest `False` zu sein.
- **Islamischer Kalender**: Wochentag immer einen Tag voraus.
- **Thai-Kalender**: falsches Tierkreiszeichen (2026 „Hund" statt „Pferd").
- **Lunar Time**: Beleuchtung invertiert (Neumond 99,6 %).
- **Erfundene Mondrechnung ersetzt**: Hindu Panchang (Tithi, Nakshatra, Yoga,
  Karana, Rashi, Monat, Jahreswechsel, Kali-Jahr), japanischer Mondkalender
  (Monat/Tag/Schaltmonat), Thai-Uposatha-Tage und der Jahreswechsel des
  60er-Zyklus (chinesisches Neujahr statt 1. Januar) rechnen jetzt mit echten
  Neu- und Vollmonden bzw. Sonnen- und Mondlänge.
- **Stellar Distances** verschluckte Fehler (schrieb `Error: …` in den State,
  loggte nichts). Fehler erreichen jetzt die Basisklasse.
- **Zeitzone**: 25 Kalender nahmen die Uhr des Betriebssystems
  (`datetime.now()`), in einem Container ohne `TZ` also UTC. Sie nutzen jetzt
  die in Home Assistant eingestellte Zone. Die Option „lokale Zeitzone" von
  Hindu-, Japan-Ära- und Japan-Mondkalender ebenso (statt `tzlocal`).
- **Unix**: die lesbare Zeit trug „UTC", zeigte aber Ortszeit.
- **„Entity-IDs migrieren" stürzte ab** (seit v2.6.2): der Dialog rief eine
  Funktion auf, die es in Home Assistant so nicht gibt (`AttributeError`,
  sobald es etwas zu migrieren gab). Gefunden durch den neuen Test in einem
  echten Home-Assistant-Kern; die freie ID wird jetzt selbst ermittelt.
- **Weltzeituhr** (`timezone`): ein unbekannter Zonenname löste beim Anlegen
  der Entity einen `NameError` aus; jetzt fällt sie sauber auf UTC zurück.
  Außerdem stimmt schon der erste State (die Zone wird vor dem Timer geladen).
- **Sprache im Einrichtungs-Assistenten**: `zh-Hans` und `pt-BR` bekamen
  Englisch, obwohl `zh`- und `pt`-Texte existieren. Assistent und Sensoren
  nutzen jetzt dieselbe Regel. `translations/zh.json` heißt jetzt
  `zh-Hans.json` (so nennt Home Assistant die Sprache).

### Geändert
- **Entity-IDs neuer Sensoren**: die Integration setzt jetzt selbst
  `sensor.alternative_time_<kalender>`. Neuere Home-Assistant-Versionen
  stellten dem bisherigen Vorschlag Geräte- und Bereichsnamen voran, womit
  der Recorder-Glob aus dem README ins Leere laufen konnte. Bestehende
  Entities behalten ihre ID; die Migration im Options-Dialog greift weiter.
- **Sonnensystem-Attribute**: die Karte steckte dreifach in den Attributen
  (SVG + zweimal PNG, ca. 90 KB pro Update an jedes offene Dashboard). Jetzt
  nur noch die Pfade; `entity_picture` zeigt auf die SVG-Datei unter
  `/local/`. `solar_system_map_svg`, `solar_system_map_png` und
  `observer_location` entfallen.
- **Kern verschlankt**: eine Kalendersuche statt drei (ohne `sys.path`-
  Eingriffe und Import-Fallbacks; Importfehler eines Plugins stehen jetzt als
  ERROR im Log), ein Formular-Builder für Assistent und Options-Dialog statt
  zwei Kopien.
- `manifest.json`: `tzlocal` und `pytz` entfernt. `dtg`, `german_rescue_dtg`,
  `timezone` und `trackmania` nutzen jetzt Pythons eingebautes `zoneinfo`;
  die „ohne pytz"-Ersatzzweige sind weg.
- `manifest.json`: auch `Pillow` entfernt. hassfest lehnt es inzwischen ab,
  weil Home Assistant Pillow selbst mitbringt; die PNG-Karte des
  Sonnensystems funktioniert unverändert.
- Build: die ZIP-Ausschlüsse für nicht mehr vorhandene Dateien entfernt;
  CI lintet jetzt auch `tests/`.

### Hinzugefügt
- `astro.py`: gemeinsame Astronomie ohne Abhängigkeiten (Julianisches Datum,
  Neu-/Vollmonde nach Meeus, Sonnen- und Mondlänge, Lunisolarkalender,
  Mars Sol Date und Ls). Der Sri-Lanka-Kalender nutzt sie statt eigener Kopie.
- `i18n.py`: eine Sprachauswahl-Funktion für Sensoren und Assistent.
- **`tests_ha/`: Tests in einem echten Home-Assistant-Kern** (über
  `pytest-homeassistant-custom-component`, eigener CI-Job, der auch Releases
  absichert): alle Kalender einrichten und die vergebenen Entity-IDs prüfen,
  der komplette Einrichtungs-Assistent in fünf Sprachen, der Options-Dialog,
  die ID-Migration samt Kollision, ein zweiter Eintrag, Neuladen.
- `brand/`: Icon und Logo liegen jetzt in der Integration (Home Assistant
  2026.3 und neuer liest sie von dort) — Beitrag von frenck.
- **Tests: 175** (vorher 80). Neu: jeder Kalender an jedem Tag eines
  Schaltjahres ohne Fehler; Sollwerte aus veröffentlichten Quellen
  (Julianische Daten, Lande-Sols von Curiosity und Perseverance, Darian-Daten
  von acht Mars-Missionen, Mars-Jahresanfänge, Neu-/Vollmonde, chinesisches
  Neujahr 2023–2028 samt Schaltmonaten, Makha Bucha, Buddha Purnima, Diwali,
  die elf Poya-Tage, Sommer-/Winterzeit der Zonen-Uhren); jede Option
  erreicht ihren Sensor; Setup vergibt die festen Entity-IDs.

### Entfernt
- Optionen ohne Wirkung: `darian.month_names` (zeigte zwei verschiedene
  Monate unter demselben Namen) und `german_rescue_dtg.show_timezone`.
- Dateien: `calendars/test_debug.py`, `calendars/template.py.example`
  (importierte ein nicht existierendes Modul), `calendars/README.md` (Kopie
  von v2.5.0) und `README_FIX.md`. HACS installiert den Repo-Ordner, nicht
  das Release-ZIP — die Dateien landeten also weiter bei jedem Nutzer.
- Toter Code: 30 ungenutzte Konstanten in `const.py`, `async_setup` samt
  `CONFIG_SCHEMA`, `hass.data`-Buchführung, `get_config_entry`,
  `validate_input`, `groups` in den Entry-Daten, `update_interval`-Property,
  sieben reine Durchreich-`async_update` und die `sys.path`-Zeile in `unix.py`.
- README: zwei beworbene Kalender, die es nicht gibt (Hebräisch, Französisch-
  Revolutionär); `LICENCE` heißt jetzt `LICENSE`, wie verlinkt.

### Hinweis
- **Angezeigte Werte ändern sich** in den oben genannten Kalendern — sie
  waren vorher falsch. Darian, Mars, Julianisches Datum und Hindu Panchang
  springen sichtbar.
- Wer Templates auf `solar_system_map_svg` / `solar_system_map_png` gebaut
  hat, nimmt stattdessen `local_svg_path` / `local_png_path` oder
  `entity_picture`.
- Optionen der sieben Kalender greifen jetzt erstmals; wer dort etwas
  anderes als den Standard gewählt hatte, sieht das ab jetzt.

## [2.6.3] — 2026-09-26

CI und Tests, plus ein Attribut, das der neue Churn-Test sofort gefunden hat.
Kein Versions-Bump.

### Behoben
- `cosmic_speedometer`: das Attribut `fun_fact` wurde bei jedem Update per
  `random.choice` neu gezogen — ein Zufallswert, der alle 60 s eine
  Recorder-Zeile erzeugte, obwohl sich sonst nichts geändert hatte. Gefunden
  vom neuen Test „zwei Updates am selben Zeitpunkt sind identisch" (lokal
  hatte der Zufall zweimal dasselbe gezogen, auf CI nicht). Rotiert jetzt
  deterministisch stündlich, wie die Schiffs-Rotation von `stardate` seit
  2.6.2.
- `stellar_distances`: Attribut `last_calculated` entfernt. Es war ein
  `utcnow()`-Zeitstempel mit Mikrosekunden, änderte sich also bei jedem
  Update und duplizierte HAs eingebautes `last_updated`. Bei einem
  Stundenkalender kostet das nichts — aber `tests/test_recorder.py`
  garantiert jetzt, dass Stundenkalender sich nicht im Sekundentakt ändern,
  und diese Garantie soll ohne Ausnahme gelten. Wer das Attribut in einem
  Template nutzt: `states.sensor.<id>.last_updated` liefert dasselbe.

### Hinzugefügt
- **`tests/`** — 5 Dateien, laufen ohne Home-Assistant-Installation
  (`homeassistant.*` wird in `tests/conftest.py` gestubbt):
  - `test_discovery.py`: jede discovered id ist importierbar und liefert eine
    Sensor-Klasse; `test_debug` ausgeschlossen; id ≠ Dateiname korrekt
    gemappt; `CALENDAR_INFO`-Pflichtfelder; Select-Optionen sind Listen;
    kein `plugin_options`-Key mehr; `suggested_object_id`.
  - `test_runtime.py`: `should_poll` False, Tick-Überlappung, Warn-once /
    unavailable-after-3 / Recovery, kein State-Write nach Entfernen,
    `_get_plugin_options`-Alias, UT1-Backoff (Verdopplung, Cap, kein
    Re-Fetch, Recovery, HTTP-Fehler).
  - `test_recorder.py` (mit **eingefrorener Zeit**, damit keine Minuten-
    oder Beat-Grenze den Test zufällig kippt): jedes Plugin-`update()` läuft
    ohne Exception; zwei Updates am selben Zeitpunkt sind identisch (fängt
    Zähler, Zufallswerte und Wanduhr-Zeitstempel in Attributen — genau die
    alte Schiffs-Rotation von `stardate`); die vier entchurnten Plugins
    ändern sich zwischen T und T+1,1 s nicht; kein schnelles Plugin außer
    den 10 Sekundenuhren erzeugt Zeilen pro Tick; Migrations-Planer;
    Entity-Registry pro Entry.
  - `test_translations.py`: gültiges JSON, Key-Parität aller Sprachen mit
    `strings.json`, **kein HTML-artiges `<…>`** (die hassfest-Regel, die
    2.6.2 gebrochen hat — für alle Dateien, nicht nur `en`), Platzhalter
    identisch, `en.json` == `strings.json`, kein `ps.json`.
- `python-checks.yml` führt `pytest tests` aus (installiert `pytest`,
  `aiohttp`).
- `.gitignore` (`__pycache__`, `.pytest_cache`, `.ruff_cache`, `dist/`,
  `.claude/settings.local.json`, `.claude/worktrees/`).

### Geändert
- **`release.yml` baut nur noch, wenn hassfest, HACS und Python-Checks auf
  dem getaggten Commit grün sind.** Die drei Workflows sind jetzt zusätzlich
  per `workflow_call` aufrufbar; `release.yml` ruft sie als Jobs auf, der
  Release-Job hat `needs: [hassfest, hacs, python-checks]`. Bisher hing der
  Release nur am Tag — ein roter hassfest konnte ein Release erzeugen
  (bei 2.6.2 passiert).
- `release.yml` bei manuellem Start (`workflow_dispatch`): checkt jetzt den
  angegebenen Tag aus statt des Branch-HEAD.

## [2.6.2.1] — 2026-09-26

### Behoben
- **hassfest schlug auf `main` fehl:** die neue Beschreibung des
  Migrations-Schritts enthielt `sensor.alternative_time_<calendar>`; hassfest
  verbietet in Übersetzungs-Strings alles, was wie ein HTML-Tag aussieht
  („the string should not contain HTML"), und das HA-Frontend hätte
  `<calendar>` beim Markdown-Rendern vermutlich verschluckt. Jetzt
  `sensor.alternative_time_[calendar]` — in `strings.json` und allen 12
  Übersetzungen (hassfest prüft nur `strings.json` + `en.json`, die anderen
  hatten dasselbe Muster). Kein Code geändert.

## [2.6.2] — 2026-09-26

Recorder-Release: so viel wie möglich aus der History heraushalten — ohne dass
der Nutzer YAML anfassen muss, und mit einem Ein-Klick-Weg für den Rest.
Dazu ein Hotfix für fünf seit langem stillschweigend kaputte Plugins.

### Behoben
- **Fünf Plugins warfen bei jedem Update `AttributeError`:** `chinese_lunar`,
  `mars`, `mass_effect`, `warcraft` und `warhammer40k_imperial` riefen
  `self._get_plugin_options()` auf — eine Methode, die nie existierte (die
  Basisklasse hat `get_plugin_options()`). Bis 2.6.1 lief das auf DEBUG und
  fiel niemandem auf; seit 2.6.1 wurden diese fünf als `unavailable` sichtbar.
  Fix: Alias in der Basisklasse.
- **Attribut-Churn in vier Plugins** erzeugte eine Recorder-Zeile pro Sekunde,
  obwohl sich der *State* viel seltener ändert (nur eine Änderung von State
  oder Attributen erzeugt eine Zeile — verifiziert in `StateMachine.async_set`):
  - `dtg`, `german_rescue_dtg`: State hat Minutenauflösung, aber
    `unix_timestamp`, `iso_format`, `components.second` liefen sekündlich →
    jetzt aus der minutengenau gekürzten Zeit berechnet. **60× weniger Zeilen.**
  - `swatch`: State `@015` wechselt alle 86,4 s, aber `bmt_time`, `local_time`,
    `utc_time`, `seconds_since_midnight_bmt`, `centibeats`, `fractional` liefen
    sekündlich → alle Attribute auf die eingestellte Präzision quantisiert.
    **86× weniger Zeilen** bei Präzision „beat".
  - `stardate`: das „aktuelle Schiff" rotierte bei *jedem* Update (alle 10 s)
    und `earth_date` trug Sekunden → Schiff wechselt jetzt deterministisch
    stündlich, `earth_date` minutengenau. Von einer Zeile alle 10 s auf
    etwa eine pro Minute.
- `translations/ps.json` entfernt: enthielt polnischen Text unter dem
  Sprachcode für Paschtu (`pl.json` existiert), es fehlten 5 Schlüssel und
  eine harte GitHub-URL, die hassfest überall sonst verboten hat.
- Toter Code entfernt: `register_recorder_exclusion()` und die
  `entities_to_exclude`-Liste in `sensor.py` (auskommentierter Aufruf, die
  Liste sammelte `None`, weil `entity_id` vor dem Hinzufügen nicht gesetzt ist).

### Hinzugefügt
- **Attribute werden nicht mehr aufgezeichnet.** `AlternativeTimeSensorBase`
  setzt `_unrecorded_attributes = frozenset({MATCH_ALL})`; der Recorder
  speichert nur noch den State-String. Attribute bleiben im State live
  (Dashboards, Templates, More-Info unverändert), landen aber nicht mehr in
  `state_attributes`. Allein `solar_system` schrieb **23 422 Byte pro Zeile**
  (SVG, ohne PNG) alle 5 Minuten. HA behält `friendly_name`, `device_class`,
  `unit_of_measurement` und `state_class` auch bei `MATCH_ALL`.
- **Entity-ID-Migration im Options-Dialog.** *Konfigurieren* zeigt jetzt ein
  Menü: „Einen Kalender konfigurieren" (wie bisher) oder „Entity-IDs auf
  `sensor.alternative_time_*` migrieren". Letzteres listet jede geplante
  Umbenennung, führt sie in der Entity-Registry aus
  (`async_generate_entity_id` löst Kollisionen mit `_2`, `_3` auf) und legt
  eine Persistent Notification mit der Liste alt → neu samt Recorder-Snippet
  an. Opt-in, einmalig, nichts passiert ohne Bestätigung.
- README-Abschnitt „Excluding from Recorder / History" neu geschrieben: der
  Glob `sensor.alternative_time_*` ist die Standard-Empfehlung, die Migration
  der Weg für Alt-Entities.

### Hinweis
- **Es gibt in Home Assistant keine Möglichkeit für eine Integration, den
  *State* einer Entity vom Recorder auszuschließen** — das ist ausschließlich
  Nutzer-Konfiguration. Die 10 echten Sekundenuhren (`decimal`, `eve`,
  `hexadecimal`, `julian_date`, `mass_effect`, `sidereal`, `tai`, `timezone`,
  `unix`, `ut1`) erzeugen daher weiterhin eine Zeile pro Änderung, bis der
  Glob gesetzt ist. Der Weg, das *by design* zu vermeiden (Uhr tickt im
  Browser, Entity hält nur Parameter), ist für 2.7 vorgemerkt.
- Wer Automationen oder Templates auf *Attribut-History* dieser Sensoren
  gebaut hat (nicht auf den aktuellen Wert), verliert diese Historie ab
  diesem Release. Der aktuelle Attributwert ist weiterhin verfügbar.
- Die Migration benennt Entity-IDs um; Dashboards und Automationen, die die
  alten IDs referenzieren, schreibt HA **nicht** automatisch um.

## [2.6.1] — 2026-09-26

Laufzeit-Korrekturen aus dem Code-Review. Anders als 2.6.0.7 ändert dieses
Release sichtbares Verhalten — siehe „Hinweis" unten.

### Behoben
- **Jede Entity wurde doppelt aktualisiert.** `should_poll` gab hart `True`
  zurück; das spätere `_attr_should_poll = False` war dadurch wirkungslos.
  HA pollte jede Entity zusätzlich alle 30 s (Sensor-Default) neben dem
  eigenen Timer — Stundenkalender rechneten alle 30 s neu, und bei den
  Plugins mit synchronem `update()` konnten beide Läufe gleichzeitig in zwei
  Executor-Threads auf derselben Instanz laufen. `should_poll` ist jetzt
  `False`; der Timer ist die einzige Quelle. Zusätzlich überspringt der Timer
  einen Tick, solange der vorherige noch läuft (relevant bei `ut1`, dessen
  10-s-Timeout länger ist als sein 1-s-Intervall).
- **Optionsänderungen griffen erst nach Neustart.** Es war kein
  `update_listener` registriert; der 2.6.0.6-Options-Dialog speicherte also
  korrekt, ohne dass etwas passierte. Jetzt lädt HA den Eintrag nach dem
  Speichern automatisch neu. Der Options-Flow reicht `entry.options`
  unverändert durch, damit kein zweiter Reload ausgelöst wird.
- **Fehlgeschlagene Updates waren unsichtbar.** Exceptions aus `update()`
  wurden nur auf DEBUG geloggt; der State blieb stumm stehen. Jetzt: erster
  Fehler einer Serie auf WARNING (Traceback auf DEBUG), Folgefehler auf DEBUG,
  Erholung auf INFO. Nach 3 aufeinanderfolgenden Fehlern wird die Entity als
  **nicht verfügbar** markiert, beim nächsten Erfolg wieder verfügbar.
- **`ut1` konnte die IERS-API fluten.** Bei Ausfall der API versuchte das
  Plugin jede Sekunde erneut (mit je 10 s Timeout, serialisiert über den
  Lock) und schrieb jedes Mal eine WARNING. Jetzt: HA-weite geteilte
  `aiohttp`-Session statt einer neuen Session pro Aufruf, exponentielles
  Backoff 60 s → 120 s → … → 3600 s (Cap), WARNING nur beim ersten Fehler
  einer Serie und einmal pro Stunde am Cap, INFO bei Erholung.
- `_CONFIG_ENTRIES` in `sensor.py` wurde nie geleert — entfernte Einträge
  blieben bis zum Prozessende referenziert. Wird beim Unload jetzt bereinigt.
- `__init__.py` fing Fehler beim Platform-Setup mit einem breiten `except`
  und gab `False` zurück — der Eintrag erschien als „geladen" ohne Entities,
  die Ursache war nur im Log zu ahnen. Fehler propagieren jetzt an HA.

### Entfernt
- `async_reload_entry` in `__init__.py`: rief Unload und Setup direkt auf
  (am HA-Zustandsautomaten vorbei) und hatte keinen Aufrufer.

### Hinweis
- **Entities können jetzt „nicht verfügbar" werden**, wenn ein Plugin
  dreimal hintereinander scheitert — bisher zeigten sie stattdessen den
  letzten alten Wert. Wer Automationen auf diese Sensoren hat, sollte das
  wissen; die Ursache steht ab dem ersten Fehler als WARNING im Log.
- **Nach dem Speichern von Optionen wird der Eintrag neu geladen** — die
  Entities verschwinden dabei für einen Moment und kommen zurück.
- Stundenkalender ändern `last_updated` jetzt tatsächlich nur stündlich,
  nicht mehr alle 30 s.
- Die sekündlichen `Updated …`-DEBUG-Zeilen der 1-s-Plugins sind unverändert;
  sie erscheinen nur mit `logger: custom_components.alternative_time: debug`
  in der `configuration.yaml`. Wer das aus einer früheren Fehlersuche noch
  aktiv hat, sollte es auf `info` zurücksetzen.

## [2.6.0.7] — 2026-09-26

Hotfix-Release nach einem vollständigen Code-Review. Nur isolierte Korrekturen,
kein geändertes Laufzeitverhalten außer den unten genannten Punkten.

### Behoben
- **Drei Kalender erzeugten nie einen Sensor:** `julian_date`, `minguo_taiwan`
  und `suriyakati_thai` waren im Assistenten auswählbar, wurden beim Setup aber
  kommentarlos übersprungen. Ursache: Discovery liest die `id` aus der Datei,
  das Setup importierte anschließend *nach dieser id* (`.calendars.suriyakati_thai`),
  die Datei heißt aber `suriyakati.py`. Discovery merkt sich jetzt den
  Dateinamen je id (`_CALENDAR_MODULE_NAMES`), Setup importiert darüber.
  **Wer einen der drei Kalender konfiguriert hatte, bekommt nach dem Update
  erstmals den Sensor.**
- **`sensor.alternative_time_*` funktionierte nicht** (eingeführt in 2.6.0.4):
  `_attr_suggested_object_id` gibt es in Home Assistant nicht — `Entity` hat
  nur eine berechnete Property. Die stabile entity_id kommt jetzt aus einer
  überschriebenen `suggested_object_id`-Property in `AlternativeTimeSensorBase`.
  Gilt weiterhin nur für *neu* registrierte Entities.
- **Optionen von `dtg`, `german_rescue_dtg` und `julian_date` erschienen nie im
  Assistenten:** die Plugins legten sie unter `plugin_options` statt
  `config_options` ab. Umbenannt. Dabei zwei kaputte Selects repariert:
  `dtg.iana_timezone` hatte statt einer Optionsliste den String
  `"iana_timezone_options"` (wäre als 22 Einzelbuchstaben gerendert worden)
  und ist jetzt ein Freitextfeld; `german_rescue_dtg.month_language` hatte
  ein `{wert: {sprache: label}}`-Dict statt der `[{value, label}]`-Liste.
- **`test_debug.py` wurde als echter Kalender ausgeliefert** (Kategorie
  „technical", 30-s-Intervall, loggt jeden Event auf WARNING, zwei Listen
  wachsen unbegrenzt). Discovery überspringt jetzt `test_*.py`; `build.sh`
  und `release.yml` nehmen `test_*.py`, `template.py.example` und
  `calendars/README.md` nicht mehr ins ZIP.
- **`tzlocal` fehlte in `manifest.json`**, obwohl `hindu_panchang`,
  `japanese_era` und `japanese_lunar` es für die Option „lokale Zeitzone"
  importieren — ohne Paket fiel die Option still auf UTC zurück.

### Geändert
- `hacs.json`: `"homeassistant": "2024.12.0"` als Mindestversion. Der
  OptionsFlow-Fix aus 2.6.0.5 setzt das voraus; ältere Installationen hätten
  das Update angenommen und wären gebrochen.

## [2.6.0.6] — 2026-05-21

### Behoben
- **`formatjs MISSING_VALUE` im Options-Dialog**: die Übersetzung der Options-Seite
  („Kalenderoptionen konfigurieren") enthielt einen `{title}`-Platzhalter, der
  vom bisherigen Stub nie befüllt wurde. Der `description_placeholders`-Wert
  wird jetzt aus dem Instanznamen übergeben.
- **Options-Dialog war ein Platzhalter**: zeigte nur einen ungenutzten
  `show_info`-Schalter. Stattdessen läuft jetzt ein zweistufiger Flow:
  1. Kalender aus den konfigurierten Einträgen wählen
  2. Dessen `config_options`-Schema mit den aktuellen Werten als Default
     bearbeiten und speichern
- **Schlüssel-Mismatch beim Lesen der Optionen**: `sensor.py` las Optionen aus
  `data["plugin_options"]`, der Config-Flow schrieb sie aber als
  `data["calendar_options"]`. Damit hatten alle bisher im Einrichtungs-Assistenten
  gesetzten Plugin-Optionen *keinerlei Wirkung* — die Plugins liefen mit ihren
  Code-Defaults. `sensor.py` liest jetzt primär `calendar_options` und fällt nur
  bei Alt-Einträgen auf `plugin_options` zurück.

### Hinweis
- **Nach dem Update können sich angezeigte Werte ändern**, wenn du im Wizard
  Plugin-Optionen abweichend vom Default eingestellt hattest: bisher wurden
  sie ignoriert, ab v2.6.0.6 greifen sie korrekt. Über *Konfigurieren* am
  Integrations-Eintrag kannst du sie jetzt jederzeit nachjustieren.

## [2.6.0.5] — 2026-05-21

### Behoben
- **500 Internal Server Error** beim Öffnen der Options des Integrations-Eintrags
  unter Home Assistant ≥ 2024.12. Der `OptionsFlowHandler` wies dort `config_entry`
  noch selbst zu — seit HA 2024.12 ist das aber eine read-only property der
  `OptionsFlow`-Basisklasse, was zu
  `AttributeError: property 'config_entry' of 'OptionsFlowHandler' object has no setter`
  führte. Der Konstruktor entfällt komplett, HA versorgt die Klasse jetzt
  automatisch mit `self.config_entry`.

## [2.6.0.4] — 2026-05-21

### Hinzugefügt
- **Sri Lankan Buddhist Calendar** (`sri_lanka_buddhist.py`) — neuer Kalender mit
  Buddhist Era (BE = CE + 543), den zwölf singhalesischen Poya-Tagen (Duruthu,
  Nawam, Medin, Bak, Vesak, Poson, Esala, Nikini, Binara, Vap, Il, Unduvap)
  inkl. religiöser Bedeutung, Singhalesisch-Tamilischem Neujahr (Aluth
  Avurudda / Puthandu) und singhalesischen Wochentagsnamen. Vollmond-Berechnung
  per Meeus-Algorithmus (Kap. 49) mit periodischen Korrekturen plus
  Mondaufgangs-Regel für die zivile Poya-Datierung — reproduziert alle 11
  offiziell verkündeten Poya-Tage 2023–2026 exakt.
- **Recorder-freundliche Entity-IDs**: Alle neu erzeugten Sensoren bekommen
  jetzt eine stabile entity_id `sensor.alternative_time_<calendar_id>`,
  unabhängig vom in der Config-Flow vergebenen Instanznamen. Damit reicht ein
  einziger Glob `sensor.alternative_time_*` in der Recorder-Konfiguration aus,
  um die komplette Integration aus der History auszuschließen.

### Geändert
- README erweitert um den Abschnitt „Excluding from Recorder / History" mit
  Glob-Beispiel und Upgrade-Hinweis (bestehende Entities behalten ihre
  vorhandenen IDs — `suggested_object_id` greift nur bei der Erst-Registrierung).
- README-Liste der Cultural Calendars um den Sri-lankisch-buddhistischen
  Kalender ergänzt.

### Behoben
- _keine_

## [2.6.0.2] — 2026

### Geändert
- CI-Workflow `validate.yml` aufgeteilt in `hassfest.yml`, `hacs.yml` und
  `python-checks.yml`, sodass jeder Check ein eigenes Status-Badge hat.
- Status-Badges (hassfest, HACS, Python checks) im README-Header ergänzt.

## [2.6.0.1] — 2026

### Geändert
- Alle Plugin-Dateien sind jetzt ruff-clean (`E, F, W, I`, mit `--ignore E501`).
- Bare `except:` in `dtg.py`, `german_rescue_dtg.py`, `mars.py`,
  `hindu_panchang.py`, `japanese_era.py`, `japanese_lunar.py`,
  `stellar_distances.py` durch `except Exception:` ersetzt.
- Tote Variablen in `geez.py`, `japanese_lunar.py`, `lunar_tcl.py`, `maya.py`,
  `solar_system.py`, `star_wars.py` entfernt.
- Duplizierter Dict-Key `"holidays"` in `star_wars.py` aufgelöst.
- Unbenutzter Import `Lunar` aus `chinese_lunar.py` entfernt.
- Einzeilige if/else-Statements in `stellar_distances.py` in mehrzeilige Form.

### Hinzugefügt
- `scripts/bump-version.sh` unterstützt 4-teilige Versionen (`x.y.z.b`) und ein
  neues `build`-Subkommando, das nur die 4. Komponente erhöht.

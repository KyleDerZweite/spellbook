# Python-Backend gezielt standardisieren

- Status: Historical
- Last Reviewed: 2026-11-09
- Source of Truth: datierte Nutzerentscheidungen, verlinkte Audits und Reviews sowie immutable
  Codebelege bis `KyleDerZweite/spellbook@214137ec7f790a328659edf5eb84c1dc879d5121`
- Update Triggers:
  - delivered base-port closure with ongoing owner testing
  - akzeptierte Retro-Maßnahmen und implementierte Diagnose-/Testaufrufe
  - präzise Quellenpositionen
  - native Implementierung
  - datierte Runtime-Evidenz und abgeschlossene HTTP-Lifecycle-Prüfung
  - Stack-Bestätigung
  - ausgewählter Vereinfachungsschnitt
  - geänderte Modulverantwortung
  - neue Audit-Evidenz
  - native FastAPI-Freigabe
  - Admin-/ML-Neubewertung
  - Admin-Bestätigung
  - vorerst kein ML-Panel und Voice-to-Text-Korrektur
- Related Docs:
  - [Index](./index.md)
  - [Datenbankoptionen](./database-options.md)
  - [Prioritäten](./priorities.md)
  - [Python-Vertrag](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/architecture/python-backend-migration.md)
  - [Verification](../../operations/02_verification_and_ci.md)

## Bestätigung vom 2026-10-25

Am 2026-10-25 bestätigte Kyle ausdrücklich Python und PostgreSQL, lehnte Django als bevorzugte
Richtung ab und beauftragte eine Vereinfachungsbewertung anhand eines externen modularen
Stack-Vorschlags. Quelle: [Nutzerauftrag](t3-thread://v1/6a511157-806c-4627-afee-58aaf9a7a759).
Damit ist der bevorzugte Stack geklärt. Litestar, SQLAlchemy, Alembic, Authlib und SQLAdmin sind
dadurch weder ausgewählt noch sind Code-Rewrites freigegeben. Die Bestätigung entspricht dem
bestehenden Python-/PostgreSQL-Vertrag und benötigt hier keine neue ADR.

## Befunde und Vorschläge vom 2026-10-25

Root empfahl FastAPI, Psycopg und PostgreSQL mit frameworkfreiem Core sowie bestehenden Mypy- und
Boundary-Prüfungen beizubehalten. Reife Bibliotheksfunktionen sollen eigene Mechanik tatsächlich
löschen. Ein generisches Repository, ein eigenes Framework oder zusätzliche CI-Policy-Werkzeuge sind
keine ausgewählten Ziele. Alle folgenden Änderungen bleiben Vorschläge. Diese anfängliche Einordnung
wurde später am selben Tag durch die
[ausgewählte Umsetzung](#ausgewählte-umsetzung-und-neubewertung-vom-2026-10-25) teilweise überholt.

Am untersuchten Commit hostete
[FastAPI einen Starlette-Catch-all](https://github.com/KyleDerZweite/spellbook/blob/740b4d4c434234d19b1b87f928552d069860a604/backend/api/src/spellbook_api/http/application.py#L44).
Die eigene
[RouteRegistry](https://github.com/KyleDerZweite/spellbook/blob/740b4d4c434234d19b1b87f928552d069860a604/backend/api/src/spellbook_api/http/router.py#L73)
übernahm weiterhin Routing, Methoden, Parsing und Fehlerbehandlung. Der größte mögliche
Vereinfachungsschritt wäre native FastAPI-Nutzung mit APIRouter, Pydantic und zentraler
Fehlerbehandlung. Ein Litestar-Wechsel hat dafür keinen belegten Zusatznutzen.
[FastAPI dokumentiert APIRouter](https://fastapi.tiangolo.com/tutorial/bigger-applications/),
abgerufen am 2026-10-25.

Als erster begrenzter HTTP-Schnitt könnten doppelte Deck-/Category-Error-Mapper im vorhandenen
[error_response](https://github.com/KyleDerZweite/spellbook/blob/740b4d4c434234d19b1b87f928552d069860a604/backend/api/src/spellbook_api/http/errors.py#L49)
zusammenlaufen. Danach könnten explizite Pydantic-Modelle den
[FIELDS-Interpreter für neun geschlossene Commands](https://github.com/KyleDerZweite/spellbook/blob/740b4d4c434234d19b1b87f928552d069860a604/backend/api/src/spellbook_api/http/mtg/routes_commands.py#L17)
ersetzen. Dabei sind strikte Typprüfung, `extra="forbid"`, die Unterscheidung zwischen Abwesenheit
und `null` sowie Authority-Validierung erforderlich. Die am 2026-10-25 geprüften Pydantic-Dokumente
beschreiben [Strict Mode](https://docs.pydantic.dev/latest/concepts/strict_mode/) und
[Extra-Felder](https://docs.pydantic.dev/latest/api/config/#pydantic.config.ConfigDict.extra).

Native Router wären ein größerer späterer Schnitt mit ausdrücklich ausgewähltem einfacherem
HTTP-Vertrag und gleichzeitigen Web-/Android-Caller- und Teständerungen. Historische
Node-Zahlen-/HTTP-Eigenheiten dürfen ausdrücklich entfallen. Der vorhandene
OpenAPI-Publikationsowner bleibt zunächst bestehen; generiertes OpenAPI wäre eine eigene
Verantwortlichkeitsentscheidung. Die Acceptance eines späteren Schnitts müsste sichere
Fehlerantworten, Konfliktdaten, fehlende Felder und explizites `null` gegen die betroffenen Caller
prüfen. Auth, Account-Isolation, Receipts, Cookies und echte Multipart-Korrektheit brauchen
weiterhin aussagekräftige Acceptance. Der Core-Fingerprint-Serializer darf wegen persistierter
Mutation-Fingerprints nicht pauschal verschwinden.

Die
[Psycopg-Abstraktion](https://github.com/KyleDerZweite/spellbook/blob/740b4d4c434234d19b1b87f928552d069860a604/backend/core/src/spellbook_core/db.py#L15)
war bereits klein. Row-Typisierung mischte `class_row`-Dataclasses, `Any`-/Dict-Zugriffe und
positionale Spaltenlisten. Vorhandene typisierte Projektionen sollten nur dort wachsen, wo sie
doppeltes Feldwissen entfernen. SQLAlchemy Core oder ORM bräuchten geänderte
Connection-/Transaction-Verantwortlichkeiten. Alembic bleibt Kandidat bei konkreter
Migration-Authoring-Reibung und müsste dann den alten Runner ersetzen. Ein dauerhafter
Parallelworkflow und SQLAdmin ohne tatsächlichen Admin-Anwendungsfall vereinfachen hier nichts.

[Passwords](https://github.com/KyleDerZweite/spellbook/blob/740b4d4c434234d19b1b87f928552d069860a604/backend/core/src/spellbook_core/passwords.py#L17)
verwendete stdlib-scrypt, `secrets` und `compare_digest`; Sessions waren opaque und widerrufbar.
Eigene kryptografische Grundverfahren lagen damit nicht vor. OAuth/OIDC und Authlib bleiben Optionen
für eine spätere Federation-Anforderung. Ein lokaler Auth-Rewrite, generisches RBAC oder
Admin-Features sind nicht ausgewählt. Kleine private Password-Helper-Duplikation ist Routinewartung.

Der Operations-Audit fand veraltete API-Zuständigkeit für `VALUE_HISTORY_ENABLED` in
[Deployment](https://github.com/KyleDerZweite/spellbook/blob/740b4d4c434234d19b1b87f928552d069860a604/docs/operations/deployment.md#L569)
und wirkungslose API-Environment-Weitergabe. Vorschläge sind korrekte State-Ownership,
Core-PostgreSQL-Tests im eigenen Environment mit der bereits verwendeten Pool-Bibliothek als
Dev-Abhängigkeit und Entfernung dreier Frontend-Backend-Operator-Forwarder. Root-/Python-Commands
und sinnvolle installierte Wheeltests außerhalb des Checkouts sollen bleiben. Die jüngste
CI-Reduktion soll bestehen bleiben; weitere Prüf-Frameworks sind nicht begründet.

Roots vorgeschlagene Reihenfolge war Error-Owner-Bereinigung und Command-Modelle, opportunistische
typisierte SQL-Rows sowie Operations-/Environment-Vereinfachung. Der größere native HTTP-Vertrag
folgt erst als entworfener und ausgewählter Schnitt.

Grundlage waren die unabhängigen statischen Audits
[HTTP](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-standardization-http-20261025-r1),
[Persistence](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-standardization-persistence-20261025-r1),
[Auth](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-standardization-auth-20261025-r1)
und
[Operations](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-standardization-operations-20261025-r1).
Sie belegten weder Runtime-/Deployment-Akzeptanz noch gemessene Einsparungen, Benchmarks oder
risikofreien Aufwand.

## Ausgewählte Umsetzung und Neubewertung vom 2026-10-25

Später am 2026-10-25 akzeptierte Kyle native FastAPI-Router und Pydantic sowie die vorgeschlagenen
Workflow-Vereinfachungen zur Umsetzung. Python und PostgreSQL bleiben ausgewählt. Quelle:
[Nutzerentscheidungen](t3-thread://v1/6a511157-806c-4627-afee-58aaf9a7a759). Der
[native HTTP-Entwurf](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-native-http-design-20261025-r1)
und seine
[Review-Korrektur](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-native-http-design-review-20261025-r1)
halten die ausgewählten Verantwortlichkeiten fest, einschließlich Valuation vor Inventory. Bei
`KyleDerZweite/spellbook@14d0b9b10b96f9975d332fc8b0df123979e79ddd` sind Pydantic für
[neun Commands](https://github.com/KyleDerZweite/spellbook/blob/14d0b9b10b96f9975d332fc8b0df123979e79ddd/backend/api/src/spellbook_api/http/mtg/routes_commands.py)
und die
[zentrale Fehlerbehandlung](https://github.com/KyleDerZweite/spellbook/blob/14d0b9b10b96f9975d332fc8b0df123979e79ddd/backend/api/src/spellbook_api/http/errors.py)
integriert. Die vollständige native Router-Umstellung und Bereinigung öffentlicher Legacy-Typen
liefen damals noch. Diesen Zwischenstand überholt der
[Implementierungsstand](#implementierungsstand-und-evidenz-vom-2026-10-25) vom selben Tag.

Kyle bekräftigte nach damaliger Interpretation ein späteres AdminPanel für Benutzer, DB-Prüfungen
und Worker sowie ein späteres MLPanel. Die sichere ML-Zuordnung ist durch die
[spätere Klarstellung](#admin-klarstellung-vom-2026-10-25) überholt; die folgenden ML-Vorschläge
sind keine bestätigten Anforderungen. Das veranlasste eine Neubewertung von Persistence und Auth,
keine Freigabe zur Implementierung von Panels, ORM oder Auth. Die
[Admin-/ML-Bewertung](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-admin-ml-reevaluation-20261025-r1)
enthält folgende Vorschläge, keinen neuen Vertrag. Ein AdminPanel macht SQLAdmin und wenige
Staff-Permissions zu konkreten Kandidaten. Benutzerverwaltung und Worker-Operationen brauchen jedoch
Core-Commands mit fachlichen Prüfungen. Für ML betreffen Metadaten, Experimente und Review eigene
Abläufe; generisches DB-CRUD beschreibt diese Aufgaben unvollständig. Die vorläufige Empfehlung
bleibt deshalb ein auf Aufgaben ausgerichtetes FastAPI-/Psycopg-Panel. Ein Hybrid mit SQLAlchemy,
Alembic und SQLAdmin kommt erst infrage, wenn tatsächliche CRUD-Anforderungen den zusätzlichen
Persistence-Stack rechtfertigen. Bei ausgewähltem Alembic-Cutover erlaubt die
[Pre-release-Policy](./interface-removal.md#erweiterter-verzicht-vom-2026-10-25) eine neue Baseline
ohne Adapter für das alte Migration-Ledger. Das ist eine Option für einen späteren Schnitt, kein
bereits ausgewählter Wechsel. Auth sollte beim späteren Panel dieselbe Identity mit wenigen
Staff-Permissions und auditierten Commands verwenden. Authlib bleibt für künftige Federation
denkbar. Ein neues JWT-System, ein TypeScript-Service oder ein allgemeines Rollenframework sind
dadurch nicht ausgewählt. Die optionale Klärung des ML-Workflows blieb offen; Kyle wählte weder
Training als Schwerpunkt noch MLflow. Diese Empfehlungen brauchen vor Umsetzung einen ausgewählten
Umfang und konkrete Panel-Anforderungen.

## Admin-Klarstellung vom 2026-10-25

Später am 2026-10-25 erklärte Kyle, mit ML-Panel vermutlich das Admin-Panel gemeint zu haben. Die
konkrete Zukunftsabsicht betrifft Benutzerverwaltung, DB-Prüfungen und Worker. Ein separates
ML-Panel blieb zu diesem Zeitpunkt unentschieden und war nicht zur Umsetzung beauftragt. Diese
Einordnung wird durch die
[anschließende Bestätigung](#admin-bestätigung-und-ml-zurückstellung-vom-2026-10-25) überholt. Roots
frühere Erklärung zu Trainingsdaten, Modellversionen und Evaluationen beschrieb seine
Interpretation, keine akzeptierte ML-Anforderung. Quelle:
[Nutzerkorrektur im Strategiedialog](t3-thread://v1/6a511157-806c-4627-afee-58aaf9a7a759),
Position 3772. Zur Zusammenarbeit gilt die
[Voice-to-Text-Präferenz](./priorities.md#voice-to-text-präferenz-vom-2026-10-25).

## Admin-Bestätigung und ML-Zurückstellung vom 2026-10-25

Anschließend bestätigte Kyle am 2026-10-25 ausdrücklich die Zukunftsabsicht eines Admin-Panels für
Benutzerverwaltung, DB-Prüfungen und Worker. Ein separates ML-Panel ist vorerst nicht geplant; dies
ersetzt die [zuvor offene Einordnung](#admin-klarstellung-vom-2026-10-25). Erst konkrete
Erkennungs-, Scanning- oder Jetson-Anforderungen wären Anlass zur Neubewertung. Jetson ist die
kontextuelle Deutung der Voice-to-Text-Eingabe, keine Hardware-Roadmap. Die Klarstellung beauftragt
weder Panel-Implementierung noch ORM, Auth-Umbau oder ML-Service. Quelle:
[Erneute Nutzerklarstellung im Strategiedialog](t3-thread://v1/6a511157-806c-4627-afee-58aaf9a7a759),
Position 3792, ItemID `turn-item:message:73b69307-b5cd-46e7-8622-84b6f0a2c644`.

## Implementierungsstand und Evidenz vom 2026-10-25

Am 2026-10-25 implementierte der ungemergte Kandidat bei
`KyleDerZweite/spellbook@b38820c90d092fc423ee05509eb0239012c76acd` alle 85 kanonischen
API-Operationen plus Discovery mit nativen FastAPI-Routern, Dependencies und globalen
Exception-Handlern. Die
[Assembly](https://github.com/KyleDerZweite/spellbook/blob/b38820c90d092fc423ee05509eb0239012c76acd/backend/api/src/spellbook_api/http/application.py)
und
[neun strikten Pydantic-Commands](https://github.com/KyleDerZweite/spellbook/blob/b38820c90d092fc423ee05509eb0239012c76acd/backend/api/src/spellbook_api/http/mtg/command_models.py)
ersetzen RouteRegistry/Catch-all und FIELDS-Interpreter. Node-HTTP-/JSON-/Fetch-Emulation sowie
historische NULL-Hash-/Acknowledgement- und ScanLegacyNoRepeat-Adapter, öffentliche Legacy-DTOs und
Client-Zweige sind entfernt. Der frameworkfreie Core behält aktuelle Fingerprints und Receipts.
Quelle:
[Implementierungsowner](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-native-http-design-20261025-r1).

Die
[Workflow-Konfiguration](https://github.com/KyleDerZweite/spellbook/blob/b38820c90d092fc423ee05509eb0239012c76acd/.github/workflows/ci.yml)
und
[Core-Dev-Abhängigkeiten](https://github.com/KyleDerZweite/spellbook/blob/b38820c90d092fc423ee05509eb0239012c76acd/backend/core/pyproject.toml)
verwenden das eigene Core-Testenvironment samt bereits genutztem Pool-Paket. State besitzt
`VALUE_HISTORY_ENABLED`; drei Frontend-Operator-Forwarder entfallen, Root-Commands bleiben. Mypy,
Boundary-Prüfungen und die frühere CI-Reduktion bleiben erhalten. Django, ORM, Auth-Plattform und
neue Framework-Abhängigkeiten wurden nicht implementiert. Die
[Admin-/ML-Neubewertung](#ausgewählte-umsetzung-und-neubewertung-vom-2026-10-25) bleibt eine spätere
Option ohne ausgewähltes Panel oder MLflow.

Unabhängige finale
[Standards](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-native-live-standards-20261025-r3)-
und
[Spec-Reviews](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-native-live-spec-20261025-r3)
meldeten Source-PASS bei B388. Der
[Runtime-Owner](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-native-functional-verification-stage1-20261025-r1)
bestätigte betroffene Recovery-Fälle, echte Host-/Header-Proben und Desktop-/Narrow-Browserabläufe.
Die vollständigen HTTP-Läufe bei B388 und
[D08](https://github.com/KyleDerZweite/spellbook/commit/d08f82f578af0c2a9675a4df13dac43f327b515d)
hatten jeweils 114 Pass, drei Fail und vier Skip. D08 bestätigte physisches LISTEN-Ende und
HTTP-Schließung; eine alte Prozess-Exit-Assertion verursachte weiterhin den Fehler.
[AD5](https://github.com/KyleDerZweite/spellbook/commit/ad5a468f1ee3f5ded26e081979693c34051300ed)
korrigierte diese Assertion ohne Production-Änderung; der vollständige Stage-5-Neulauf bestand 117
von 121 Tests bei null Fehlern und vier Skips. Beide PostgreSQL-Shutdown-Fälle bestätigten
Listener-Ende, HTTP-Schließung, SIGTERM und keine verbleibenden PID-Verbindungen. Dieser Pass
überholt die betroffenen Fehler; Stage-2-/3-/4-Fehlhistorie bleibt im Originalrecord erhalten.
Quellenpositionen im Runtime-Record: 235 für die alte Listener-Assertion, 279 für den Exit-Fehler
und 299 für den AD5-Pass, zuletzt ItemID
`turn-item:provider:codex:native-item:msg_01ad806c69c0226d016add4f97692c81918dbd5a4d96d18b38`.
Android-Lint, 32 JVM-Tests und Assemble bestanden bei D08; Geräteprüfungen blieben unausgeführt.
Frühere Core-/Receipt-, Scan- und Sync-Evidenz stammt von
[11f](https://github.com/KyleDerZweite/spellbook/commit/11fca691810530fb228fb3cdb4dc64047452023d)
mit unverändertem relevantem Source und wurde nicht als neuer Gesamtlauf ausgegeben. Exakte
Transient-Ergebnisse und CI-Evidenz gehören in
[PR 276](https://github.com/KyleDerZweite/spellbook/pull/276) und den Runtime-Record.

Node/Fetch kann doppelte Header vor der API verwerfen; deshalb prüft Web die Raw-Header vor Proxy
und Session-Verarbeitung. Erwartete Psycopg-Fehler brauchen einen bekannten nativen Handler, weil
die generische ServerErrorMiddleware nach der Antwort erneut wirft und gepoolte HTTP-Verbindungen
schließen kann. Deterministische SQLSTATE-57014-Injektion ersetzt `pg_sleep`-Zeitgrenzen und erhält
den Rollback-/Retry-Nachweis. Historisches First-Duplicate-Boolean-Verhalten begründet keine
aktuelle Acceptance. Die Listener-Tests prüfen tatsächliches LISTEN und Prozessende über PID statt
interner Application-Name-Formate. Uvicorn 0.54.0 wirft nach graceful shutdown SIGTERM erneut;
korrekt sind null ExitCode und genau dieses Signal. Stage 5 stellte Tabellenbaseline,
Catalog-Zustand und Migration-Hashes wieder her, gab die Lease frei und beendete eigene Prozesse und
Container; Benchmark-Daten blieben unberührt. Die frühere Stage-2-Abweichung durch abgelaufene
QR-Zeilen bleibt als Cleanup-Grenze dokumentiert. Die
[Evidenzverantwortung](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/architecture/python-migration-evidence-baseline.md#native-implementation-evidence-2026-10-25)
verweist auf die Originalrecords und fehlende Target-Prüfungen. Die
[Pre-release-Policy](./interface-removal.md#erweiterter-verzicht-vom-2026-10-25) ist bereits
kanonisch; historische Daten-Upgrades sind kein Acceptance-Gate. Zum damaligen Evidenzstand wurden
Merge und Production-Deployment nicht ausgeführt; die spätere Merge-Freigabe steht im
[Retro-Nachtrag](#ausgewählte-retro-maßnahmen-und-implementierung-vom-2026-10-25). Integration und
Acceptance bleiben bei [Root](t3-thread://v1/6a511157-806c-4627-afee-58aaf9a7a759).

## Ausgewählte Retro-Maßnahmen und Implementierung vom 2026-10-25

Später am 2026-10-25 akzeptierte Kyle alle drei Empfehlungen des Interviews und damit den
Umsetzungsschnitt der fünf Retro-Maßnahmen. Ausgewählt sind sichere Diagnosen im Test und normalen
Betrieb, gezielte Shutdown-Prüfung vor dem vollständigen HTTP-Lauf, automatischer Paket-Refresh vor
Python-Tests sowie gebündelte Wiki-Pflege mit präzisen Quellenangaben. Quelle:
[Strategiedialog](t3-thread://v1/6a511157-806c-4627-afee-58aaf9a7a759), Retro Position 3843,
Interview Positionen 3845 und 3854, Zustimmung Position 3859, ItemID
`turn-item:message:9a5d5a04-14a9-49ed-b27a-1a51c27e0c2e`. Die Zustimmung autorisiert Commit und
Merge von PR 276 nach Verifikation und überholt die frühere Vorgabe, den Integrationsstand ungemergt
zu belassen. Production-Deployment bleibt eine getrennte Operation.

Der
[Design-Review](t3-thread://v1/thread:delegated-task:command%3Amcp%3A9e10a3f5-df85-461c-b846-8bcb828bdbf2%3Adelegate-task%3Aspellbook-retro-remedy-design-review-20261025-r1),
Position 15, meldete PASS für diesen begrenzten Schnitt.
[Commit 4d83ac3](https://github.com/KyleDerZweite/spellbook/commit/4d83ac3766be0e590246669fbaf24d1b41b1b545)
implementiert den paketbezogenen Testaufruf mit Frozen-Refresh und präzisiert den nativen
SIGTERM-Vertrag.
[Commit 214137e](https://github.com/KyleDerZweite/spellbook/commit/214137ec7f790a328659edf5eb84c1dc879d5121)
implementiert begrenzte sichere Prozessdiagnosen nach Readiness und die normale
Web-Proxy-Fehlermeldung.
[Repository verification](../../operations/02_verification_and_ci.md#python-api-and-core) beschreibt
Testaufruf und getrennte Installed-Wheel-Acceptance; die
[HTTP-Anleitung](../../operations/02_verification_and_ci.md#local-checks) besitzt
Shutdown-Reihenfolge und Voraussetzungen, der
[Evidenzabschnitt](../../operations/02_verification_and_ci.md#tool-output-and-evidence) den
Diagnosevertrag. Die
[Wiki-Pflege](./wiki-maintenance.md#akzeptierte-pflegepräzisierung-vom-2026-10-25) beschreibt die
ausgewählte Themenbündelung. Neue Laufzeitprüfungen dieser Änderungen und finale Integration bleiben
bei Root; [PR 276](https://github.com/KyleDerZweite/spellbook/pull/276) besitzt deren genaue
Commands, Ergebnisse, fehlende Target-Evidenz und aktuellen Merge-Status. Die älteren Runtime-Pässe
oben belegen keinen neuen CI-, PostgreSQL- oder Browserlauf.

## Base-port closure decision on 2026-11-09

On 2026-11-09 Kyle selected closing delivered Python base-port work in epic #245 and its native
sub-issues while owner testing continues along the way. This supersedes the obsolete requirement to
keep delivered implementation open for owner testing of an unmerged candidate.
[PR 276](https://github.com/KyleDerZweite/spellbook/pull/276) already merged the source; the
[migration contract](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/architecture/python-backend-migration.md)
remains the functional owner. This decision claims no new target acceptance, deployment or passed
unavailable checks. Live S3/provider runs, natural daily value observation and physical
Android/Keystore evidence remain unverified in the recorded migration evidence. Production cutover
and productive migrator rollout remain separately authorized operational work in
[#265](https://github.com/KyleDerZweite/spellbook/issues/265) and
[#266](https://github.com/KyleDerZweite/spellbook/issues/266). Source:
[Owner decision](t3-thread://v2/f585cbc1-cdb3-43db-bd4b-fbeb5353dd3d/46d5fcc9-3c0d-47d2-bfd1-746de36d8046),
position 123, ItemID `turn-item:message:4336e373-4549-4182-89c6-1d1cf3cc7f25`.

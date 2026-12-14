# WoodBeat organisieren

Die [Festivalseite](https://vebzyyhere.github.io/woodbeat/) bleibt offen. Der [Orga-Bereich](https://vebzyyhere.github.io/woodbeat/orga.html) benötigt ein bestätigtes persönliches Konto und eine separate Freigabe. Der öffentliche Link, der Browser eines Gastes und ein Einladungslink reichen dafür jeweils nicht aus.

## Erstes Konto und weitere Orga-Mitglieder

1. Im [WoodBeat-Projekt unter Authentication → Users](https://supabase.com/dashboard/project/fvuseciopsycvdvabxbp/auth/users) ein persönliches Konto mit E-Mail und einem eigenen starken Passwort anlegen. Eine Adresse nur dann als bestätigt markieren, wenn die Identität geprüft ist. Ein vorhandenes bestätigtes Konto kann direkt verwendet werden.
2. Im [SQL-Editor](https://supabase.com/dashboard/project/fvuseciopsycvdvabxbp/sql/new) die Beispieladresse ersetzen und die folgende Freigabe ausführen. Echte Adressen und Passwörter gehören nie in Git oder die Website.

```sql
insert into wb_team.orga(email)
select lower(email) from auth.users
where lower(email) = lower('name@example.org')
  and email_confirmed_at is not null and deleted_at is null
on conflict do nothing returning email;
```

3. Der Eintrag muss für eine neue Freigabe genau die gewünschte Adresse zurückgeben. Mit diesem Konto beim Orga-Login anmelden. Beim Neuladen und nach Ablauf der Sitzung ist eine erneute Anmeldung erforderlich.

Zum Entziehen der Freigabe die passende Adresse direkt im SQL-Editor entfernen. Jede neue Orga-Anfrage prüft die Liste erneut. Vor einem Kontowechsel oder einer Änderung der E-Mail die alte Adresse entfernen.

```sql
delete from wb_team.orga where email = lower('name@example.org');
```

## Einladungen und Zusagen

- Unter **Einladungen** ein privates Kürzel eintragen, den Link erstellen und sofort kopieren. Der Link wird nur einmal angezeigt. Falls er verlorengeht, den unbenutzten Link widerrufen und einen neuen erzeugen.
- Den persönlichen Link im Einzelchat teilen. Der Gast sagt auf der Festivalseite zu und wählt anschließend **Einladung verknüpfen**. Gäste können auch über den normalen Link zusagen. Der Orga-Bereich zeigt die Zuordnung.
- Der zufällige Code gilt 90 Tage und kann einmal verknüpft werden. Wer den Link vor der Verknüpfung bekommt, kann ihn verwenden. Das ist keine Identitätsprüfung. **Standort, private Bilder und Pool-Link immer separat über einen vertrauten Kanal teilen.**
- Zusage, Pass und Helferwünsche hängen am Browser des Gastes. Ein Gerätewechsel oder das Löschen der Browserdaten kann zu doppelten Zusagen führen. Bei einer Absage werden der Pass, seine Bestätigungen und Helferwünsche gelöscht. Der Einladungslink bleibt verbraucht.
- Unter **Teams** Anfragen annehmen oder ablehnen. Geschlossene Teams nehmen keine weiteren Wünsche an. Bestehende Anfragen und Bestätigungen bleiben erhalten. Die genaue Schicht sprecht ihr miteinander ab.
- Die Orga kann mit **Aktualisieren** den aktuellen Stand laden. Gäste sehen den Stand unter **Mithelfen** und im Pass. Die Orga kann Erinnerungen über das Teilen-Menü vorbereiten. Empfänger selbst auswählen.

## Beiträge

Der Betrag auf dem Pass entspricht der Ticketart. Die Orga prüft den tatsächlichen Zahlungseingang außerhalb der Seite und bestätigt ihn im Bereich **Gäste**. Die Summen dort zählen ausschließlich aktuell bestätigte Tickets. Nach Änderungen an Name oder Ticket den Eintrag prüfen. Über **Wieder öffnen** lässt sich eine Bestätigung zurücknehmen. Kein Zugriff auf PayPal, kein automatisches Einziehen, keine Erstattung und keine Buchführung. Zahlungsbelege getrennt aufbewahren. Bei gleichen Namen vor der Zuordnung nachfragen.

Die private Kostenaufteilung und mögliche Zahlungen für Tickets oder Getränke getrennt beurteilen. Vor dem Einsammeln die aktuellen [deutschen PayPal-Bedingungen](https://www.paypal.com/de/legalhub/paypal/useragreement-full) und die Bedingungen für den konkreten Pool prüfen. Ein privater Gästekreis allein klärt die rechtliche Einordnung nicht.

## Technische Hinweise

Die bestehende Datenbank hat die Erweiterung bereits. Für ein neues Projekt zuerst `supabase/setup.sql`, anschließend einmal `supabase/crew.sql` ausführen. Das Schema `wb_team` bleibt außerhalb der öffentlich exponierten API-Schemas. Gast- und Orga-Funktionen haben getrennte Rechte. Die Anmeldung verwendet Supabase Auth mit E-Mail und Passwort, der Zugriffstoken bleibt im Speicher des Orga-Tabs. Die Website enthält ausschließlich den öffentlichen Projektschlüssel.

Vor dem nächsten Festival Zusagen, Beiträge und Privatsphäre mit der Orga prüfen. Der Datenbestand ist für eine Ausgabe ausgelegt. Verbrauchte Einladungen und nicht mehr benötigte Einträge nach Absprache mit der Orga entfernen.

Die Datenbankabläufe lassen sich lokal mit PGlite und simulierten Auth-Sitzungen im Speicher testen. Im Projektstamm ausführen. Die temporäre Installation hat keinen Einfluss auf die Abhängigkeiten der Website.

```sh
testdir=$(mktemp -d)
npm install --prefix "$testdir" @electric-sql/pglite@0.3.14
cp scripts/crew-check.mjs "$testdir/"
node "$testdir/crew-check.mjs"
```

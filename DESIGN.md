---
name: WoodBeat
description: Ein Konzertplakat für das Wochenende auf dem Stückle.
colors:
  nacht: "#031d1b"
  nacht-2: "#0e3933"
  creme: "#fff1d2"
  orange: "#ff993e"
  moos: "#345d52"
  linie: "#fff1d244"
  linie-hell: "#031d1b44"
typography:
  titel:
    fontFamily: "Anton, sans-serif"
    fontSize: "clamp(50px, 7.5vw, 116px)"
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.01em"
  text:
    fontFamily: "'Familjen Grotesk Variable', system-ui, sans-serif"
    fontSize: "18px"
    lineHeight: 1.5
  mono:
    fontFamily: "'Martian Mono Variable', monospace"
    fontSize: "11px"
    lineHeight: 1.6
    letterSpacing: "0.08em"
  pinsel:
    fontFamily: "'Caveat Brush', cursive"
    fontSize: "clamp(26px, 3vw, 54px)"
    fontWeight: 400
    lineHeight: 1.08
  knopf:
    fontFamily: "'Familjen Grotesk Variable', system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 700
rounded:
  knopf: "999px"
  eingabe: "16px"
  ticket: "28px"
spacing:
  rand: "clamp(18px, 4vw, 90px)"
  luft: "clamp(68px, 8vw, 132px)"
  spalte: "24px"
components:
  knopf-orange:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.nacht}"
    rounded: "{rounded.knopf}"
    typography: "{typography.knopf}"
    padding: "0 24px"
  knopf-orange-hover:
    backgroundColor: "{colors.creme}"
  knopf-dunkel:
    backgroundColor: "{colors.nacht}"
    textColor: "{colors.orange}"
    rounded: "{rounded.knopf}"
    typography: "{typography.knopf}"
    padding: "0 24px"
  knopf-dunkel-hover:
    backgroundColor: "{colors.nacht-2}"
  knopf-rand:
    rounded: "{rounded.knopf}"
    typography: "{typography.knopf}"
    padding: "0 24px"
  knopf-rand-dunkel:
    textColor: "{colors.nacht}"
    rounded: "{rounded.knopf}"
    typography: "{typography.knopf}"
    padding: "0 24px"
  navigation-fest:
    backgroundColor: "{colors.nacht}"
    textColor: "{colors.creme}"
    height: "72px"
  reiter-aktiv:
    backgroundColor: "{colors.nacht}"
    textColor: "{colors.orange}"
    rounded: "{rounded.knopf}"
    padding: "0 20px"
  eingabe:
    textColor: "{colors.nacht}"
    rounded: "{rounded.eingabe}"
    padding: "12px 18px"
  ticket-haupt:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.nacht}"
    rounded: "{rounded.ticket}"
---

# Design System: WoodBeat

## Overview

**Die Lichtung als Konzertplakat**

Die gebogene Wortmarke greift das alte Festivalbanner auf. Durch ihre Druckstruktur schimmert der Nachthimmel. Tannen rahmen die Bühne, die Lichterketten lenken den Blick zum DJ.

Beim Scrollen rückt die Bühne näher. Darunter wechseln sich dunkle und papierhelle Flächen ab. Die große Schrift bleibt, während feine Linien das Programm gliedern.

- Körnige Illustrationen mit warmem Bühnenlicht
- Enge Versalien und kurze Pinselstriche
- Runde Knöpfe und Tickets mit Abrisskante

## Colors

Nacht und Creme tauschen auf hellen Abschnitten ihre Rollen als Grund und Schrift. Orange markiert Aktionen, Abstimmungsergebnisse und die Zusage. Moos hebt Uhrzeiten und Hinweise auf Creme hervor. Die beiden Linienfarben trennen Listen auf dunklem und hellem Grund.

## Typography

Anton setzt Abschnittstitel in Versalien. Familjen Grotesk trägt Fließtext und Knöpfe, Martian Mono kennzeichnet Zeiten und Feldnamen. Caveat Brush bleibt kurzen persönlichen Zeilen vorbehalten. Der Spruch unter der Wortmarke steht um 3° nach links geneigt.

## Layout

Die Lichtung füllt den Bildschirm. Die Abschnitte darunter haben bis zu 1380 px Inhaltsbreite. Ab 800 px nutzen Abstimmung und Infos zwölf Spalten, darunter stehen die Inhalte untereinander. Bis 600 px folgen die Seitenränder der Navigation.

## Elevation & Depth

Schatten heben Wortmarke, Spruch und Aufkleber vom Wald ab. Listen bleiben flach. Bei reduzierter Bewegung entfallen Animationen und Übergänge.

## Shapes

Knöpfe und Reiter haben halbrunde Enden. Im DJ-Dialog sind die Felder enger gerundet (8 px) als im Zusageformular. Die gestrichelte Abrisskante sitzt ab 1000 px rechts am Ticket, sonst unten.

## Components

- **Navigation** liegt transparent über dem Wald und wird beim Scrollen dunkel. Bis 999 px öffnet der Menüknopf die Linkliste.
- **Knöpfe** kippen beim Überfahren um 1° nach links und schrumpfen beim Drücken auf 97 %. Während des Speicherns sinkt die Deckkraft auf 60 %.
- **Reiter** zeigen die Auswahl durch dunkle Füllung, orange Schrift und eine Neigung von −2°.
- **Zusage** zeigt fehlerhafte Felder mit gestricheltem Rand. Der dunkle Fokusring bleibt auf Orange sichtbar.

## Do's and Don'ts

- Tastaturfokus mit einem 3 px breiten Ring hervorheben, auf dunklem Grund in Orange, auf Creme und Orange in Nacht.
- Den gebogenen WoodBeat-Schriftzug nicht durch gesetzte Versalien ersetzen.

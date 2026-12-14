import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cent, euro, standard, barSetzen, programmSetzen, festivalSetzen } from '../src/plan.js';
import { BAR, FESTIVAL, LINEUP, TIMETABLE } from '../src/data.js';

test('Getränke mit Centbeträgen, Komma und Punkt, kein Runden ungültiger Eingaben', () => {
  for (const wert of ['3,5', '3.50', ' 3,50 ']) assert.equal(cent(wert), 350);
  for (const wert of ['1,999','-1','1e2','','NaN','0.000','1.000,00']) assert.equal(cent(wert),null);
  assert.equal(cent('0'),0);
  assert.equal(euro(350),'3,50 €');
  assert.equal(euro(0),'0 €');
  barSetzen([{ kategorie:'Alkoholfrei', name:'Mate', cent:225 }]);
  assert.deepEqual(BAR[0].drinks, [{ name:'Mate', preis:'2,25 €' }]);
});

test('Afterhour unter Samstag, DJ-Slot am Sonntag', () => {
  programmSetzen(standard.programm);
  assert.equal(LINEUP.at(-1).tag,'Sonntag');
  assert.equal(TIMETABLE[1].slots.at(-1).time,'01:00');
});
test('Monatswechsel und Berliner Sommerzeit', () => {
  festivalSetzen({ datum:'2027-07-30', motto:'Test', info:'' });
  assert.equal(FESTIVAL.datumKurz,'30. Juli–1. August 2027');
  assert.equal(new Date(FESTIVAL.endISO).toISOString(),'2027-08-01T13:00:00.000Z');
});

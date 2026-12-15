import { TICKETS } from './data.js';
import { cent, euro } from './plan.js';

// Nur echte PayPal-Pool-Pfade. Zusätzliche Tracking-Parameter werden verworfen.
export function poolAdresse(wert) {
  if (!wert?.trim()) return '';
  const eingabe = wert.trim().split(/[?#]/,1)[0];
  const muster = /^https:\/\/((?:www\.)?paypal\.com|paypal\.me)\/(?:[a-z]{2}\/)?pools?\/(?:c\/)?[a-zA-Z0-9_-]+\/?$/;
  return eingabe.length <= 600 && muster.test(eingabe) ? eingabe : null;
}

export const standardPreis = key => cent(TICKETS.find(t => t.key === key).preis.replace('€',''));
export const preisVon = (stand,g) => stand.betraege?.[g.id] ?? standardPreis(g.ticket);

export function bestand(stand) {
  const basis = { weekend:0, day:0, bezahlt:0, offen:0, plus:0, minus:0 };
  for (const g of stand.gaeste) {
    basis[g.ticket]++;
    basis[g.bezahlt ? 'bezahlt' : 'offen'] += preisVon(stand,g);
  }
  for (const zeile of stand.redaktion.kasse.daten) {
    basis[zeile.art === 'Ausgabe' ? 'minus' : 'plus'] += zeile.cent;
  }
  basis.kasse = basis.bezahlt + basis.plus - basis.minus;
  return basis;
}

// Planwerte sind Gesamtzahlen inklusive der aktuellen Zusagen. Schon zugesagte
// Tickets behalten ihren Preis, auch wenn die Orga neue Tarife veröffentlicht.
export function kalkulation(basis, plan, preise) {
  const weekend = Math.max(plan.weekend,basis.weekend);
  const day = Math.max(plan.day,basis.day);
  const anzahl = { fix:1, weekend, day, kopf:weekend + day };
  const weitere = (weekend-basis.weekend)*preise.weekend + (day-basis.day)*preise.day;
  const posten = plan.kosten.map(z => z.cent * anzahl[z.basis]);
  const kosten = posten.reduce((summe,n) => summe+n,0);
  const reserve = Math.ceil(kosten*plan.reserve/100);
  const ausgaben = basis.minus + kosten + reserve;
  const einnahmen = basis.bezahlt + basis.offen + basis.plus + weitere;
  const saldo = einnahmen - ausgaben;
  const vorstrecken = Math.max(0,kosten-basis.kasse);
  return { anzahl, weitere, posten, kosten, reserve, einnahmen, ausgaben, saldo, vorstrecken };
}

export function szenario(basis, plan, preise, zahl) {
  const neu = zahl - basis.weekend - basis.day;
  if (neu < 0) return null;
  const weekend = Math.max(plan.weekend,basis.weekend);
  const day = Math.max(plan.day,basis.day);
  if (!weekend && !day) return null;
  const ziel = Math.round(zahl * weekend / (weekend+day));
  const wa = Math.min(basis.weekend+neu, Math.max(ziel,basis.weekend));
  return kalkulation(basis,{...plan,weekend:wa,day:zahl-wa},preise);
}

export function deckung(basis,plan,preise,art) {
  const jetzt = kalkulation(basis,plan,preise);
  if (jetzt.saldo >= 0) return 0;
  const variabel = plan.kosten.reduce((n,z) => n + (z.basis==='kopf'||z.basis===art ? z.cent : 0),0);
  const beitrag = 100*preise[art] - variabel*(100+plan.reserve);
  if (beitrag <= 0) return null;
  const fehlt = (jetzt.ausgaben - jetzt.reserve - jetzt.einnahmen)*100 + jetzt.kosten*plan.reserve;
  return Math.ceil(fehlt / beitrag);
}

export function exportText(basis,plan,preise) {
  const k = kalkulation(basis,plan,preise);
  const rows = [
    ['WoodBeat','Anzahl','Betrag in EUR'],
    ['Bestätigte Beiträge','',basis.bezahlt],['Offene Beiträge','',basis.offen],
    ['Weitere Tickets im Plan',k.anzahl.kopf-basis.weekend-basis.day,k.weitere],
    ['Weitere Einnahmen','',basis.plus],['Gebuchte Ausgaben','',-basis.minus],
    ...plan.kosten.map((z,i) => [z.name + (z.datum ? ' · ' + z.datum : ''),k.anzahl[z.basis],-k.posten[i]]),
    ['Reserve','',-k.reserve], ['Geplanter Saldo',k.anzahl.kopf,k.saldo],
    ['','',''], ['Kassenstand heute','',basis.kasse],['Heute vorzustrecken ohne Reserve','',k.vorstrecken],
  ];
  return '\uFEFF' + rows.map(([titel,n,betrag]) => {
    // Freitext nie als Formel in einer Tabellenkalkulation öffnen.
    const name = /^[\s]*[=@+\-]/.test(titel) ? "'" + titel : titel;
    const geld = typeof betrag === 'number' ? (betrag/100).toFixed(2).replace('.',',') : betrag;
    return ['"' + name.replaceAll('"','""') + '"',n,geld].join(';');
  }).join('\r\n');
}

export function tarifeSetzen(werte) {
  if (!werte) return;
  for (const t of TICKETS) {
    if (Number.isInteger(werte[t.key])) t.preis = euro(werte[t.key]);
  }
}

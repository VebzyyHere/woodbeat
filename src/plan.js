import { BAR, FESTIVAL, LINEUP, RUECKBLICK, TEAMS, TIMETABLE } from './data.js';

export const tage = ['Freitag', 'Samstag', 'Sonntag'];
export const zeiten = {};
export const euro = cent => (cent / 100).toLocaleString('de-DE', {
  minimumFractionDigits: cent % 100 ? 2 : 0, maximumFractionDigits: 2,
}) + ' €';

export function cent(text) {
  const match = /^(\d{1,6})(?:[,.](\d{1,2}))?$/.exec(text.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : null;
}

export const standard = {
  bar: BAR.flatMap(g => g.drinks.map(d => ({
    kategorie: g.kategorie, name: d.name, cent: cent(d.preis.replace('€', '')),
  }))),
  festival: [{ motto: FESTIVAL.jahresmotto, datum: '', info: '' }],
  programm: TIMETABLE.flatMap((tag, i) => tag.slots.map(slot => {
    const wochentag = tage[i + Number(slot.time < '06:00')];
    const act = LINEUP.find(a => a.tag === wochentag && a.zeit === slot.time);
    return {
      tag: wochentag, zeit: slot.time, titel: slot.title, notiz: slot.note,
      rolle: act?.rolle || '', name: act?.name || '', genre: act?.genre || '', track: '', bio: '',
    };
  })),
  chronik: [
    { jahr: '2021', titel: 'Die Schnapsidee', text: 'Das erste WoodBeat. Ein Stückle, ein paar Freunde und die Idee, selbst ein Festival zu machen.' },
    { jahr: String(RUECKBLICK.jahr), titel: 'Rückblick ' + RUECKBLICK.jahr, text: RUECKBLICK.text },
  ],
  kasse: [],
  dienste: Object.keys(TEAMS).map(team => ({ team, zeit: '' })),
};

export function inhalt(plan, teil) {
  return plan?.[teil]?.version ? plan[teil].daten : standard[teil];
}

export function barSetzen(daten) {
  const karte = new Map();
  for (const { kategorie, name, cent } of daten) {
    if (!karte.has(kategorie)) karte.set(kategorie, []);
    karte.get(kategorie).push({ name, preis: euro(cent) });
  }
  BAR.splice(0, BAR.length, ...Array.from(karte, ([kategorie, drinks]) => ({ kategorie, drinks })));
}

export const sortiere = (a,b) => tage.indexOf(a.tag) - tage.indexOf(b.tag) || a.zeit.localeCompare(b.zeit);

export function programmSetzen(daten) {
  LINEUP.length = 0;
  for (const tag of TIMETABLE) tag.slots = [];
  for (const slot of [...daten].sort(sortiere)) {
    const i = tage.indexOf(slot.tag) - Number(slot.zeit < '06:00');
    if (slot.rolle) LINEUP.push(slot);
    TIMETABLE[i].slots.push({
      time: slot.zeit, title: slot.titel, note: slot.notiz, act: slot.name,
    });
  }
}

export function festivalSetzen({ motto, datum, info }) {
  FESTIVAL.jahresmotto = motto;
  FESTIVAL.info = info;
  FESTIVAL.datumBekannt = !!datum;
  if (!datum) return;
  const fr = new Date(datum + 'T12:00Z');
  const so = new Date(+fr + 2 * 86400000);
  const ende = so.toISOString().slice(0, 10);
  // Die Schaltzeit in Berlin gilt jeweils zum Programmstart und -ende.
  const berlin = tag => {
    const stunde = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit' })
      .format(new Date(tag + 'T12:00Z'));
    return tag + 'T15:00:00+0' + (parseInt(stunde,10) - 12) + ':00';
  };
  FESTIVAL.startISO = berlin(datum);
  FESTIVAL.endISO = berlin(ende);
  const lang = new Intl.DateTimeFormat('de-DE',{ day:'numeric', month:'long', timeZone:'Europe/Berlin' });
  FESTIVAL.datumKurz = (fr.getUTCMonth() === so.getUTCMonth() ? fr.getUTCDate() + '.' : lang.format(fr))
    + '–' + lang.format(so) + ' ' + so.getUTCFullYear();
}

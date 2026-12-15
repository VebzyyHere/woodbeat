import { FESTIVAL, RUECKBLICK, UMFRAGEN } from './data.js';
import { anfrage } from './team-api.js';
import { standardPreis, tarifeSetzen } from './budget.js';
import { euro, barSetzen, festivalSetzen, inhalt, programmSetzen, zeiten } from './plan.js';
import { renderBar, renderRueckblick } from './sections.js';

const $ = id => document.getElementById(id);
const holen = () => anfrage('/rest/v1/rpc/wb_plan', {}).catch(() => null);

// Langsame Verbindungen dürfen den Einstieg nicht blockieren. Preise separat
// nachziehen, den Rest während einer laufenden Eingabe nur auf Wunsch wechseln.
export async function planLaden() {
  const laufend = holen();
  const plan = await Promise.race([laufend,new Promise(resolve => setTimeout(resolve,1400))]);
  if (plan?.preise) {
    tarifeSetzen(plan.preise);
    FESTIVAL.abPreis = euro(Math.min(plan.preise.day,plan.preise.weekend));
  }
  if (plan?.festival?.version) festivalSetzen(plan.festival.daten[0]);
  if (plan?.programm?.version) programmSetzen(plan.programm.daten);
  for (const zeile of inhalt(plan,'dienste')) zeiten[zeile.team] = zeile.zeit;
  if (FESTIVAL.info) {
    $('festival-info').hidden = false;
    $('festival-info').textContent = FESTIVAL.info;
  }
  let barVersion = -1;
  function aktualisieren(neu) {
    $('bar-status').hidden = !!neu?.bar;
    const abweichung = neu?.preise && ['weekend','day'].some(key => neu.preise[key] !== standardPreis(key));
    $('tarif-status').hidden = !!neu?.preise && !abweichung;
    $('tarif-status').textContent = abweichung
      ? 'Die Beiträge haben sich geändert. Lade den neuen Festivalplan, bevor du zusagst.'
      : 'Aktuelle Beiträge gerade nicht abrufbar. Die Preise sind vorläufig.';
    if (!neu?.bar) return;
    if (neu.bar.version > barVersion) {
      barVersion = neu.bar.version;
      barSetzen(inhalt(neu,'bar'));
      renderBar($('bar-liste'));
    }
    $('neustand').hidden = !abweichung
      && !['festival','programm','chronik','dienste'].some(
      key => neu[key]?.version > (plan?.[key]?.version || 0));
  }
  aktualisieren(plan);
  if (!plan) laufend.then(aktualisieren);
  $('neustand').onclick = () => location.reload();
  const refresh = () => { if (!document.hidden) holen().then(aktualisieren); };
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  setInterval(refresh,45000);
  chronik(inhalt(plan,'chronik'));
  const box = document.querySelector('.hero');
  const licht = () => {
    const stunde = new Date().getHours();
    box.dataset.licht = stunde < 6 || stunde >= 22 ? 'nacht' : stunde < 17 ? 'tag' : 'abend';
  };
  licht();
  setInterval(licht,60000);
  rundgang();

  UMFRAGEN.push({
    id:'award-2027', frage:'WoodBeat Award · Euer Kultmoment?', multi:false,
    options:[
      { key:'licht', label:'Das erste Licht auf der Bühne' },
      { key:'usb', label:'Die große USB-Stick-Suche' },
      { key:'feuer', label:'Der letzte Stuhl am Feuer' },
      { key:'kaffee', label:'Der erste Kaffee beim Abbau' },
    ],
  });
}

function chronik(daten) {
  const jahre = [...daten].sort((a,b) => Number(a.jahr)-Number(b.jahr));
  if (!jahre.length) { $('rueckblick').hidden = true; return; }
  const bilder = $('rueckblick-bilder');
  const titel = $('rueckblick-titel');
  const geist = $('rueckblick-geist');
  const text = $('rueckblick-text');
  for (const jahr of jahre) {
    const b = document.createElement('button');
    b.textContent = jahr.jahr;
    b.onclick = () => {
      for (const knopf of $('jahre').children) knopf.setAttribute('aria-pressed',String(knopf === b));
      bilder.replaceChildren();
      if (Number(jahr.jahr) === RUECKBLICK.jahr && RUECKBLICK.bilder.length) {
        renderRueckblick(titel,geist,text,bilder);
      }
      titel.textContent = jahr.titel;
      geist.textContent = jahr.jahr;
      text.textContent = jahr.text;
    };
    $('jahre').append(b);
  }
  $('jahre').lastElementChild.click();
}

function rundgang() {
  const orte = [
    ['Camp','Die Suite mit Waldblick. Isomatte, Schlafsack und Ohrstöpsel eingepackt?', 'Packliste', '#packliste'],
    ['Bar','Der Kühlanhänger ist der einzige Ort, an dem die Temperatur mit jeder Runde sinkt.', 'Getränkekarte', '#bar'],
    ['Grill','Wer am Grill steht, hat den kürzesten Weg zum Abendessen.', 'Küche unterstützen', '#crew'],
    ['Bühne','Die letzten Meter findest du mit geschlossenen Augen. Einfach dem Bass nach.', 'Wer legt auf?', '#programm'],
  ];
  const weg = document.querySelector('.strecke');
  orte.forEach(([titel,text,link,url],i) => {
    const b = document.createElement('button');
    b.textContent = titel;
    b.onclick = () => {
      for (const knopf of weg.children) knopf.setAttribute('aria-pressed',String(knopf === b));
      weg.style.setProperty('--ort',i);
      const beschreibung = document.createElement('p');
      beschreibung.textContent = text;
      const a = document.createElement('a');
      a.href = url;
      a.className = 'sprung-link';
      a.textContent = link;
      $('station').replaceChildren(beschreibung,a);
    };
    weg.append(b);
  });
  weg.firstElementChild.click();
}

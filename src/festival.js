import { FESTIVAL, RUECKBLICK, UMFRAGEN } from './data.js';
import { anfrage } from './team-api.js';
import { barSetzen, festivalSetzen, inhalt, programmSetzen, zeiten } from './plan.js';
import { renderBar, renderRueckblick } from './sections.js';

const $ = id => document.getElementById(id);
const holen = () => anfrage('/rest/v1/rpc/wb_plan', {}).catch(() => null);

// Langsame Verbindungen dürfen den Einstieg nicht blockieren. Preise separat
// nachziehen, den Rest während einer laufenden Eingabe nur auf Wunsch wechseln.
export async function planLaden() {
  const laufend = holen();
  const plan = await Promise.race([laufend,new Promise(resolve => setTimeout(resolve,1400))]);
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
    if (!neu?.bar) return;
    if (neu.bar.version > barVersion) {
      barVersion = neu.bar.version;
      barSetzen(inhalt(neu,'bar'));
      renderBar($('bar-liste'));
    }
    $('neustand').hidden = !['festival','programm','chronik','dienste'].some(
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
  $('pass-download').onclick = passSpeichern;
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

async function passSpeichern() {
  const b = $('pass-download');
  b.disabled = true;
  try {
    await document.fonts.ready;
    const c = document.createElement('canvas');
    c.width = 1080;
    c.height = 1440;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#031d1b';
    ctx.fillRect(0,0,c.width,c.height);
    const motiv = new Image();
    motiv.src = import.meta.env.BASE_URL + 'stueckle.webp';
    await motiv.decode();
    ctx.drawImage(motiv,0,0,1080,690);
    ctx.drawImage(document.querySelector('#pass img'),95,100,890,213);
    ctx.strokeStyle = ctx.fillStyle = '#ff993e';
    ctx.lineWidth = 6;
    ctx.setLineDash([22,15]);
    ctx.beginPath();
    ctx.moveTo(0,690);
    ctx.lineTo(1080,690);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '104px Anton';
    ctx.fillText($('pass-name').textContent.toUpperCase(),540,880,950);
    ctx.fillStyle = '#fff1d2';
    ctx.font = '600 52px "Familjen Grotesk Variable"';
    ctx.fillText($('pass-wann').textContent,540,1000,940);
    ctx.fillText($('pass-ticket').textContent,540,1080,940);
    ctx.fillStyle = '#ff993e';
    ctx.font = '64px "Caveat Brush"';
    ctx.fillText('Drei Tage. Zwei Nächte. Ein Stückle.',540,1250,970);
    ctx.font = '32px "Martian Mono Variable"';
    ctx.fillText('FRIENDS ONLY  ·  EST. 2021',540,1360,970);
    const link = document.createElement('a');
    link.download = 'WoodBeat-' + FESTIVAL.jahr + '.png';
    link.href = c.toDataURL('image/png');
    link.click();
  } catch {
    b.textContent = 'Noch einmal speichern';
  } finally { b.disabled = false; }
}

import { FESTIVAL } from './data.js';

const $ = id => document.getElementById(id);
const nacht = '#031d1b', orange = '#ff993e', creme = '#fff1d2';
const begrenzt = (aufgabe, ms) => Promise.race([
  aufgabe.catch(() => null), new Promise(resolve => setTimeout(() => resolve(null), ms)),
]);

async function bild(name, wann, art, beitrag) {
  const motiv = new Image();
  motiv.src = import.meta.env.BASE_URL + 'stueckle.webp';
  const logo = $('pass').querySelector('img');
  const [wald, wort] = await Promise.all([
    begrenzt(motiv.decode().then(() => motiv), 3500),
    begrenzt(logo.decode().then(() => logo), 2500),
    begrenzt(document.fonts.ready, 2000),
  ]);

  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 1680;
  const ctx = c.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  function text(wert, x, y, font, farbe = creme, breite = 1040) {
    ctx.fillStyle = farbe;
    ctx.font = font;
    ctx.fillText(wert, x, y, breite);
  }
  function strich(x, y, bis, hoch, farbe, dicke) {
    ctx.beginPath();
    ctx.strokeStyle = farbe;
    ctx.lineWidth = dicke;
    ctx.moveTo(x,y);
    ctx.lineTo(bis,hoch);
    ctx.stroke();
  }
  const mono = '500 29px "Martian Mono Variable",monospace';
  const fett = '600 49px "Familjen Grotesk Variable",sans-serif';
  ctx.fillStyle = nacht;
  ctx.fillRect(0,0,c.width,c.height);
  // Bei abgeschalteten Bildern bleiben alle Ticketangaben lesbar.
  if (wald) {
    ctx.drawImage(wald,0,0,1200,700);
  } else {
    for (let i=0; i<36; i++) {
      const x = i * 36;
      const h = 100 + 180 * Math.abs(Math.sin(i * 3.8));
      ctx.fillStyle = i % 2 ? '#0e3933' : '#345d52';
      ctx.beginPath();
      ctx.moveTo(x-70,700);
      ctx.lineTo(x,700-h);
      ctx.lineTo(x+70,700);
      ctx.fill();
    }
  }
  if (wort) ctx.drawImage(wort,119,108,962,230);
  else text('WOODBEAT',600,230,'210px Anton,sans-serif');
  text('F R I E N D S   O N L Y',600,65,mono);
  ctx.fillStyle = orange;
  ctx.fillRect(0,700,1200,110);
  text(art.toUpperCase(),600,757,'58px Anton,sans-serif',nacht);

  text('DEIN PASS',600,900,mono,orange);
  const gross = name.toLocaleUpperCase('de-DE');
  ctx.font = '148px Anton,sans-serif';
  const size = Math.max(70, Math.min(148,Math.floor(148 * 1050 / ctx.measureText(gross).width)));
  const teile = gross.split(' ');
  if (size === 70 && teile.length > 1) {
    const schnitt = Math.ceil(teile.length / 2);
    text(teile.slice(0,schnitt).join(' '),600,990,'72px Anton,sans-serif');
    text(teile.slice(schnitt).join(' '),600,1078,'72px Anton,sans-serif');
  } else text(gross,600,1032,size + 'px Anton,sans-serif');
  strich(80,1160,1120,1160,'#345d52',3);
  strich(820,1200,820,1315,'#345d52',3);
  text('AUF DEM STÜCKLE',440,1220,mono,orange);
  text(wann,440,1290,fett,creme,685);
  text('BEITRAG',971,1220,mono,orange);
  text(beitrag,971,1290,fett,creme,262);

  ctx.setLineDash([18,16]);
  strich(0,1390,1200,1390,orange,4);
  ctx.setLineDash([]);
  for (const x of [0,1200]) {
    ctx.beginPath();
    ctx.arc(x,1390,31,0,2*Math.PI);
    ctx.fillStyle = orange;
    ctx.fill();
  }
  text('Drei Tage. Zwei Nächte. Ein Stückle.',600,1510,'68px "Caveat Brush",cursive',creme);
  text('WOODBEAT   ·   EST. 2021',600,1610,mono,orange);
  for (let i=0; i<21; i++) {
    const h = (1+Math.sin(i*1.72)*.66) * Math.sin(i*Math.PI/21) * 22;
    for (const start of [80,920]) strich(start+i*10,1610-h,start+i*10,1610+h,orange,4);
  }
  return new Promise((resolve,reject) => c.toBlob(blob => blob ? resolve(blob) : reject(new Error()),'image/png'));
}

export function passbild() {
  const link = $('pass-download');
  const teilen = $('pass-teilen');
  const ansicht = $('pass-ansicht');
  const vorschau = $('pass-vorschau');
  const status = $('bild-status');
  let letzte, url, datei;
  ansicht.onclick = () => vorschau.showModal();
  teilen.onclick = async () => {
    try { await navigator.share({ files:[datei], title:'Mein WoodBeat-Pass' }); }
    catch (e) {
      if (e.name !== 'AbortError') status.textContent = 'Öffne die Bildansicht und halte das Ticket zum Sichern gedrückt.';
    }
  };
  link.onclick = () => {
    status.textContent = 'Kein Download? Öffne die Bildansicht und speichere das Ticket direkt als Bild.';
  };
  function reset() {
    if (vorschau.open) vorschau.close();
    if (url) URL.revokeObjectURL(url);
    link.removeAttribute('href');
    $('pass-bild').removeAttribute('src');
    link.hidden = teilen.hidden = ansicht.hidden = true;
    datei = url = null;
    status.textContent = '';
  }
  return async function zeichne(daten) {
    const id = JSON.stringify(daten);
    if (id === letzte) return;
    letzte = id;
    reset();
    if (!daten) return;
    status.textContent = 'Dein Ticketbild wird vorbereitet …';
    try {
      const blob = await bild(...daten);
      if (id !== letzte) return;
      url = URL.createObjectURL(blob);
      $('pass-bild').src = url;
      link.href = url;
      link.download = 'WoodBeat-' + FESTIVAL.jahr + '.png';
      link.hidden = ansicht.hidden = false;
      status.textContent = '';
      if (typeof File === 'function' && navigator.share && navigator.canShare) {
        datei = new File([blob],link.download,{type:blob.type});
        try { teilen.hidden = !navigator.canShare({files:[datei]}); } catch { teilen.hidden = true; }
      }
    } catch {
      if (id !== letzte) return;
      letzte = null;
      status.textContent = 'Dein Ticketbild konnte nicht erstellt werden. ';
      const erneut = document.createElement('button');
      erneut.type = 'button';
      erneut.textContent = 'Erneut versuchen';
      erneut.onclick = () => zeichne(daten);
      status.append(erneut);
    }
  };
}

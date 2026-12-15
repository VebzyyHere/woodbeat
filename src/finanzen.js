import { cent, euro } from './plan.js';
import { bestand, deckung, exportText, kalkulation, poolAdresse, szenario } from './budget.js';
import './finanzen.css';

const $ = id => document.getElementById(id);
const betrag = zahl => (zahl/100).toFixed(2).replace('.',',');
const geldText = (z,zahl) => {
  z.textContent = euro(zahl || 0);
  z.classList.toggle('fehlbetrag',zahl < 0);
};

function formStart(liste,seite,stand,lade) {
  const dokument = stand.finanzen[seite];
  const budget = seite === 'budget';
  const form = document.createElement('form');
  form.method = 'post';
  form.className = 'finanzen editor';
  form.id = seite;
  liste.append(form);
  const rand = document.createElement('div');
  rand.className = 'editor__rand';
  rand.innerHTML = '<p></p><p role="status"></p><button disabled type="submit"></button>';
  const speichern = rand.querySelector('button');
  const status = rand.querySelector('[role=status]');
  rand.firstChild.textContent = budget ? 'Nur für die Orga' : 'Ticketpreise sind öffentlich';
  speichern.textContent = budget ? 'Budget speichern' : 'Preise & Pool speichern';
  function geaendert() {
    form.dataset.offen = 'ja';
    speichern.disabled = false;
    status.textContent = 'Noch nicht gespeichert';
  }
  form.addEventListener('input', e => {
    e.target.setCustomValidity('');
    geaendert();
  });
  async function senden(aktion,daten) {
    const ok = await lade(aktion,null,JSON.stringify(daten),String(dokument.version));
    if (!ok) status.textContent = $('meldung').textContent;
  }
  return { form, daten:dokument.daten, rand, geaendert, senden, status };
}

export function poolEditor(liste,stand,lade) {
  const { form,daten,rand,senden } = formStart(liste,'tickets',stand,lade);
  form.innerHTML = `
    <h2 class="disp">Tickets & Pool</h2>
    <p>Die neuen Preise gelten ab der nächsten Zusage und beim Wechsel der Ticketart. Wer schon zugesagt hat, behält den bisherigen Preis.</p>
    <div class="preise">
      <label>Wochenende in €<input name="weekend" inputmode="decimal" required></label>
      <label>Tagesticket in €<input name="day" inputmode="decimal" required></label>
    </div>
    <h3>PayPal-Pool</h3>
    <p>Kopiere den Freigabelink aus PayPal hierher. Lass das Feld leer, solange es keinen Pool gibt. Löschen und Speichern schaltet den Link wieder ab.</p>
    <label>Pool-Link<input name="pool" type="url" autocomplete="off" maxlength="600" placeholder="https://www.paypal.com/pool/…"></label>
    <div class="pool-pruefen"><a id="pool-test" target="_blank" rel="noopener noreferrer" hidden>Link bei PayPal prüfen</a><p id="pool-hinweis" role="status"></p></div>
    <label>Wer sieht den Link auf seinem Pass?
      <select name="sicht"><option value="einladung">Nur Zusagen mit persönlicher Einladung</option>
      <option value="zusage">Alle mit Zusage</option></select>
    </label>
    <p id="sicht-info"></p>
    <p class="klein">Nach Bestätigung des Beitrags verschwindet der Link. Den Zahlungseingang gleicht ihr weiterhin bei PayPal ab und bestätigt ihn unter Gäste.</p>`;
  form.append(rand);
  const f = form.elements;
  for (const key of ['day','weekend']) f[key].value = betrag(daten[key]);
  f.pool.value = daten.pool;
  f.sicht.value = daten.sicht;
  function check() {
    const link = poolAdresse(f.pool.value);
    const test = $('pool-test');
    test.hidden = !link;
    test.removeAttribute('href');
    if (link) test.href = link;
    const fehler = 'Bitte einen direkten HTTPS-Pool-Link von PayPal einsetzen.';
    f.pool.setCustomValidity(link === null ? fehler : '');
    $('pool-hinweis').textContent = link === null ? fehler : link ? 'Zusätzliche URL-Parameter werden entfernt.' : 'Kein Pool verlinkt.';
    $('sicht-info').textContent = f.sicht.value === 'zusage'
      ? 'Die Website ist offen. Jede Person, die eine Zusage anlegt, kann den Link sehen.'
      : 'Gäste müssen die Einladung mit ihrer Zusage verknüpfen. Der Pool-Link selbst kann weitergegeben werden.';
    for (const key of ['weekend','day']) {
      const preis = cent(f[key].value);
      f[key].setCustomValidity(preis == null || preis>99999 ? 'Bitte 0 bis 999,99 € eintragen.' : '');
    }
  }
  form.addEventListener('input',check);
  check();
  form.onsubmit = e => {
    e.preventDefault();
    check();
    if (!form.reportValidity()) return;
    const neu = { weekend:cent(f.weekend.value),day:cent(f.day.value),pool:poolAdresse(f.pool.value),sicht:f.sicht.value };
    if (confirm('Ticketpreise und PayPal-Einstellung für WoodBeat speichern?')) senden('tickets',neu);
  };
}

export function budgetEditor(liste,stand,lade) {
  const { form,daten,rand,geaendert,senden,status } = formStart(liste,'budget',stand,lade);
  const basis = bestand(stand);
  const preise = stand.finanzen.tickets.daten;
  form.innerHTML = `
    <div class="budgetkopf">
      <h2 class="disp">Budgetplan</h2>
      <button id="export" type="button">CSV herunterladen</button>
    </div>
    <div class="budget-raster">
      <div class="budget-plan">
        <h3>Wie viele kommen?</h3>
        <p id="sicher"></p>
        <div class="mengen">
          <label>Wochenende<input type="number" min="0" max="10000" name="weekend" inputmode="numeric" required></label>
          <label>Tagesgäste<input type="number" min="0" max="10000" name="day" inputmode="numeric" required></label>
          <label>Puffer in %<input type="number" min="0" max="100" name="reserve" inputmode="numeric" required></label>
        </div>
        <div class="vorschaumix"><button type="button" id="zusagen">Nur Zusagen</button><button type="button" id="beispiel">Beispiel mit 70 Gästen</button></div>
        <button id="zum-saldo" type="button"></button>
        <h3>Noch geplante Ausgaben</h3>
        <p>Trage nur ausstehende Kosten ein. Bereits gebuchte Ausgaben übernimmt der Plan aus der Kasse. Den Puffer rechnen wir auf die offenen Kosten.</p>
        <div id="posten"></div>
        <button id="mehr" type="button">+ Ausgabe planen</button>
        <p class="klein" id="termin"></p>
      </div>
      <aside class="rechnung" aria-label="Budgetvorschau">
        <h3 id="titel-plan"></h3>
        <output id="saldo" class="disp" aria-live="polite"></output>
        <p id="deckung"></p>
        <dl id="zahlen"></dl>
        <p id="vorstrecken"></p>
        <h3>Was wäre, wenn …</h3>
        <p class="klein">Gleicher Ticketmix, andere Gästezahl. Alle Beträge enthalten den Puffer.</p>
        <div id="vergleich"></div>
      </aside>
    </div>`;
  form.append(rand);
  $('zum-saldo').onclick = () => $('titel-plan').scrollIntoView({block:'start'});
  const zeilen = $('posten');
  const f = form.elements;
  $('sicher').textContent = basis.weekend + ' fürs Wochenende und ' + basis.day + ' für einen Tag sind schon dabei. Plane die Gesamtzahl inklusive dieser Zusagen.';
  for (const typ of ['weekend','day']) {
    f[typ].min = basis[typ];
    f[typ].value = Math.max(basis[typ],daten[typ]);
  }
  f.reserve.value = daten.reserve;
  $('zusagen').onclick = () => {
    f.weekend.value = basis.weekend;
    f.day.value = basis.day;
    geaendert();
    aktualisieren();
  };
  $('beispiel').onclick = () => {
    f.weekend.value = Math.min(70-basis.day,Math.max(basis.weekend,50));
    f.day.value = 70-Number(f.weekend.value);
    f.reserve.value = 10;
    geaendert();
    aktualisieren();
  };
  $('beispiel').disabled = basis.weekend + basis.day>70;

  function hinzufuegen(z,nr) {
    const block = document.createElement('div');
    block.className = 'budget-posten';
    block.innerHTML = `
      <label>Wofür?<input name="zweck" maxlength="70" required placeholder="z. B. Technik"></label>
      <label>Betrag in €<input name="cent" inputmode="decimal" required placeholder="0,00"></label>
      <label>Berechnung<select name="basis">
        <option value="fix">Einmalig</option><option value="kopf">Pro Gast</option>
        <option value="weekend">Pro Wochenende-Ticket</option><option value="day">Pro Tagesticket</option>
      </select></label>
      <label>Fällig am<input type="date" name="datum"></label>
      <div class="posten-aktionen"><strong></strong><button type="button" class="buchen">In Kasse buchen</button>
      <button type="button" class="entfernen">Entfernen</button></div>`;
    const q = key => block.querySelector('[name="'+key+'"]');
    q('zweck').value = z.name;
    q('cent').value = z.cent == null ? '' : betrag(z.cent);
    q('basis').value = z.basis;
    q('datum').value = z.datum;
    block.querySelector('.entfernen').onclick = () => {
      if (q('zweck').value && !confirm('Diese geplante Ausgabe entfernen?')) return;
      block.remove();
      geaendert();
      aktualisieren();
    };
    block.querySelector('.buchen').onclick = () => {
      if (form.dataset.offen) { status.textContent = 'Bitte speichere zuerst deinen Plan.'; return; }
      const vorschlag = kalkulation(basis,lesen(),preise).posten[nr];
      const input = prompt('Welchen Gesamtbetrag habt ihr für „'+z.name+'“ bezahlt? Der Posten wechselt aus dem Plan in die Kasse.',betrag(vorschlag));
      if (input === null) return;
      const wert = cent(input);
      if (wert === null) { status.textContent = 'Betrag prüfen. Maximal 999.999,99 €.'; return; }
      senden('verbuchen',{ nr, cent:wert, kasse:stand.redaktion.kasse.version });
    };
    zeilen.append(block);
    return block;
  }
  daten.kosten.forEach(hinzufuegen);
  $('mehr').onclick = () => {
    const block = hinzufuegen({name:'',basis:'fix',datum:''});
    geaendert();
    aktualisieren();
    block.querySelector('input').focus();
  };
  function lesen() {
    const kosten = [...zeilen.children].map(block => {
      const wert = key => block.querySelector('[name="'+key+'"]').value.trim();
      return { name:wert('zweck'),cent:cent(wert('cent')),basis:wert('basis'),datum:wert('datum') };
    });
    return { weekend:Number(f.weekend.value),day:Number(f.day.value),reserve:Number(f.reserve.value),kosten };
  }

  function aktualisieren() {
    const plan = lesen();
    const k = kalkulation(basis,plan,preise);
    f.day.setCustomValidity(plan.weekend+plan.day>10000 ? 'Höchstens 10.000 Tickets zusammen.' : '');
    const zeilenListe = [...zeilen.children];
    for (const [i,z] of zeilenListe.entries()) {
      z.querySelector('[name=cent]').setCustomValidity(plan.kosten[i].cent===null ? 'Bitte einen positiven Betrag oder 0 eintragen.' : '');
      z.querySelector('[name=zweck]').setCustomValidity(plan.kosten[i].name ? '' : 'Bitte benennen.');
      z.querySelector('strong').textContent = euro(k.posten[i]);
      z.querySelector('.buchen').disabled = !!form.dataset.offen;
    }
    const termine = plan.kosten.map((z,i) => ({...z,total:k.posten[i]})).filter(z=>z.datum).sort((a,b)=>a.datum.localeCompare(b.datum));
    $('termin').textContent = termine.length ? 'Zuerst fällig am ' + termine[0].datum.split('-').reverse().join('.') +
      ' · ' + termine[0].name + ' · ' + euro(termine[0].total) : '';
    const ok = form.checkValidity();
    $('export').disabled = !ok;
    $('zum-saldo').textContent = ok ? 'Zum Saldo · ' + euro(k.saldo) + ' ↓' : 'Zur Vorschau ↓';
    $('titel-plan').textContent = 'Plan für ' + k.anzahl.kopf + (k.anzahl.kopf === 1 ? ' Gast' : ' Gäste');
    $('vorstrecken').textContent = '';
    $('zahlen').replaceChildren();
    $('vergleich').replaceChildren();
    if (!ok) {
      $('saldo').textContent = '–';
      $('deckung').textContent = 'Bitte fülle die markierten oder offenen Felder im Plan aus.';
      return;
    }
    geldText($('saldo'),k.saldo);
    $('vorstrecken').textContent = k.vorstrecken
      ? 'Wären alle geplanten Ausgaben heute fällig, müsstet ihr ' + euro(k.vorstrecken) + ' vorstrecken. Der Puffer ist dabei noch nicht eingerechnet.'
      : k.kosten ? 'Die Kasse deckt heute schon alle geplanten Ausgaben ohne Puffer.' : '';
    const deck = deckung(basis,plan,preise,'weekend');
    $('deckung').textContent = k.saldo >= 0 ? (plan.kosten.length ? 'Übrig nach allen Kosten und Puffer.' : 'Noch keine weiteren Ausgaben eingeplant.')
      : deck === null ? 'Ein weiteres Wochenendticket deckt seine Mehrkosten nicht.' :
      'Zur Kostendeckung ' + (deck === 1 ? 'fehlt ein weiteres Wochenendticket.' : 'fehlen ' + deck + ' weitere Wochenendtickets.');
    for (const [label,wert] of [
      ['Bestätigte Beiträge',basis.bezahlt],['Weitere Einnahmen',basis.plus],['Gebuchte Ausgaben',-basis.minus],
      ['Kassenstand heute',basis.kasse],['Offene Beiträge',basis.offen],['Zusätzliche Tickets',k.weitere],
      ['Geplante Ausgaben',-k.kosten],['Puffer',-k.reserve],['Geplanter Saldo',k.saldo],
    ]) {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = label;
      geldText(dd,wert);
      $('zahlen').append(dt,dd);
    }
    const szenarien = [60,70,80].map(n => szenario(basis,plan,preise,n)).filter(Boolean);
    const max = Math.max(1,...szenarien.map(s => Math.abs(s.saldo)));
    for (const s of szenarien) {
      const row = document.createElement('div');
      row.innerHTML = '<span></span><i aria-hidden="true"></i><strong></strong>';
      row.firstChild.textContent = s.anzahl.kopf + ' Gäste';
      row.title = s.anzahl.weekend + ' Wochenende · ' + s.anzahl.day + ' Tag';
      row.querySelector('i').style.setProperty('--breite',Math.abs(s.saldo)*50/max + '%');
      row.classList.toggle('minus',s.saldo<0);
      geldText(row.lastChild,s.saldo);
      $('vergleich').append(row);
    }
    if (!szenarien.length) $('vergleich').textContent = k.anzahl.kopf ? 'Mehr als 80 Zusagen. Nutze die Eingabefelder für deinen Vergleich.' : 'Für den Vergleich zuerst Gästezahlen eintragen.';
  }
  form.addEventListener('input',aktualisieren);
  form.onsubmit = e => { e.preventDefault(); senden('budget',lesen()); };
  $('export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportText(basis,lesen(),preise)],{type:'text/csv;charset=utf-8'}));
    a.download = 'WoodBeat-Budget.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),60000);
  };
  aktualisieren();
}

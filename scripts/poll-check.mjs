// Nach npm run build. Chrome und Playwright, ausschließlich lokale Testdaten.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { preview } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
mkdirSync('node_modules/woodbeat-check', { recursive:true });
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const server = await preview({ preview: { host: '127.0.0.1', port: 4193, strictPort: true } });
const base = server.resolvedUrls.local[0];
const fehler = [];
try {
  for (const width of [375, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 } });
    const motto = { key: crypto.randomUUID(), label: 'Wald und Bass' };
    const votes = new Map();
    const voter = new Set();
    let offline = false, vorschlaege = 0, warten;
    ctx.on('page', p => {
      p.on('pageerror', e => fehler.push(e.message));
      p.on('console', m => {
        if (m.type() === 'error' && !/503|409/.test(m.text())) fehler.push(m.text());
      });
      p.setDefaultTimeout(5000);
    });
    await ctx.addInitScript(() => { navigator.share = data => { window.geteilt = data; }; });
    await ctx.route('**/*', async r => {
      const url = new URL(r.request().url());
      if (url.origin === new URL(base).origin) return r.continue();
      const fn = url.pathname.split('/').pop();
      const daten = r.request().postDataJSON();
      const json = x => r.fulfill({ json: x });
      if (fn === 'wb_plan') return json({ preise: { weekend: 2500, day: 1000 }, bar: { version: 0 } });
      if (fn === 'wb_gast') return json({ teams: {}, wunsch: {} });
      if (fn === 'rsvp_count') return json([]);
      if (fn === 'wb_mottos') return json([motto]);
      if (fn === 'wb_vorschlag') {
        vorschlaege++;
        return r.fulfill({ status: 409 });
      }
      if (fn === 'wb_vote') {
        if (offline) return r.fulfill({ status: 503 });
        voter.add(daten.p_voter);
        const alt = votes.get(daten.p_poll);
        if (!alt || alt.p_revision < daten.p_revision) votes.set(daten.p_poll, daten);
        return r.fulfill({ status: 204 });
      }
      if (fn === 'poll_results' && warten) await warten;
      if (fn === 'poll_results') return json([...votes.values()].flatMap(v =>
        v.p_options.map(option_key => ({ poll_id: v.p_poll, option_key, anzahl: 1, waehler: 1 }))));
      fehler.push('Unerwarteter Aufruf: ' + fn);
      return r.abort();
    });
    const a = await ctx.newPage(), b = await ctx.newPage();
    await Promise.all([a.goto(base + '?privat=geheim#abstimmen'), b.goto(base + 'abstimmen/')]);
    const opt = key => '[data-key="' + key + '"]';
    const zentriere = locator => locator.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
    for (const p of [a,b]) {
      await p.waitForSelector(opt(motto.key));
      await p.evaluate(() => document.fonts.ready);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(new URL(p.url()).hash, '#abstimmen');
    }
    await a.locator('#umfrage-teilen').click();
    const share = await a.evaluate(() => window.geteilt);
    assert.equal(share.url, base + '#abstimmen');
    assert.doesNotMatch(share.text, /%|geheim/);
    await Promise.all([zentriere(a.locator(opt('goa'))), zentriere(b.locator(opt('dnb')))]);
    await Promise.all([a.locator(opt('goa')).click(), b.locator(opt('dnb')).click()]);
    for (const p of [a,b]) await p.waitForFunction(() =>
      document.querySelectorAll('[data-poll="sound"] input:checked').length === 2);
    await a.waitForFunction(() => document.querySelector('[data-key="goa"] .opt__zahl').textContent === '100 %');
    assert.deepEqual([...votes.get('sound').p_options].sort(), ['dnb','goa']);
    assert.equal(voter.size,1);
    await b.close();
    await a.evaluate(() => document.getElementById('abstimmen').scrollIntoView({behavior:'instant'}));
    await a.screenshot({path: 'node_modules/woodbeat-check/poll-' + width + '.png'});
    await zentriere(a.locator(opt('goa')));
    await a.locator(opt('goa')).dblclick();
    await a.waitForFunction(() => document.querySelector('[data-key="goa"] .opt__mein').textContent === 'Gespeichert');
    assert.equal(votes.get('sound').p_options.length,2);
    let weiter;
    warten = new Promise(resolve => weiter = resolve);
    await zentriere(a.locator(opt('hardcore')));
    await a.locator(opt('hardcore')).click();
    await a.waitForFunction(() => document.querySelector('[data-key="hardcore"] .opt__mein').textContent === 'Gespeichert');
    assert.ok(await a.locator('#abstimmen-teilen').isDisabled());
    assert.equal(await a.locator(opt('hardcore')+' .opt__zahl').textContent(),'');
    weiter();
    await a.waitForFunction(() => document.querySelector('[data-key="hardcore"] .opt__zahl').textContent === '100 %');
    await zentriere(a.locator('.motto-form'));
    await a.locator('.motto-form input').fill(motto.label);
    await a.locator('.motto-form button').click();
    await a.getByText('Dieses Motto steht schon zur Wahl.').waitFor();
    assert.equal(vorschlaege,1);
    offline = true;
    await zentriere(a.locator(opt('2027-06-04')));
    await a.locator(opt('2027-06-04')).click();
    await a.locator('[data-poll="termin"] .umfrage__nochmal').waitFor();
    assert.equal(await a.locator('#abstimmen-teilen').isDisabled(),true);
    assert.equal(await a.locator(opt('2027-06-04') + ' .opt__mein').innerText().then(s=>s.toLowerCase()),'noch nicht bestätigt');
    await a.reload();
    await a.locator('[data-poll="termin"] .umfrage__nochmal').waitFor();
    assert.equal(await a.locator(opt('2027-06-04')+' input').isChecked(), true);
    await zentriere(a.locator('[data-poll="termin"] .umfrage__nochmal'));
    // Beim Einblenden versucht die Seite das Nachsenden selbst. Diesen
    // Versuch ebenfalls offline abschließen, bevor wir manuell speichern.
    await a.waitForLoadState('networkidle');
    offline = false;
    await a.locator('[data-poll="termin"] .umfrage__nochmal').click();
    await a.waitForFunction(() => document.querySelector('[data-key="2027-06-04"] .opt__zahl').textContent === '100 %');
    await zentriere(a.locator(opt('2027-06-04')));
    await a.locator(opt('2027-06-04')).click();
    await a.waitForFunction(() => document.querySelector('[data-key="2027-06-04"] .opt__mein').textContent === 'Abwahl gespeichert');
    assert.deepEqual(votes.get('termin').p_options,[]);
    const z = await ctx.newPage();
    await z.addInitScript(() => Object.defineProperty(window,'localStorage',{get(){throw Error('gesperrt');}}));
    await z.goto(base + '#abstimmen');
    await z.locator('#wahl-hinweis').waitFor();
    assert.ok(await z.locator('.opt input').first().isDisabled());
    await a.evaluate(() => {
      Storage.prototype.setItem = () => { throw new Error('Speicher voll'); };
    });
    await zentriere(a.locator(opt('hardstyle')));
    await a.locator(opt('hardstyle')).click();
    await a.locator('#wahl-hinweis').waitFor();
    assert.ok(!votes.get('sound').p_options.includes('hardstyle'));
    await ctx.close();
    console.log(width, 'px: Link, Teilen, zwei Tabs, Doppelklick, Duplikat, Offline, Neustart, Abwahl, Speicher geprüft');
  }
  assert.deepEqual(fehler,[]);
} finally {
  await browser.close();
  await server.close();
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestand, deckung, exportText, kalkulation, poolAdresse, szenario } from '../src/budget.js';

const preise = { weekend:2500,day:1000 };
const basis = bestand({
  gaeste:[{id:'a',ticket:'weekend',bezahlt:true},{id:'b',ticket:'day',bezahlt:false}],
  betraege:{a:2000,b:800},
  redaktion:{kasse:{daten:[{art:'Ausgabe',cent:6000},{art:'Einnahme',cent:5300}]}},
});
const plan = { weekend:50, day:20, reserve:10, kosten:[
  { basis:'fix', cent:30000, name:'Technik' }, { basis:'kopf',cent:500,name:'Snacks' },
  { basis:'weekend',cent:300,name:'Frühstück' }, { basis:'day',cent:100,name:'Becher' },
]};
test('Bezahlte, offene und geplante Beiträge ohne Doppelzählung', () => {
  const k = kalkulation(basis,plan,preise);
  assert.equal(basis.kasse,1300);
  assert.equal(k.weitere,49*2500 + 19*1000);
  assert.equal(k.einnahmen,149600);
  assert.equal(k.kosten,82000);
  assert.equal(k.reserve,8200);
  assert.equal(k.saldo,53400);
  assert.equal(k.vorstrecken,80700);
  assert.equal(kalkulation(basis,{...plan,kosten:[]},preise).vorstrecken,0);
  assert.equal(szenario(basis,plan,preise,70).saldo,k.saldo);
  assert.equal(szenario(basis,plan,preise,1),null);
  assert.equal(kalkulation(basis,{...plan,day:0,weekend:0},preise).weitere,0);
});
test('Deckung kalkuliert Mehrkosten und die aufgerundete Reserve mit', () => {
  const p = {...plan,weekend:2,day:1};
  const n = deckung(basis,p,preise,'weekend');
  assert.ok(kalkulation(basis,{...p,weekend:2+n},preise).saldo>=0);
  assert.ok(kalkulation(basis,{...p,weekend:1+n},preise).saldo<0);
  assert.equal(deckung(basis,p,{day:10,weekend:0},'day'),null);
});
test('Nur Pool-Links und keine Fremd-Domains, CSV maskiert Formeln', () => {
  assert.equal(poolAdresse('https://www.paypal.com/pool/Abcd?sr=wccr'),'https://www.paypal.com/pool/Abcd');
  assert.equal(poolAdresse('https://paypal.me/pools/c/abc'),'https://paypal.me/pools/c/abc');
  for(const url of ['https://paypal.com.example.org/pool/abc','http://paypal.com/pool/t','https://paypal.com/other','https://paypal.com@other.org/pool/x','javascript:test']) assert.equal(poolAdresse(url),null);
  assert.equal(poolAdresse(''), '');
  assert.match(exportText(basis,{...plan,kosten:[{basis:'fix',cent:3,name:'=1+1'}]},preise),/"'=1\+1"/);
});

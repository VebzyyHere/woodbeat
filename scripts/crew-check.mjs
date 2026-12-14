// Isolierter PostgreSQL-Test. Aufruf siehe ORGA.md. Keine Verbindung zu Supabase.
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite()
const user=crypto.randomUUID(),session=crypto.randomUUID(),voter=crypto.randomUUID()
await db.exec(`create role anon;
create role authenticated;
create schema auth;
create table auth.sessions(id uuid, user_id uuid, not_after timestamptz);
create table auth.users(id uuid, email text, email_confirmed_at timestamptz, deleted_at timestamptz, banned_until timestamptz);
create function auth.uid() returns uuid language sql as $$ select '${user}'::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('session_id','${session}') $$;
insert into auth.users values ('${user}','test@example.invalid',now());
insert into auth.sessions values ('${session}','${user}');`)
for(const f of ['setup','crew','planung']) await db.exec(readFileSync('supabase/'+f+'.sql','utf-8'))
async function rpc(name,body={}){
 const keys=Object.keys(body)
 assert.match(name,/^[a-z_]+$/)
 keys.forEach(k=>assert.match(k,/^[a-z_]+$/))
 const fn='public.'+name+'('+keys.map((k,i)=>k+'=> $'+(i+1)).join(',')+')'
 const list = ['poll_results','rsvp_count'].includes(name)
 const {rows}=await db.query(list?'select * from '+fn:'select '+fn+' as result',Object.values(body))
 return list?rows:rows[0].result
}
const orga=(aktion,ziel,wert,vorher)=>rpc('wb_orga',{aktion,ziel,wert,vorher})
const gast=(aktion,bereich,code)=>rpc('wb_gast',{geraet:voter,aktion,bereich,code})
await db.exec("reset role; update wb_team.orga set verwaltung=true; set role anon")
await assert.rejects(rpc('wb_orga'),/permission denied/)
await assert.rejects(db.query('select * from wb_team.paesse'),/permission denied/)
await assert.rejects(gast('helfen','bar'),/Zusage fehlt/)
await rpc('upsert_rsvp',{p_voter:voter,p_name:'Test',p_ticket:'day',p_note:null})
assert.equal((await gast('helfen','bar')).wunsch.bar,'offen')
await db.exec('set role authenticated')
await assert.rejects(orga('stand'),/Keine Orga/)
await db.exec("reset role; insert into wb_team.orga values ('test@example.invalid');set role authenticated")
let {gaeste:[g],code}=await orga('einladen',null,'Test')
assert.ok(code)
assert.ok(!JSON.stringify(g).includes(voter))
assert.equal((await orga('entscheiden',g.wuensche[0].id,'ja','offen')).gaeste[0].wuensche[0].status,'ja')
await assert.rejects(orga('entscheiden',g.wuensche[0].id,'nein','offen'),/geändert/)
await orga('beitrag',g.id,'ja',g.stand)
await orga('team',null,'essen','true')
await db.exec('set role anon')
await assert.rejects(gast('helfen','essen'),/Team voll/)
const status=await gast('einloesen',null,code)
assert.equal((await rpc('wb_plan')).kasse, undefined)
await db.exec('set role authenticated')
const save=(bereich,daten,v='0')=>orga('speichern',null,JSON.stringify({bereich,daten}),v)
const getraenk={name:'Limo',kategorie:'Softdrinks',cent:250}
await save('bar',[getraenk])
await assert.rejects(save('bar',[getraenk]),/Stand geändert/)
await assert.rejects(save('bar',[{...getraenk,cent:-1}],'1'),/Betrag/)
await assert.rejects(save('bar',[{...getraenk,privat:true}],'1'),/Felder/)
await save('kasse',[{name:'Licht',art:'Ausgabe',cent:4500}])
await save('festival',[{datum:'2027-07-30',motto:'Am Waldrand',info:''}])
await assert.rejects(save('festival',[{datum:'2027-07-31'}],'1'),/Freitag/)
assert.equal((await rpc('wb_plan')).bar.daten[0].cent,250)
assert.equal((await rpc('wb_plan')).kasse,undefined)
await assert.rejects(orga('zugang',null,'other@example.invalid'),/insufficient|permission|privilege/)
await db.exec('reset role; update wb_team.orga set verwaltung=true;set role authenticated')
assert.equal((await orga('zugang',null,'other@example.invalid')).zugang.length,2)
assert.equal((await orga('sperren',null,'other@example.invalid')).zugang.length,1)
const anderes=await orga('einladen',null,'Absage')
await db.exec('set role anon')
assert.equal((await gast('absagen',null,anderes.code)).abgesagt,true)
await assert.rejects(gast('einloesen',null,anderes.code),/abgelaufen/)
await rpc('upsert_rsvp',{p_voter:voter,p_name:'Test',p_ticket:'day',p_note:null,p_plan:{anreise:'Freitag',essen:'Vegan',zelt:'Nein'}})
await db.exec('set role authenticated')
assert.equal((await orga('stand')).planung[g.id].essen,'Vegan')
await db.exec('set role anon')
assert.equal(status.bezahlt,true)
assert.equal(status.wunsch.bar,'ja')
assert.equal(status.verbunden,true)
await assert.rejects(gast('einloesen',null,code),/abgelaufen/)
await rpc('upsert_rsvp',{p_voter:voter,p_name:'Test',p_ticket:'weekend',p_note:null})
assert.equal((await gast('stand')).bezahlt,false)
await rpc('delete_rsvp',{p_voter:voter})
await db.exec('set role authenticated')
assert.equal((await orga('stand')).gaeste.length,0)
await db.exec("reset role; delete from auth.sessions;set role authenticated")
await assert.rejects(orga('stand'),/Keine Orga/)
console.log('Guest, role and session isolation, invite, requests, closing, payment, changes and withdrawal passed')
await db.close();

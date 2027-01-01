import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createUsage, type AnalyticsEvent} from '../lib/analytics.ts';
test('la télémétrie distingue lancement, rendu prêt et mouvement réel',()=>{
 let t=0; const events:AnalyticsEvent[]=[];const u=createUsage({mode:'walk',quality:'auto',device:'keyboard'},e=>events.push(e),()=>t);
 u.input();assert.equal(events.length,1);u.ready();u.input();t=10000;u.flush();u.visibility(false);t=60000;u.flush();u.visibility(true);u.input();t=70000;u.close();assert.deepEqual(events.map(x=>x.event),['launch','ready','played','active_seconds','active_seconds']);assert.deepEqual(events.filter(x=>x.event==='active_seconds').map(x=>x.seconds),[10,10]);for(const e of events)assert.ok(Object.keys(e).every(k=>['event','mode','quality','device','seconds','error'].includes(k)));
});
test('aucun temps avant action ou après 30 s sans activité',()=>{
 let t=0;const ev:AnalyticsEvent[]=[];const u=createUsage({mode:'benskin',quality:'auto',device:'touch'},x=>ev.push(x),()=>t);u.ready();t=100000;u.flush();u.input();t=200000;u.flush();u.error('load');u.input();t=220000;u.close();assert.deepEqual(ev.filter(x=>x.event==='active_seconds').map(x=>x.seconds),[30]);assert.equal(ev.filter(x=>x.event==='played').length,1);assert.equal(ev.filter(x=>x.event==='error').length,1);
});

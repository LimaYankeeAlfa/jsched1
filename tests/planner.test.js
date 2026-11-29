import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { schema, statements, alarmPlan } from '../model.js';

function fixture() {
  return {events:[{id:'m',title:'Web Lab',type:'Class',section:'2A',date:'2030-02-04',start:'09:00',end:'10:00',room:'204',notes:'Debug worksheet',photo:'lessons/example.webp'}],
    tasks:[{id:'t',title:'Print handouts',due:'2030-02-04',event:'m',done:false}],
    closures:{},library:[],alerts:true};
}
test('SQLite preserves separate meeting, lesson and task records and rolls back invalid links',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON;'+schema);
  function write(s) {
    db.exec('BEGIN');
    try { for(const q of statements(s)) db.prepare(q.statement).run(...q.values); db.exec('COMMIT'); }
    catch(e) { db.exec('ROLLBACK');throw e; }
  }
  const s=fixture();write(s);
  assert.equal(db.prepare('SELECT photo FROM lessons WHERE meeting=?').get('m').photo,'lessons/example.webp');
  s.tasks[0].event='missing';assert.throws(()=>write(s));
  assert.equal(db.prepare('SELECT event FROM tasks').get().event,'m');
  s.tasks[0].event='';s.closures[s.events[0].date]={kind:'Forced',reason:'Storm'};write(s);
  assert.equal(db.prepare('SELECT event FROM tasks').get().event,null);
  assert.equal(db.prepare('SELECT kind FROM closures').get().kind,'Forced');db.close();
});
test('Manila alarms update after closure, restoration, rescheduling and task completion',()=>{
  const s=fixture(),now=Date.parse('2030-01-01T00:00Z');
  assert.equal(alarmPlan(s,now)[0].at,Date.parse('2030-02-04T00:50Z'));
  s.closures['2030-02-04']={kind:'Unforced',reason:'Leave'};
  assert.equal(alarmPlan(s,now).length,0);
  delete s.closures['2030-02-04'];s.events[0].start='11:00';s.tasks[0].done=true;
  assert.deepEqual(alarmPlan(s,now).map(x=>x.at),[Date.parse('2030-02-04T02:50Z')]);
  s.alerts=false;assert.equal(alarmPlan(s,now).length,0);
});

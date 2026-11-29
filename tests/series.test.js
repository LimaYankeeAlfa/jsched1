import test from 'node:test';
import assert from 'node:assert/strict';
import {semesterDates,planEdit,members} from '../series.js';
import {statements,alarmPlan,schema} from '../model.js';
import {DatabaseSync} from 'node:sqlite';
const item={title:'Programming',type:'Class',room:'Lab',date:'2026-11-30',start:'09:00',end:'10:00'};
const dates=semesterDates(item.date,'2026-12-09',[1,3]);
test('Semester bounds, exceptions, preview scope, conflicts and reflections',()=>{
 assert.deepEqual(dates,['2026-11-30','2026-12-02','2026-12-07','2026-12-09']);
 const rows=planEdit([],{},null,'one',item,dates);
 rows[0].afterNote='Lab completed';rows[0].afterPhotos=['image'];
 const moved=planEdit(rows,{},rows[1],'one',{...rows[1],date:'2026-12-03'},[]);
 assert.equal(moved[0].id,rows[1].id);assert.equal(moved[0].anchor,dates[1]);
 assert.equal(members(rows,rows[1],'future').length,3);
 assert.equal(planEdit(rows,{},rows[1],'all',{...rows[1],room:'201'},[])[0].afterNote,'Lab completed');
 assert.throws(()=>planEdit(rows,{},rows[1],'all',{...rows[1],date:'2026-12-03'},[]),/after-class record/);
 assert.throws(()=>planEdit(rows,{},null,'one',item,[dates[0]]),/Overlaps/);
});
test('Holiday exceptions persist in SQLite and only cancel the selected reminder',()=>{
 const rows=planEdit([],{},null,'one',item,dates);rows[0].cancelled=true;
 const s={events:rows,closures:{},library:[],tasks:[],alerts:true};
 const db=new DatabaseSync(':memory:');db.exec(schema);
 for(const q of statements(s))db.prepare(q.statement).run(...q.values);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM occurrence WHERE cancelled=1').get().n,1);
 assert.equal(alarmPlan(s,0).length,3);db.close();
});

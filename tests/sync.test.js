import test from 'node:test';
import assert from 'node:assert/strict';
import {merge,snapshot,applyRecords} from '../sync-model.js';
import {alarmPlan} from '../model.js';
const state={events:[{id:'lab',title:'Lab',date:'2030-01-01',room:'101',start:'09:00',end:'10:00',type:'Class',afterPhotos:[]}],library:[],tasks:[],closures:{},alerts:true};
test('Merge offline edits, preserve device preferences, keep deletion and resolve conflicts',()=>{
 const base=snapshot(state),left=structuredClone(base),right=structuredClone(base),id='events/lab';
 left[id].room='201';right[id].afterNote='Complete';
 const noConflict=()=>assert.fail();
 const rows=merge(base,left,right,noConflict),updated=applyRecords(state,rows,false);
 assert.equal(updated.events[0].afterNote,'Complete');assert.equal(updated.events[0].room,'201');assert.equal(updated.alerts,true);
 assert.deepEqual(merge(rows,{},rows,noConflict),{});
 right[id].room='202';let conflicts=0;
 assert.equal(merge(base,left,right,(_,k,a,b)=>{conflicts++;assert.equal(k,'room');return b})[id].room,'202');assert.equal(conflicts,1);
});
test('Lead time is device-specific and cancelled occurrences are removed',()=>{
 const at=Date.parse('2030-01-01T01:00:00Z');
 assert.equal(alarmPlan(state,0,5)[0].at,at-300000);
 assert.equal(alarmPlan(state,0,10)[0].at,at-600000);
 assert.deepEqual(alarmPlan({...state,events:[{...state.events[0],cancelled:true}]},0,5),[]);
});

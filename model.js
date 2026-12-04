export const schema = `
CREATE TABLE IF NOT EXISTS meetings(id TEXT PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL, section TEXT, date TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, room TEXT);
CREATE TABLE IF NOT EXISTS lessons(meeting TEXT PRIMARY KEY REFERENCES meetings(id), notes TEXT, materials TEXT, caption TEXT, photo TEXT);
CREATE TABLE IF NOT EXISTS occurrence(meeting TEXT PRIMARY KEY REFERENCES meetings(id), seriesId TEXT, anchor TEXT, cancelled INTEGER);
CREATE TABLE IF NOT EXISTS sync_pending(key TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS weather_cache(city TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reflections(meeting TEXT PRIMARY KEY REFERENCES meetings(id), note TEXT, photos TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, title TEXT NOT NULL, event TEXT REFERENCES meetings(id), due TEXT, audience TEXT, done INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS closures(date TEXT PRIMARY KEY, kind TEXT NOT NULL, reason TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS templates(id TEXT PRIMARY KEY, title TEXT NOT NULL, type TEXT, notes TEXT, materials TEXT, caption TEXT, photo TEXT);
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, alerts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_meetings_date ON meetings(date,start);`;

// One transaction replaces the working set. Failed or interrupted writes leave
// the last complete timetable intact, including its related tasks and lessons.
export function statements(state) {
  const batch = ['sync_pending','occurrence','reflections','tasks','lessons','meetings','closures','templates','settings'].map(t => ({statement:'DELETE FROM '+t, values:[]}));
  function insert(table, values) {
    batch.push({statement:'INSERT INTO '+table+' VALUES ('+values.map(()=>'?').join(',')+')', values:values.map(v=>v??'')});
  }
  for(const key of state.syncPending||[])insert('sync_pending',[key]);
  for (const e of state.events) {
    insert('meetings',[e.id,e.title,e.type,e.section,e.date,e.start,e.end,e.room]);
    if(e.seriesId||e.cancelled) insert('occurrence',[e.id,e.seriesId,e.anchor||e.date,Number(!!e.cancelled)]);
    if(e.afterNote || e.afterPhotos?.length) insert('reflections',[e.id,e.afterNote||'',JSON.stringify(e.afterPhotos||[])]);
    insert('lessons',[e.id,e.notes,e.materials,e.caption,e.photo]);
  }
  for (const t of state.tasks) {
    insert('tasks',[t.id,t.title,t.event,t.due,t.audience||'Teacher only',Number(t.done)]);
    if (!t.event) batch.at(-1).values[2]=null;
  }
  for (const [date,c] of Object.entries(state.closures)) insert('closures',[date,c.kind,c.reason]);
  for (const t of state.library) insert('templates',[t.id,t.title,t.type,t.notes,t.materials,t.caption,t.photo]);
  insert('settings',[1,Number(state.alerts)]);
  return batch;
}

export function alarmPlan(state, now=Date.now(),lead=10) {
  if (!state.alerts) return [];
  const active=state.events.filter(e=>!state.closures[e.date]&&!e.cancelled);
  const classIds=new Set(active.map(e=>e.id));
  const items=active.map(e=>({...e,time:e.start}));
  for (const t of state.tasks) {
    if (t.due && !t.done && (!t.event || classIds.has(t.event))) items.push({id:t.id,date:t.due,time:'09:00',title:'Due: '+t.title});
  }
  return items.map(e=>({key:e.id,title:e.title,time:e.time,room:e.room||'',section:e.section||'',at:Date.parse(e.date+'T'+e.time+':00+08:00')-lead*60000}))
    .filter(e=>e.at>now).sort((a,b)=>a.at-b.at||a.key.localeCompare(b.key)).slice(0,60);
}


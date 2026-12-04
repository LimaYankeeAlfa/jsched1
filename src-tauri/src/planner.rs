use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

pub fn init(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS planner (id INTEGER PRIMARY KEY CHECK(id=1), metadata TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS meetings (id TEXT PRIMARY KEY NOT NULL, position INTEGER NOT NULL, record TEXT NOT NULL);")
}

pub fn load(db: &Connection) -> Result<Option<Value>, String> {
    let raw: Option<String> = db.query_row("SELECT metadata FROM planner WHERE id=1", [], |r| r.get(0))
        .optional().map_err(|e| e.to_string())?;
    let Some(raw) = raw else { return Ok(None) };
    let mut state: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let mut query = db.prepare("SELECT record FROM meetings ORDER BY position").map_err(|e| e.to_string())?;
    let rows = query.query_map([], |r| r.get::<_, String>(0)).map_err(|e| e.to_string())?;
    let mut events = Vec::new();
    for row in rows {
        events.push(serde_json::from_str(&row.map_err(|e| e.to_string())?).map_err(|e| e.to_string())?);
    }
    state["events"] = Value::Array(events);
    Ok(Some(state))
}

fn field<'a>(event: &'a Value, key: &str) -> Result<&'a str, String> {
    event[key].as_str().filter(|s| !s.is_empty()).ok_or_else(|| format!("Missing meeting {key}"))
}

pub fn save(db: &mut Connection, state: &Value) -> Result<(), String> {
    let mut meta = state.as_object().cloned().ok_or("Invalid planner")?;
    let records = meta.remove("events").ok_or("Missing meetings")?;
    let events = records.as_array().ok_or("Invalid meetings")?;
    let mut slots = HashMap::new();
    let mut ids = HashSet::new();
    for event in events {
        let id = field(event,"id")?;
        if !ids.insert(id) { return Err("Duplicate meeting ID".into()); }
        let (date,start,end) = (field(event,"date")?,field(event,"start")?,field(event,"end")?);
        if start >= end { return Err(format!("Invalid time range on {date}")); }
        if event["cancelled"] != true && event["cancelled"].as_i64().unwrap_or(0)==0 {
            slots.entry(date).or_insert_with(Vec::new).push((start,end));
        }
    }
    for (date, mut day) in slots {
        day.sort_unstable();
        if day.windows(2).any(|pair| pair[0].1 > pair[1].0) { return Err(format!("Overlapping classes on {date}")); }
    }
    let tx = db.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM meetings", []).map_err(|e| e.to_string())?;
    for (i,event) in events.iter().enumerate() {
        tx.execute("INSERT INTO meetings VALUES (?1,?2,?3)",params![field(event,"id")?,i as i64,event.to_string()])
            .map_err(|e| e.to_string())?;
    }
    tx.execute("INSERT OR REPLACE INTO planner VALUES (1,?1)",[Value::Object(meta).to_string()]).map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn edit_one_occurrence_then_export() {
        let mut db=Connection::open_in_memory().unwrap();
        init(&db).unwrap();
        let backup: Value=serde_json::from_str(include_str!("../../tests/desktop-backup.json")).unwrap();
        let mut state=backup["planner"].clone();
        save(&mut db,&state).unwrap();
        state=load(&db).unwrap().unwrap();
        assert_eq!(state,backup["planner"]);
        state["events"][1]["start"]=json!("10:00");
        state["events"][1]["end"]=json!("11:00");
        save(&mut db,&state).unwrap();
        let mut exported=backup.clone();
        exported["planner"]=load(&db).unwrap().unwrap();
        let mut expected=backup.clone();
        expected["planner"]["events"][1]["start"]=json!("10:00");
        expected["planner"]["events"][1]["end"]=json!("11:00");
        assert_eq!(exported,expected);
        state["events"][1]["date"]=state["events"][0]["date"].clone();
        state["events"][1]["start"]=json!("09:30");
        assert!(save(&mut db,&state).is_err());
        assert_eq!(load(&db).unwrap().unwrap(),expected["planner"]);
    }
}

// LAN signaling only. Authentication and planner traffic use the WebRTC channel.
use std::{net::{Ipv4Addr, UdpSocket}, sync::Mutex, thread, time::{Duration, Instant}};
use serde_json::{json, Value};
const PORT: u16 = 42921;
struct Invitation { id: String, answer: Option<String> }
static ACTIVE: Mutex<Option<Invitation>> = Mutex::new(None);

#[tauri::command]
pub fn manual_start(id: String, offer: String) -> Result<(), String> {
    if id.len() != 36 || !offer.starts_with("JS1.") || offer.len() > 16000 { return Err("Invalid invitation".into()); }
    let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, PORT)).map_err(|_| "Pairing port is busy. Try again.")?;
    socket.set_read_timeout(Some(Duration::from_millis(200))).map_err(|e| e.to_string())?;
    *ACTIVE.lock().unwrap() = Some(Invitation { id: id.clone(), answer: None });
    thread::spawn(move || {
        let end = Instant::now() + Duration::from_secs(120);
        let name = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "JSCHED PC".into());
        let mut buf = [0u8; 18000];
        while Instant::now() < end {
            if !ACTIVE.lock().unwrap().as_ref().is_some_and(|s| s.id == id) { break; }
            let Ok((len,addr)) = socket.recv_from(&mut buf) else { continue };
            let std::net::IpAddr::V4(ip) = addr.ip() else { continue };
            if !(ip.is_private() || ip.is_link_local() || ip.is_loopback()) { continue; }
            let Ok(req) = serde_json::from_slice::<Value>(&buf[..len]) else { continue };
            if req["service"] != "jsched-pair-v1" { continue; }
            let reply = match req["op"].as_str() {
                Some("find") => json!({"id":id,"name":name}),
                Some("offer") if req["id"] == id => json!({"offer":offer}),
                Some("answer") if req["id"] == id => {
                    let Some(value) = req["answer"].as_str() else { continue };
                    if !value.starts_with("JS1.") || value.len() > 16000 { continue; }
                    let mut state = ACTIVE.lock().unwrap();
                    let Some(inv) = state.as_mut().filter(|s| s.id == id) else { break };
                    if inv.answer.as_deref().is_some_and(|a| a != value) { continue; }
                    inv.answer = Some(value.to_owned());
                    json!({"accepted":true})
                },
                _ => continue,
            };
            let _ = socket.send_to(reply.to_string().as_bytes(), addr);
        }
        manual_stop(id);
    });
    Ok(())
}
#[tauri::command]
pub fn manual_answer(id: String) -> Option<String> {
    ACTIVE.lock().unwrap().as_ref().filter(|s| s.id == id).and_then(|s| s.answer.clone())
}
#[tauri::command]
pub fn manual_stop(id: String) {
    let mut guard = ACTIVE.lock().unwrap();
    if guard.as_ref().is_some_and(|s| s.id == id) { *guard = None; }
}

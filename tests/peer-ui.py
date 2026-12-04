from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse
import os,json
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('JSCHED_CHROMIUM'),args=['--no-sandbox','--disable-features=WebRtcHideLocalIpsWithMdns','--allow-loopback-in-peer-connection'])
 pages=[]
 fixture=json.loads(Path('tests/desktop-backup.json').read_text())['planner']
 for i in [0,1]:
  p=b.new_page();p.set_default_timeout(15000);pages.append(p)
  p.route('http://localhost:8050/**',lambda r:r.fulfill(path=str(Path('dist')/(urlparse(r.request.url).path.lstrip('/') or 'index.html'))))
  p.route('https://**',lambda r:r.abort());p.goto('http://localhost:8050/')
  p.evaluate("(s)=>localStorage.setItem('jsched.v2',JSON.stringify(s))", fixture);p.reload()
  p.on('dialog',lambda d:d.accept('1'))
 def pair():
  a,z=pages
  for p in pages:
   if not p.locator('.more').evaluate('(e)=>e.open'):p.locator('.more summary').click()
   p.locator('#pairDevices').click()
  a.locator('[data-start]').click();z.locator('[data-join]').click()
  a.wait_for_function("document.querySelector('.sync-code textarea').value.startsWith('JS1.')")
  z.locator('[data-input] textarea').fill(a.locator('.sync-code textarea').input_value());z.locator('[data-accept]').click()
  z.wait_for_function("document.querySelector('.sync-code textarea').value.startsWith('JS1.')")
  a.locator('[data-input] textarea').fill(z.locator('.sync-code textarea').input_value());a.locator('[data-accept]').click()
  for p in pages:p.locator('[data-verify]').click()
  for p in pages:
   p.get_by_text('Sync complete.',exact=False).wait_for();p.locator('#dismiss').click()
 pair()
 for i,p in enumerate(pages):
  p.evaluate("""(i)=>{let s=JSON.parse(localStorage.getItem('jsched.v2'));if(i===0)s.events[0].room='Room 201';else {s.events[0].afterNote='Johann’s revision';s.events[0].afterPhotos.push('data:image/webp;base64,UklGRg==')};localStorage.setItem('jsched.v2',JSON.stringify(s))}""",i);p.reload()
 pair()
 for p in pages:
  e=p.evaluate("JSON.parse(localStorage.getItem('jsched.v2')).events[0]")
  assert e['room']=='Room 201' and e['afterNote']=='Johann’s revision' and len(e['afterPhotos'])==2
 # Keep the second pairing connected and exercise a normal planner edit.
 a,z=pages
 if not a.locator('.more').evaluate('(e)=>e.open'):a.locator('.more summary').click()
 a.locator('#new').click()
 a.locator('[name=title]').fill('Synced class')
 a.locator('[name=date]').fill('2032-01-12')
 a.get_by_text('Save event',exact=True).click()
 z.wait_for_function("JSON.parse(localStorage.getItem('jsched.v2')).events.some(e=>e.title==='Synced class')",timeout=15000)
 print('Verified connected auto-sync after a local edit.')
 print('Verified two isolated clients, encrypted WebRTC, second pairing, independent offline changes and attachment list.')

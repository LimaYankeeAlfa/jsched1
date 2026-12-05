import json,re,subprocess,time,sys
from pathlib import Path
from xml.etree import ElementTree as ET
out=Path('layout-results');out.mkdir(exist_ok=True)
pkg='ph.jsched.teacher'
def adb(*args):
 return subprocess.check_output(['adb',*args],text=True).strip()
def dump():
 adb('shell','uiautomator','dump','/sdcard/layout.xml')
 return ET.fromstring(adb('shell','cat','/sdcard/layout.xml'))
def label(node):
 return (node.get('content-desc') or node.get('text') or '').strip()
def bounds(node):
 return list(map(int,re.findall(r'\d+',node.get('bounds',''))))
def tap(node):
 x,y,r,b=bounds(node);adb('shell','input','tap',str((x+r)//2),str((y+b)//2))
def snapshot(name):
 (out/f'{name}.png').write_bytes(subprocess.check_output(['adb','exec-out','screencap','-p']))
tabs=['Year','Month','Week','Day','Prep']
rows=[]
for w,h in [(320,640),(360,740),(393,852),(412,915),(740,360)]:
 size=f'{w}x{h}';result={'size':size,'tabs':{},'issues':[]}
 try:
  adb('shell','settings','put','system','accelerometer_rotation','0')
  adb('shell','settings','put','system','user_rotation','1' if w>h else '0')
  adb('shell','wm','density','320')
  adb('shell','wm','size',f'{2*min(w,h)}x{2*max(w,h)}')
  adb('shell','am','force-stop',pkg)
  print(adb('shell','am','start','-W','-n',pkg+'/.MainActivity'),flush=True)
  time.sleep(2)
  for _ in range(5):
   root=dump()
   allow=next((n for n in root.iter('node') if label(n) in ['Allow','While using the app','OK'] and n.get('package')!=pkg),None)
   if allow is not None:tap(allow);time.sleep(.6);continue
   if any(label(n)=='Year' for n in root.iter('node')):break
   time.sleep(.6)
  (out/f'{size}.xml').write_bytes(ET.tostring(root))
  if not any(label(n)=='Year' for n in root.iter('node')):
   raise ValueError('Year tab missing. Visible labels: '+str([label(n) for n in root.iter('node') if label(n)][:25]))
  for tab in tabs:
   nodes=list(root.iter('node'))
   found={s:next((n for n in reversed(nodes) if label(n)==s),None) for s in tabs}
   if any(n is None for n in found.values()):raise ValueError('Missing tab before '+tab)
   for n in found.values():
    x,y,r,b=bounds(n)
    if not(0<=x<r<=2*w+1 and 0<=y<b<=2*h+1):raise ValueError('Out of bounds '+label(n))
   tap(found[tab]);time.sleep(.35);root=dump()
   labels=[label(n) for n in root.iter('node') if label(n)]
   result['tabs'][tab]={'bounds':bounds(found[tab]),'head':labels[:10]}
   if tab in ['Year','Week']:snapshot(size+'-'+tab)
  btn=next((n for n in root.iter('node') if label(n)=='Add event'),None)
  if btn is None:result['issues'].append('Add event button missing')
  else:
   tap(btn);time.sleep(.4);root=dump();snapshot(size+'-form')
   result['formOpened']=any(label(n).lower()=='event name' or label(n).lower()=='lesson template' for n in root.iter('node'))
   if not result['formOpened']:result['issues'].append('Could not verify form labels')
 except Exception as exc:
  result['issues'].append(str(exc));snapshot(size+'-diagnostic')
  print(adb('logcat','-d','-s','AndroidRuntime:E','Capacitor/Console:E')[-1800:])
 rows.append(result);print('NATIVE '+json.dumps(result),flush=True)
 (out/'results.json').write_text(json.dumps(rows,indent=2))
sys.exit(int(any(row['issues'] for row in rows)))

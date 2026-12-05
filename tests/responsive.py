"""Measure JSCHED v1.2 in an installed Android WebView or touch-mode Chromium."""
import json, os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

native = '--android' in sys.argv
sizes = [(320,640),(360,740),(393,852),(412,915),(740,360)]
views = ['year','month','planner','day','tasks']
out = Path('layout-results')
out.mkdir(exist_ok=True)
def adb(*args):
    return subprocess.check_output(['adb',*args],text=True).strip()
def connect(pw):
    for _ in range(30):
        pid = subprocess.run(['adb','shell','pidof','ph.jsched.teacher'],capture_output=True,text=True).stdout.strip()
        if pid:
            adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+pid.split()[0])
            try:
                browser=pw.chromium.connect_over_cdp('http://localhost:9222',timeout=2000)
                if browser.contexts and browser.contexts[0].pages:return browser,browser.contexts[0].pages[0]
            except Exception:pass
        time.sleep(1)
    raise RuntimeError('Android WebView did not expose a debug page')
def capture(page,label,size):
    page.screenshot(path=str(out/f"{size}-{label}.png"),timeout=4000)
def run(pw,w,h):
    if native:
        adb('shell','settings','put','system','accelerometer_rotation','0')
        adb('shell','settings','put','system','user_rotation','1' if w>h else '0')
        adb('shell','wm','density','320')
        adb('shell','wm','size',f'{2*min(w,h)}x{2*max(w,h)}')
        adb('shell','am','force-stop','ph.jsched.teacher')
        adb('shell','am','start','-n','ph.jsched.teacher/.MainActivity')
        browser,p=connect(pw)
    else:
        browser=pw.chromium.launch()
        p=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=2,is_mobile=True,has_touch=True)
        p.goto('http://127.0.0.1:8000')
    p.set_default_timeout(5000)
    size=f'{w}x{h}'
    d={'size':size,'views':{},'issues':[]}
    try:
        p.locator('nav.dock a').first.wait_for()
        for view in views:
            try:
                p.locator(f'nav.dock a[href="#{view}"]').click()
                p.wait_for_function("v=>document.querySelector('nav.dock a[aria-current=page]')?.hash==='#'+v",arg=view)
                metrics=p.evaluate("""() => {
                    const width=document.documentElement.clientWidth,height=innerHeight;
                    const box=e=>e.getBoundingClientRect();
                    const links=[...document.querySelectorAll('nav.dock a')];
                    const reachable=links.filter(e=>{const b=box(e),x=b.x+b.width/2,y=b.y+b.height/2;return b.x>=-1&&b.right<=width+1&&b.top>=0&&b.bottom<=height+1&&e.contains(document.elementFromPoint(x,y))});
                    const elements=[...document.querySelectorAll('main *')].filter(e=>e.getClientRects().length&&box(e).right>width+1);
                    return {width,height,over:document.documentElement.scrollWidth-width,tabs:reachable.length,tabHeight:Math.round(box(links[0]).height),wide:elements.slice(0,5).map(e=>e.className||e.tagName)}
                }""")
                d['views'][view]=metrics
                if metrics['over']>1 or metrics['tabs']!=5:d['issues'].append(view+' overflow or dock')
                if view in ('planner','year'):capture(p,view,size)
            except Exception as exc:d['issues'].append(view+' '+str(exc)[:180])
        p.locator('#new').click()
        form=p.locator('#form')
        for name in ['#library','[name=type]','[name=date]','[name=start]','[name=end]','button.primary']:
            field=form.locator(name)
            field.scroll_into_view_if_needed()
            fits=field.evaluate("""e=>{const b=e.getBoundingClientRect(), v=visualViewport;return b.left>=-1&&b.right<=v.width+1&&b.top>=-1&&b.bottom<=v.height+1&&e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}""")
            if not fits:d['issues'].append('form '+name)
        capture(p,'form',size)
        d['formChecked']=True
    except Exception as exc:d['issues'].append(str(exc)[:240])
    finally:
        browser.close()
    return d
rows=[]
with sync_playwright() as pw:
    for w,h in sizes:
        try:r=run(pw,w,h)
        except Exception as exc:r={'size':f'{w}x{h}','issues':[str(exc)[:350]],'views':{}}
        rows.append(r)
        print('LAYOUT '+json.dumps(r),flush=True)
        (out/'results.json').write_text(json.dumps(rows,indent=2))
sys.exit(int(any(r['issues'] for r in rows)))

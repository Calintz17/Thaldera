"""Mesures de chargement. Usage : python3 kpi.py <etiquette> [url]  (sans url : serveur local de ce depot)"""
import json,statistics as st,sys
from common import *
import time
OBS="""window.__m={lcp:0,cls:0,tbt:0,fcp:0};
new PerformanceObserver(l=>{for(const e of l.getEntries())__m.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)__m.cls+=e.value}).observe({type:'layout-shift',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.duration>50)__m.tbt+=e.duration-50}).observe({type:'longtask',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.name==='first-contentful-paint')__m.fcp=e.startTime}).observe({type:'paint',buffered:true});"""
def kind(u):
    u=u.split('?')[0]
    if u.endswith('.js'): return 'js'
    if u.endswith('.css'): return 'css'
    if u.endswith('.json'): return 'json'
    if u.endswith(('.webp','.png','.jpg','.svg','.gif')): return 'img'
    if u.endswith(('.html','/')): return 'html'
    return 'autre'
def run(p,base,hash_,mobile,throttle,warm=False):
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    kw=dict(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True) if mobile else dict(viewport={'width':1440,'height':900})
    ctx=b.new_context(**kw); ctx.route('**/*',route); ctx.add_init_script(OBS)
    page=ctx.new_page(); cdp=ctx.new_cdp_session(page); cdp.send('Performance.enable')
    if throttle: cdp.send('Network.enable'); cdp.send('Network.emulateNetworkConditions',{'offline':False,'latency':150,'downloadThroughput':1.6e6/8*3,'uploadThroughput':750e3/8,'connectionType':'cellular3g'})
    if warm:
        page.goto(base+'index.html'+hash_,wait_until='load'); page.wait_for_timeout(2500)
    R=[]; page.on('response',lambda r:R.append((r.url.replace(base,'/'),int(r.headers.get('content-length') or 0),r.from_cache if hasattr(r,'from_cache') else False)))
    t0=time.time(); page.goto(base+'index.html'+hash_,wait_until='load'); load=(time.time()-t0)*1000; page.wait_for_timeout(3000)
    nav=page.evaluate("(()=>{const n=performance.getEntriesByType('navigation')[0];return {dcl:n.domContentLoadedEventEnd,load:n.loadEventEnd}})()")
    m=page.evaluate("window.__m"); mt={x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}
    if throttle is False:
        pass
    by={k:0 for k in ('js','css','json','img','html','autre')}
    for u,l,c in R: by[kind(u)]=by.get(kind(u),0)+l
    out=dict(req=len(R),kb=round(sum(l for _,l,_ in R)/1024),**{k+'_kb':round(v/1024) for k,v in by.items()},dcl=round(nav['dcl']),load=round(nav['load']),fcp=round(m['fcp']),lcp=round(m['lcp']),cls=round(m['cls'],3),tbt=round(m['tbt']),heap=round(mt['JSHeapUsedSize']/1024),nodes=int(mt['Nodes']),scrollW=page.evaluate('document.documentElement.scrollWidth'))
    b.close(); return out
SC=[('accueil_bureau','#/',False,False,False),('accueil_mobile_3G','#/',True,True,False),('liveplay_jane_bureau','#/live/jane',False,False,False),('liveplay_jane_mobile','#/live/jane',True,False,False),('accueil_rechargement_cache','#/',False,False,True)]
res={}
with sync_playwright() as p:
    for tag,base in [(sys.argv[1],sys.argv[2] if len(sys.argv)>2 else serve(port=8814))]:
        for name,h,mob,thr,warm in SC:
            runs=[run(p,base,h,mob,thr,warm) for _ in range(3)]
            res[(tag,name)]={k:(round(st.median(r[k] for r in runs),3) if k=='cls' else round(st.median(r[k] for r in runs))) for k in runs[0]}
            print(tag,name,res[(tag,name)],flush=True)
json.dump({f'{a}|{b}':v for (a,b),v in res.items()},open(f'kpi_{sys.argv[1]}.json','w'),indent=1)

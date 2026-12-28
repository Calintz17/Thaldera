"""Banc des phases de map (P1/P2...) : tokens partages, murs propres a chaque phase, copie au premier passage, image qui change sans recadrer.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/phases.py <dossier>"""
import sys, os, json
import common
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/phases'; os.makedirs(OUT, exist_ok=True)
STUB2 = r"""(function(){
  var DB=window.__DB=JSON.parse(JSON.stringify(window.__SEED||{})); ['vtt_wall','vtt_map','vtt_token','characters','live_scene'].forEach(function(k){DB[k]=DB[k]||[]});
  var S=window.__SBS={clients:0,channels:0,removed:0,subs:0,selects:0,rpcs:[],storage:0,live:0,rpcArgs:[]}, REV=10;
  function up(t,row){var i=DB[t].findIndex(function(x){return x.id===row.id}); if(i<0){row.rev=1;DB[t].push(row)}else{row.rev=DB[t][i].rev+1;DB[t][i]=Object.assign(DB[t][i],row)}}
  function Q(t){var f={};var q={then:function(r,j){S.selects++;var D=(DB[t]||[]).filter(function(x){for(var k in f){if(k==='__one')continue;if(x[k]!==f[k])return false}return true});return Promise.resolve({data:f.__one?(D[0]||null):D,error:null}).then(r,j)}};
    ['select','in','order','limit','neq','gte','lte'].forEach(function(m){q[m]=function(){return q}});q.eq=function(c,v){f[c]=v;return q};q.single=q.maybeSingle=function(){f.__one=true;return q};return q}
  function Ch(n){S.channels++;S.live++;var c={name:n,on:function(){return c},subscribe:function(cb){S.subs++;if(cb)setTimeout(function(){cb('SUBSCRIBED')},0);return c},unsubscribe:function(){return Promise.resolve()},send:function(){return Promise.resolve()},track:function(){}};return c}
  var H={scene_set:function(a){REV++;DB.live_scene=[{id:'main',data:a.p_data,rev:REV}];return REV},
    vtt_wall_set:function(a){up('vtt_wall',{id:a.p_id,map:a.p_map,data:a.p_data});return null},
    vtt_wall_del:function(a){DB.vtt_wall=DB.vtt_wall.filter(function(x){return x.id!==a.p_id});return null},
    vtt_map_set:function(a){up('vtt_map',{id:a.p_id,data:a.p_data});return null},
    vtt_token_set:function(a){up('vtt_token',{id:a.p_id,map:a.p_map,data:a.p_data});return null}};
  window.supabase={createClient:function(){S.clients++;return{from:function(t){return Q(t)},
    rpc:function(n,a){S.rpcs.push(n);S.rpcArgs.push([n,a]);var h=H[n];return Promise.resolve({data:h?h(a):null,error:null})},
    channel:function(n){return Ch(n)},removeChannel:function(){S.removed++;return Promise.resolve()},
    storage:{from:function(){return{list:function(){return Promise.resolve({data:[],error:null})},getPublicUrl:function(n){return{data:{publicUrl:'/img/placeholder/x.webp'}}},upload:function(){return Promise.resolve({error:null})}}}}}}};
})();"""
common.STUB = STUB2
P1 = 'Roshen Buru - Boss des égouts, P1.webp'
seed = {'vtt_wall': [{'id': 'w1', 'map': P1, 'rev': 1, 'data': {'k': 'wall', 'x1': 100, 'y1': 100, 'x2': 400, 'y2': 100}},
                     {'id': 'w2', 'map': P1, 'rev': 1, 'data': {'k': 'door', 'x1': 400, 'y1': 100, 'x2': 400, 'y2': 300, 'open': False}}],
        'vtt_token': [{'id': 't1', 'map': P1, 'rev': 1, 'data': {'x': 500, 'y': 500, 'w': 70, 'n': 'Gobelin', 'src': 'img/tokens/chouette-r.webp'}}]}
base = serve(port=8895); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=True); errs = []
    ctx.add_init_script(f"window.__SEED={json.dumps(seed)};")
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(2000)
    enter_mj(page)
    page.click('.mj-pick .sc-tabs button:text-is("Map")'); page.wait_for_timeout(300)
    page.click('#sc-q'); page.keyboard.type('egouts', delay=20); page.wait_for_timeout(500)
    items = page.evaluate("[...document.querySelectorAll('.mj-pick .sc-list [data-g=map]')].map(e=>e.textContent)")
    check('les deux phases sont dans le selecteur', len(items) == 2 and any('P1' in t for t in items) and any('P2' in t for t in items), str(items))
    page.click('.mj-pick .sc-list [data-g=map]:has-text("P1")'); page.wait_for_timeout(2500)
    ph = '.vtt-tools [data-t="ph"]'
    check('bouton Phases visible pour le MJ', page.evaluate(f"(()=>{{const b=document.querySelector('{ph}');return !!b&&!b.hidden}})()"))
    check('P1 : le token et les 2 murs sont charges', page.evaluate("document.querySelectorAll('.vtt-tk').length") >= 1 and page.evaluate("__DB.vtt_wall.length") == 2)
    cam0 = page.evaluate("document.querySelector('.vtt-world').style.transform")
    src0 = page.evaluate("document.querySelector('.vtt-img').getAttribute('src')")
    page.click(ph); page.wait_for_timeout(300)
    page.screenshot(path=f'{OUT}/popup.png')
    page.click('.vtt-pop [data-ph="1"]'); page.wait_for_timeout(2500)
    src1 = page.evaluate("document.querySelector('.vtt-img').getAttribute('src')")
    walls = page.evaluate("__DB.vtt_wall.map(w=>[w.id,w.map])")
    p2 = [w for w in walls if w[1].endswith('~p2')]
    check('P2 : l\'image a change', src0 != src1 and 'p2' in src1, f'{src0} -> {src1}')
    check('P2 : les murs de P1 sont copies (2 murs sous P2)', len(p2) == 2, str(walls))
    check('P1 garde ses 2 murs', len([w for w in walls if w[1] == P1]) == 2)
    check('le token est toujours la', page.evaluate("document.querySelectorAll('.vtt-tk').length") >= 1 and page.evaluate("__DB.vtt_token.filter(t=>t.map===%s).length" % json.dumps(P1)) == 1)
    check('aucun token cree sous P2', page.evaluate("__DB.vtt_token.filter(t=>/~p2$/.test(t.map)).length") == 0)
    cam1 = page.evaluate("document.querySelector('.vtt-world').style.transform")
    check('le cadrage ne bouge pas', cam0 == cam1, f'{cam0} -> {cam1}')
    # modifier un mur de P2 : P1 ne change pas
    w2 = p2[0][0]
    page.evaluate("(id)=>{const w=__DB.vtt_wall.find(x=>x.id===id); w.data.x2+=50}", w2)
    check('marqueur de copie enregistre', page.evaluate("__DB.vtt_map.some(m=>/^ph:.*~p2$/.test(m.id))"))
    n_before = len(walls)
    # retour a P1 puis P2 : pas de nouvelle copie
    openpop = lambda: page.click(ph) if page.evaluate("document.querySelector('.vtt-pop').hidden || !document.querySelector('.vtt-pop .phg')") else None
    openpop(); page.wait_for_timeout(200); page.click('.vtt-pop [data-ph="0"]'); page.wait_for_timeout(1500)
    check('retour P1 : image P1', 'p1' in page.evaluate("document.querySelector('.vtt-img').getAttribute('src')"))
    openpop(); page.wait_for_timeout(200); page.click('.vtt-pop [data-ph="1"]'); page.wait_for_timeout(1500)
    check('P2 revisite : pas de seconde copie', page.evaluate("__DB.vtt_wall.length") == n_before, str(page.evaluate("__DB.vtt_wall.length")))
    check('P1 intacte', page.evaluate("__DB.vtt_wall.filter(w=>w.map===%s).map(w=>w.data.x2).join()" % json.dumps(P1)) == '400,400')
    page.screenshot(path=f'{OUT}/p2.png')
    # deuxieme groupe : prison de Mentiri (Dis), choisie directement par P2
    page.fill('#sc-q', 'mentiri'); page.wait_for_timeout(500)
    it = page.evaluate("[...document.querySelectorAll('.mj-pick .sc-list [data-g=map]')].map(e=>e.textContent)")
    check('Mentiri : deux phases dans le selecteur', len(it) == 2, str(it))
    page.click('.mj-pick .sc-list [data-g=map]:has-text("P2")'); page.wait_for_timeout(2500)
    check('Mentiri : P2 choisie directement, bouton Phases visible', page.evaluate("(()=>{const b=document.querySelector('.vtt-tools [data-t=ph]');return !!b&&!b.hidden})()") and 'mentiri-p2' in page.evaluate("document.querySelector('.vtt-img').getAttribute('src')"))
    check('aucune exception page', not errs, str(errs))
    b.close()
print('Tout OK' if not fails else 'ECHECS : ' + ', '.join(fails))

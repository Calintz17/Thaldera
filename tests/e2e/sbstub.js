(function(){
  var S=window.__SBS={clients:0,channels:0,removed:0,subs:0,selects:0,rpcs:[],storage:0,live:0};
  function Q(tbl){var f={id:null,one:false};var q={then:function(r,j){S.selects++;(S.log=S.log||[]).push(tbl);var D=(window.__SBS_DATA||{})[tbl]||[];if(tbl==='live_scene'&&f.id)D=D.filter(function(x){return x&&x.id===f.id});return Promise.resolve({data:f.one?(D[0]||null):D,error:null}).then(r,j)}};
    ['select','in','order','limit','neq','gte','lte'].forEach(function(m){q[m]=function(){return q}});
    q.eq=function(c,v){if(c==='id')f.id=v;return q};q.single=q.maybeSingle=function(){f.one=true;return q};return q}
  function Ch(n){S.channels++;S.live++;var c={name:n,on:function(t,f,cb){if(t==='postgres_changes'&&typeof cb==='function')(S.handlers=S.handlers||[]).push(cb);return c},subscribe:function(cb){S.subs++;if(cb)setTimeout(function(){cb('SUBSCRIBED')},0);return c},unsubscribe:function(){return Promise.resolve()},send:function(){return Promise.resolve()},track:function(){}};return c}
  S.emit=function(payload){(S.handlers||[]).forEach(function(h){h(payload)})};
  window.supabase={createClient:function(){S.clients++;return{
    from:function(t){return Q(t)},
    rpc:function(n,a){S.rpcs.push(n);(S.rpcArgs=S.rpcArgs||[]).push([n,a]);var h=(window.__SBS_RPC||{})[n];return Promise.resolve({data:typeof h==='function'?h(a):(h===undefined?null:h),error:null})},
    channel:function(n){return Ch(n)},
    removeChannel:function(c){S.removed++;S.live--;return Promise.resolve()},
    storage:{from:function(){S.storage++;return{list:function(){return Promise.resolve({data:(window.__SBS_MUSIC||[]).map(function(n){return{name:n}}),error:null})},getPublicUrl:function(n){return{data:{publicUrl:'/img/placeholder/x.webp'}}},upload:function(){return Promise.resolve({error:null})}}}}
  }}};
})();

(function(){
  var S=window.__SBS={clients:0,channels:0,removed:0,subs:0,selects:0,rpcs:[],storage:0,live:0};
  function Q(tbl){var q={then:function(r,j){S.selects++;(S.log=S.log||[]).push(tbl);var D=(window.__SBS_DATA||{})[tbl]||[];return Promise.resolve({data:D,error:null}).then(r,j)}};
    ['select','eq','in','order','limit','neq','single','maybeSingle','gte','lte'].forEach(function(m){q[m]=function(){return q}});return q}
  function Ch(n){S.channels++;S.live++;var c={name:n,on:function(){return c},subscribe:function(cb){S.subs++;if(cb)setTimeout(function(){cb('SUBSCRIBED')},0);return c},unsubscribe:function(){return Promise.resolve()},send:function(){return Promise.resolve()},track:function(){}};return c}
  window.supabase={createClient:function(){S.clients++;return{
    from:function(t){return Q(t)},
    rpc:function(n,a){S.rpcs.push(n);(S.rpcArgs=S.rpcArgs||[]).push([n,a]);return Promise.resolve({data:null,error:null})},
    channel:function(n){return Ch(n)},
    removeChannel:function(c){S.removed++;S.live--;return Promise.resolve()},
    storage:{from:function(){S.storage++;return{list:function(){return Promise.resolve({data:[],error:null})},getPublicUrl:function(n){return{data:{publicUrl:'/img/placeholder/x.webp'}}},upload:function(){return Promise.resolve({error:null})}}}}
  }}};
})();

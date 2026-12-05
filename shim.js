/* Ponte entre o app e o banco (Supabase). Mesma interface do banco do Claude: doc().onSnapshot/set. */
(function () {
  var CFG = window.CASINHA_CFG || {};
  var CODE = null;
  try {
    var m = location.hash.match(/[#&]c=([^&]+)/);
    if (m) {
      CODE = decodeURIComponent(m[1]);
      try { localStorage.setItem('casinha_code', CODE); } catch (e) {}
      history.replaceState(null, '', location.pathname + location.search);
    }
    if (!CODE) CODE = localStorage.getItem('casinha_code');
  } catch (e) {}
  window.CASINHA_CODE = CODE;

  var hdr = { apikey: CFG.key, 'Content-Type': 'application/json' };
  if (String(CFG.key).indexOf('eyJ') === 0) hdr.Authorization = 'Bearer ' + CFG.key;
  function rpc(fn, body) {
    return fetch(CFG.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: hdr, body: JSON.stringify(body) })
      .then(function (r) { return r.text().then(function (t) { if (!r.ok) throw new Error(t); return t ? JSON.parse(t) : null; }); });
  }
  var cache = {}, subs = {}, loaded = false, polling = false, timer = null;
  function snap(name) {
    var c = cache[name];
    return { id: name, exists: !!c, data: function () { return c ? c.data : undefined; }, metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function fire(name) {
    (subs[name] || []).slice().forEach(function (f) { try { f(snap(name)); } catch (e) { console.error(e); } });
  }
  function pull() {
    if (polling) return Promise.resolve();
    polling = true;
    return rpc('casinha_get', { p_code: CODE }).then(function (rows) {
      var seen = {};
      (rows || []).forEach(function (r) {
        seen[r.doc] = 1;
        var c = cache[r.doc];
        if (!c || c.ts !== r.updated_at) { cache[r.doc] = { data: r.data, ts: r.updated_at }; fire(r.doc); }
      });
      if (!loaded) { loaded = true; Object.keys(subs).forEach(function (n) { if (!seen[n]) fire(n); }); }
    }).catch(function (e) { console.warn('casinha: falha ao buscar dados', e); })
      .then(function () { polling = false; });
  }
  function start() {
    if (timer) return;
    pull();
    timer = setInterval(pull, 10000);
    window.addEventListener('focus', pull);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) pull(); });
  }
  var db = {
    doc: function (path) {
      var name = path.split('/').pop();
      return {
        onSnapshot: function (next) {
          (subs[name] = subs[name] || []).push(next);
          start();
          if (loaded) setTimeout(function () { next(snap(name)); });
          return function () { subs[name] = (subs[name] || []).filter(function (f) { return f !== next; }); };
        },
        set: function (data) {
          return rpc('casinha_set', { p_code: CODE, p_doc: name, p_data: data }).then(function (ts) {
            cache[name] = { data: JSON.parse(JSON.stringify(data)), ts: ts };
          });
        }
      };
    }
  };
  window.claude = { use: function (n) { return Promise.resolve(n === 'db' && CODE && CFG.url && CFG.key ? db : null); } };

  window.showGate = function () {
    var v = document.getElementById('view');
    document.getElementById('nav').innerHTML = '';
    v.innerHTML = '<section class="card stack"><h2>Código da casa</h2>' +
      '<p class="muted" style="margin:0">Digite o código para entrar nos dados da casa. Se alguém já usa o app, peça o link de convite a essa pessoa. Se é a primeira vez, invente um código com pelo menos 12 letras e números e guarde.</p>' +
      '<label class="fld"><span>Código</span><input id="gateCode" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label>' +
      '<button class="btn pri" id="gateGo">Entrar</button></section>';
    document.getElementById('gateGo').onclick = function () {
      var c = document.getElementById('gateCode').value.trim();
      if (c.length < 12) { alert('O código precisa ter pelo menos 12 caracteres.'); return; }
      try { localStorage.setItem('casinha_code', c); } catch (e) {}
      location.reload();
    };
  };
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
    var hadSW = !!navigator.serviceWorker.controller, swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadSW && !swReloaded) { swReloaded = true; location.reload(); } });
  }
})();

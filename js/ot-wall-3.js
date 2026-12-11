/* 留言墙：路过的人留一句话，谁都能看见；点一下，挂到自己的树上 */
(function () {
  'use strict';

  var OT = window.OT = window.OT || {};

  var PUBLIC_API = 'https://api.njlzlzh.dpdns.org';
  var LOCAL_API = 'http://127.0.0.1:8790';
  var host = location.hostname;
  var API = (host === '127.0.0.1' || host === 'localhost' || host === '') ? LOCAL_API : PUBLIC_API;

  var QKEY = 'ot_wall_queue';   // 没送出去的话先攒在本地
  var NKEY = 'ot_wall_name';    // 上次用的名字，下次先填上
  var LIMIT = 60;
  var REFRESH_MS = 60000;
  var NAME_MAX = 12;
  var NO_NAME = '路人';

  var panel = document.getElementById('wallPanel');
  var listEl = document.getElementById('wallList');
  var noteEl = document.getElementById('wallNote');
  var sumEl = document.getElementById('wallSum');
  var formEl = document.getElementById('wallForm');
  var inputEl = document.getElementById('wallInput');
  var sendEl = document.getElementById('wallSend');
  var polishEl = document.getElementById('wallPolish');
  var reloadEl = document.getElementById('wallReload');
  var tagEl = document.getElementById('wallTag');
  var nmMask = document.getElementById('nmMask');
  var nmForm = document.getElementById('nmForm');
  var nmInput = document.getElementById('nmInput');
  var nmCancel = document.getElementById('nmCancel');
  if (!panel || !listEl) return;

  var isOpen = false;
  var loadBusy = false;   // 正在拉列表
  var sendBusy = false;   // 正在送留言
  var polishBusy = false; // 正在润色
  var polishLock = 0;     // 服务端要求两次隔 2 秒，本地也拦一下
  var items = [];
  var total = 0;
  var timer = null;
  var noteTimer = null;
  var pendingText = '';   // 等着署名的这句话
  var lastFocus = null;

  function note(msg, kind) {
    noteEl.textContent = msg || '';
    noteEl.className = 'wall-note' + (kind ? ' ' + kind : '');
    if (noteTimer) clearTimeout(noteTimer);
    if (kind === 'good') {
      noteTimer = setTimeout(function () { noteEl.textContent = ''; noteEl.className = 'wall-note'; }, 3200);
    }
  }

  function cleanName(s) {
    var t = String(s == null ? '' : s)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    var cs = Array.from(t);
    return cs.length > NAME_MAX ? cs.slice(0, NAME_MAX).join('') : t;
  }

  function savedName() {
    try { return cleanName(localStorage.getItem(NKEY) || ''); } catch (e) { return ''; }
  }

  function saveName(n) {
    try { localStorage.setItem(NKEY, n); } catch (e) {}
  }

  function ago(ts) {
    var m = Math.max(0, Date.now() - ts) / 60000;
    if (m < 1) return '刚刚';
    if (m < 60) return Math.floor(m) + ' 分钟前';
    if (m < 1440) return Math.floor(m / 60) + ' 小时前';
    if (m < 43200) return Math.floor(m / 1440) + ' 天前';
    var d = new Date(ts);
    return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }

  function render() {
    listEl.innerHTML = '';
    if (!items.length) {
      var empty = document.createElement('li');
      empty.className = 'wp-empty';
      empty.textContent = '墙上还空着\n留一句，你就是第一个';
      listEl.appendChild(empty);
      sumEl.textContent = '共 0 句';
      return;
    }
    sumEl.textContent = '共 ' + total + ' 句';
    for (var i = 0; i < items.length; i++) {
      (function (w) {
        var li = document.createElement('li');
        li.className = 'wp-item';
        li.style.animationDelay = Math.min(i, 12) * 34 + 'ms';
        var t = document.createElement('div');
        t.className = 'wp-item-text';
        t.textContent = w.text;
        var meta = document.createElement('div');
        meta.className = 'wp-item-meta';
        meta.textContent = (w.name || NO_NAME) + ' · ' + ago(w.ts) + ' · 点一下挂到你树上';
        li.appendChild(t);
        li.appendChild(meta);
        li.addEventListener('click', function () {
          close();
          try {
            window.dispatchEvent(new CustomEvent('wall-pick', { detail: { text: w.text } }));
          } catch (e) {
            var ev = document.createEvent('CustomEvent');
            ev.initCustomEvent('wall-pick', true, false, { text: w.text });
            window.dispatchEvent(ev);
          }
        });
        listEl.appendChild(li);
      })(items[i]);
    }
  }

  function request(path, opt, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var to = ctl ? setTimeout(function () { ctl.abort(); }, ms || 9000) : null;
    opt = opt || {};
    if (ctl) opt.signal = ctl.signal;
    return fetch(API + path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        return { status: r.status, body: j };
      });
    }).then(function (out) {
      if (to) clearTimeout(to);
      return out;
    }, function (err) {
      if (to) clearTimeout(to);
      throw err;
    });
  }

  /* ---------- 本地待发队列 ---------- */
  function readQueue() {
    try {
      var raw = localStorage.getItem(QKEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function writeQueue(arr) {
    try { localStorage.setItem(QKEY, JSON.stringify(arr)); } catch (e) {}
  }

  function enqueue(text, name) {
    var arr = readQueue();
    arr.push({ text: text, name: name || '', ts: Date.now() });
    if (arr.length > 20) arr = arr.slice(arr.length - 20);
    writeQueue(arr);
  }

  var flushing = false;
  function flushQueue() {
    var arr = readQueue();
    if (!arr.length || flushing || sendBusy) return Promise.resolve();
    flushing = true;
    var sent = 0;
    var step = function (i) {
      if (i >= arr.length) {
        flushing = false;
        if (sent) load();
        return;
      }
      request('/wish', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: arr[i].text, name: arr[i].name || '' }),
      }).then(function (out) {
        if (out.status === 201) {
          sent++;
          var rest = readQueue();
          writeQueue(rest.slice(1));
          setTimeout(function () { step(i + 1); }, 1200);   // 别撞限速
        } else {
          flushing = false;
          if (out.status === 429) setTimeout(function () { step(i); }, 15000);
          else step(i + 1);   // 这条被拒了，别堵着后面的
        }
      }, function () {
        flushing = false;
      });
    };
    step(0);
    return Promise.resolve();
  }

  /* ---------- 读墙 ---------- */
  function load(silent) {
    if (loadBusy) return Promise.resolve();
    loadBusy = true;
    if (!silent) note('正在看墙上的留言…');
    return request('/wishes?limit=' + LIMIT).then(function (out) {
      loadBusy = false;
      if (out.status !== 200 || !out.body || out.body.ok !== true) {
        note('暂时连不上，留言会先存本机，过会儿自动补上', 'bad');
        return;
      }
      items = Array.isArray(out.body.items) ? out.body.items : [];
      total = typeof out.body.total === 'number' ? out.body.total : items.length;
      render();
      var q = readQueue().length;
      if (q) {
        note('还有 ' + q + ' 句没送出去，正在补发…', 'bad');
        flushQueue();
      } else if (!silent) {
        note('');
      }
    }, function () {
      loadBusy = false;
      note('暂时连不上，留言会先存本机，过会儿自动补上', 'bad');
    });
  }

  /* ---------- 署名：留言前先问一句 ---------- */
  function openName(text) {
    if (!nmMask) { doSend(text, savedName() || NO_NAME); return; }
    pendingText = text;
    nmInput.value = savedName();
    nmMask.classList.add('on');
    lastFocus = document.activeElement;
    setTimeout(function () {
      nmInput.focus();
      nmInput.select();
    }, 40);
  }

  function closeName(refocus) {
    if (!nmMask) return;
    nmMask.classList.remove('on');
    pendingText = '';
    if (refocus) {
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      else inputEl.focus();
    }
    lastFocus = null;
  }

  function nameOpen() {
    return !!(nmMask && nmMask.classList.contains('on'));
  }

  function confirmName() {
    var name = cleanName(nmInput.value) || NO_NAME;
    saveName(name);
    var text = pendingText;
    closeName(false);
    if (text) doSend(text, name);
  }

  /* ---------- 送一句上去 ---------- */
  function submit() {
    var text = (inputEl.value || '').replace(/\s+/g, ' ').trim();
    if (!text) { inputEl.focus(); return; }
    openName(text);
  }

  function doSend(text, name) {
    if (sendBusy) return;
    sendBusy = true;
    sendEl.disabled = true;
    note('正在送到墙上…');
    request('/wish', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: text, name: name }),
    }).then(function (out) {
      sendBusy = false;
      sendEl.disabled = false;
      if (out.status === 201 && out.body && out.body.item) {
        items.unshift(out.body.item);
        total = typeof out.body.total === 'number' ? out.body.total : total + 1;
        inputEl.value = '';
        render();
        note('留下了，它已经在墙上', 'good');
        return;
      }
      var msg = (out.body && out.body.error) || '';
      if (out.status === 429) note(msg || '歇一会儿，隔十几秒再留一句吧', 'bad');
      else if (out.status === 400) note(msg || '这句话好像不太行，改改再试', 'bad');
      else {
        enqueue(text, name);
        inputEl.value = '';
        note('暂时连不上，先存本机了，能连上时自动发出去', 'bad');
      }
    }, function () {
      sendBusy = false;
      sendEl.disabled = false;
      enqueue(text, name);
      inputEl.value = '';
      note('暂时连不上，先存本机了，能连上时自动发出去', 'bad');
    });
  }

  /* ---------- 开关面板 ---------- */
  /* ---------- 润色：把这句朴素的话交给后端，换一句温柔点的回来 ---------- */
  function polish() {
    if (polishBusy || Date.now() < polishLock) return;
    var raw = (inputEl.value || '').trim();
    if (!raw) { note('先写一句，再让星星润一润', 'bad'); inputEl.focus(); return; }
    polishBusy = true;
    if (polishEl) { polishEl.disabled = true; polishEl.classList.add('on'); }
    note('正在润色…');
    request('/polish', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: raw })
    }, 20000).then(function (out) {
      var j = out.body || {};
      if (out.status === 200 && j.ok && j.text) {
        inputEl.value = j.text;
        inputEl.focus();
        try { inputEl.setSelectionRange(j.text.length, j.text.length); } catch (e) {}
        note('润好了，不满意可以再点一次', 'good');
      } else {
        note(j.error || '润色服务打了个嗝，先这样留下吧', 'bad');
      }
    }, function () {
      note('润色想得久了点，先这样留下吧', 'bad');
    }).then(function () {
      polishBusy = false;
      if (polishEl) { polishEl.disabled = false; polishEl.classList.remove('on'); }
      polishLock = Date.now() + 2200;
    });
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    panel.classList.add('on');
    panel.setAttribute('aria-hidden', 'false');
    var mask = document.getElementById('wpMask');
    if (mask) mask.classList.add('on');
    document.body.classList.remove('hud-off');
    load();
    flushQueue();
    if (timer) clearInterval(timer);
    timer = setInterval(function () { if (isOpen) load(true); }, REFRESH_MS);
  }

  function close() {
    if (!isOpen) return;
    if (nameOpen()) closeName(false);
    isOpen = false;
    panel.classList.remove('on');
    panel.setAttribute('aria-hidden', 'true');
    var mask = document.getElementById('wpMask');
    if (mask) mask.classList.remove('on');
    if (timer) { clearInterval(timer); timer = null; }
    inputEl.blur();
  }

  document.getElementById('wallClose').addEventListener('click', close);
  reloadEl.addEventListener('click', function () { load(); });
  if (polishEl) polishEl.addEventListener('click', polish);
  formEl.addEventListener('submit', function (e) { e.preventDefault(); submit(); });

  if (nmForm) {
    nmForm.addEventListener('submit', function (e) { e.preventDefault(); confirmName(); });
    nmCancel.addEventListener('click', function () { closeName(true); });
    nmMask.addEventListener('mousedown', function (e) {
      if (e.target === nmMask) closeName(true);
    });
    // 署名框在最上面，Esc 先关它，别让下面的面板跟着关
    window.addEventListener('keydown', function (e) {
      if (!nameOpen()) return;
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeName(true);
      }
    }, true);
  }

  if (tagEl) {
    tagEl.addEventListener('click', open);
    tagEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
  }

  // 清单和留言用一个遮罩，谁开着就归谁；点遮罩全关
  var maskEl = document.getElementById('wpMask');
  if (maskEl) maskEl.addEventListener('click', function () { close(); });

  // 别人要开清单时，先把留言收起来
  window.addEventListener('open-panel', close);

  OT.WALL = {
    open: open,
    close: close,
    isOpen: function () { return isOpen; },
    reload: function () { if (isOpen) load(true); },
  };
})();

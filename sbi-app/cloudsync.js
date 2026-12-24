// クラウド同期の判断と画面（通信は cloud.js、データの検査と保存は admin.js）
// ・ログインした端末だけが使う。ログインしなければ cloud.js も読み込まず、今まで通り端末内だけで動く
// ・「保存して反映」した内容だけを送る（下書きは送らない）。受け取った内容は必ず Admin.core.accept の検査を通す
// ・この端末の未送信の変更とクラウドの新しい内容がぶつかったら、自動では上書きせず、どちらを使うか選んでもらう
// ・上書きされる側は、必ず端末内の控え（かクラウドの履歴）に残してから置き換える
(function () {
  'use strict';
  var ACCOUNTS = ['nakagiri', 'avantia', 'efstyle', 'mentor', 'levanta', 'mediafounder', 'vaion', 'sys', 'eightrun', 'yks'];   // クラウド同期を使う口座。ここにない口座は通信部品も読み込まない
  var ON = 'sbi-demo-cloud-on', META = 'sbi-demo-cloud-v1:';
  var A = null, E = null, user = '', email = '', role = null, uid = '', stopWatch = null, loading = null;
  var phase = 'off', remote = null, conflict = '', err = '', busy = false, retry = 0, hist = null, wait = null, epoch = 0;
  var mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), device = mobile ? 'スマホ' : 'パソコン';

  function esc(s) { return window.Admin.esc(s); }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  // meta＝最後に一致を確認した版。sent＝送信中の版（返事を受け取れなくても、あとで自分の保存だと分かるように）
  function meta() { try { var m = JSON.parse(get(META + user)); return m && typeof m.rev === 'number' && typeof m.sig === 'string' ? m : null; } catch (e) { return null; } }
  function setMeta(rev, sig, sent) { return put(META + user, JSON.stringify({ rev: rev, sig: sig, sent: sent || null })); }
  function canEdit() { return role === 'owner' || role === 'editor'; }
  function mine() { return A.sig(A.saved()); }
  function when(s) { return s ? new Date(s).toLocaleString('ja-JP') : ''; }
  function set(p) { phase = p; paint(); }
  function clash(k) { conflict = k; set('conflict'); }

  function decode(r) {
    var j;
    if (r.body === null) return { error: 'この口座のデータではありません' };
    try { j = JSON.parse(r.body); } catch (e) { return { error: 'データを読み取れません' }; }
    return A.accept(j);
  }

  // ---- 受信 ----
  function receive(r) {
    var m = meta(), got, rs, ls;
    if (!role) return;
    if (!r) { remote = null; conflict = ''; return set('noCloud'); }
    if (remote && r.rev < remote.rev) return;             // 前後して届いた古い内容は無視
    got = decode(r);
    remote = { rev: r.rev, device: r.device, at: r.at, data: got.data || null, error: got.error || '' };
    if (got.error) return clash('bad');                    // 検査に通らない内容は反映しない
    rs = A.sig(got.data); ls = mine();
    if (m && m.sent && m.sent.rev === r.rev && m.sent.sig === rs) { setMeta(r.rev, rs); m = meta(); }   // 自分が送ったもの
    if (rs === ls) { setMeta(r.rev, rs); conflict = ''; return set('synced'); }
    if (!m) return A.isEdited(A.saved()) ? clash('first') : apply();
    if (r.rev < m.rev) return clash('remote');
    if (ls === m.sig) return apply();                      // この端末は前回から変わっていない → クラウドに合わせる
    if (r.rev > m.rev) return clash('remote');             // 両方が変わっている
    conflict = ''; send();                                 // この端末だけが変わっている → 送る
  }
  function recheck() {   // 手元の内容が変わったあと、届いている内容ともう一度照らし合わせる
    if (E && role && remote && remote.data && !busy) receive({ rev: remote.rev, device: remote.device, at: remote.at, body: A.pack(remote.data) }); else paint();
  }
  function apply() {
    if (A.editing()) return set('held');                   // 編集の途中なら、終わってから判断し直す
    if (!A.applyRemote(remote.data)) { err = 'この端末に保存できないため、クラウドの内容を反映できませんでした（空き容量をご確認ください）'; return set('error'); }
    setMeta(remote.rev, A.sig(remote.data)); conflict = ''; err = ''; set('synced');
  }

  // ---- 送信 ----
  function send(force) {
    var m = meta(), d, s, base, mineEpoch = epoch;
    if (!E || !role || busy || !remote || (conflict && !force)) return paint();
    if (!canEdit()) return set('viewer');
    d = A.saved(); s = A.sig(d); base = remote.rev;
    if (!force) {
      if (m && s === m.sig) return set('synced');
      if (!m || m.rev !== remote.rev) return paint();      // クラウドの最新と照合できていない
      if (!A.isEdited(d) && A.isEdited(remote.data)) return clash('empty');   // 初期状態で上書きする前に確認
    }
    transmit(base, d, s, mineEpoch);
  }
  function transmit(base, d, s, ep) {
    var m = meta();
    if (navigator.onLine === false) { set('pending'); return Promise.resolve('offline'); }
    if (new Blob([A.pack(d)]).size > 900000) { err = '編集した内容が大きすぎるため、クラウドに保存できません（この端末には保存されています）'; set('error'); return Promise.resolve('error'); }
    if (!setMeta(m ? m.rev : 0, m ? m.sig : '', { rev: base + 1, sig: s })) { err = 'この端末に同期の記録を保存できないため、送信しませんでした'; set('error'); return Promise.resolve('error'); }
    busy = true; err = ''; set('sending');
    var text = A.pack(d);
    return Promise.race([E.put(base, text, device, 'before-save'), new Promise(function (r) { setTimeout(function () { r('offline'); }, 20000); })]).then(function (res) {
      busy = false;
      if (ep !== epoch) return res;
      if (res === 'ok') {
        if (!remote || remote.rev <= base + 1) { remote = { rev: base + 1, device: device, at: new Date().toISOString(), data: d, error: '' }; setMeta(base + 1, s); }
        conflict = ''; retry = 0;
        if (mine() !== s) send(); else set('synced');
      } else if (res === 'conflict') { set('pending'); check(); }     // 最新を取り直して判断し直す
      else if (res === 'denied') { err = 'クラウドに保存する権限がありません'; set('error'); }
      else { if (res === 'error') err = 'クラウドに保存できませんでした。自動でやり直します'; set('pending'); later(); }
      return res;
    });
  }
  function later() { clearTimeout(retry); retry = setTimeout(check, 30000); }

  // ---- 接続 ----
  function check() {   // 最新を取り直す（復帰時・通信が戻ったとき・手動）
    if (!E && A && get(ON)) return load();
    if (!E || !uid || busy || navigator.onLine === false) return Promise.resolve();
    var ep = epoch;
    if (!role) return join();
    return E.get().then(function (r) { if (ep === epoch) receive(r); }, function () { if (ep === epoch && mine() !== (meta() || {}).sig) later(); });
  }
  function join() {
    var ep = epoch;
    return E.role(uid).then(function (r) {
      if (ep !== epoch) return;
      role = r; if (!r) return set('notMember');
      if (stopWatch) stopWatch();
      stopWatch = E.watch(function (x) { if (ep === epoch) receive(x); }, function (k) {
        if (ep !== epoch) return;
        role = null; stopWatch = null; err = k === 'denied' ? 'この口座の利用権限がなくなりました' : 'クラウドとの接続が切れました'; set('error');
      });
    }, function () { if (ep === epoch) { set('offline'); later(); } });
  }
  function load() {
    if (loading) return loading;
    loading = new Promise(function (ok, ng) {
      if (window.SbiCloud) return ok();
      var s = document.createElement('script'); s.src = 'cloud.js'; s.onload = ok; s.onerror = function () { s.remove(); ng(); }; document.head.appendChild(s);
    }).then(function () {
      return new Promise(function (ok) {
        E = window.SbiCloud.create(user);
        E.onUser(function (u) {
          epoch++; role = null; remote = null; conflict = ''; hist = null; busy = false;
          if (stopWatch) { stopWatch(); stopWatch = null; }
          uid = u ? u.uid : ''; email = u ? u.email : '';
          if (u) { put(ON, '1'); set('loading'); join(); } else set(get(ON) ? 'signedOut' : 'off');
          ok();
        });
      });
    });
    loading.catch(function () { loading = null; err = '同期の部品を読み込めませんでした。通信をご確認ください'; set('error'); });
    return loading;
  }

  // ---- 画面 ----
  var WHY = {
    first: 'この端末とクラウドの両方に、編集した内容があります。',
    remote: 'この端末で保存した変更をまだ送っていない間に、ほかの端末が先に保存しました。',
    empty: 'この端末の内容が初期状態（未編集）になっています。クラウドには編集した内容があります。',
    bad: 'クラウドの内容が検査に通らないため、この端末には反映していません。'
  };
  function label() {
    var pend = A && meta() && mine() !== meta().sig;
    return { off: '使っていません', loading: '確認中…', signedOut: 'ログアウト中', notMember: 'この口座の利用者に登録されていません', noCloud: 'クラウドにまだデータがありません',
      synced: '同期済み', held: 'クラウドに新しい内容があります（編集が終わると反映します）', sending: '送信中…', pending: '未送信の変更があります（通信が戻ると自動で送ります）', viewer: '閲覧のみ' + (pend ? '（この端末の変更は送られません）' : ''),
      conflict: '確認が必要です', offline: 'オフライン（つながると自動で確認します）', error: 'エラー' }[phase];
  }
  function summary(d) {
    var x = A.summary(d);
    return '取引 ' + x.count + '件・残高 ' + x.balance + '円・' + esc(x.bank);
  }
  function btn(a, t, sub) { return '<button class="adm-btn' + (sub ? ' sub' : '') + '" data-c="' + a + '">' + t + '</button>'; }
  function paint() {
    var strip = document.getElementById('adm-cloud'), box = document.getElementById('cloud-box'), h;
    if (strip) { strip.textContent = 'クラウド：' + label(); strip.className = phase === 'off' ? '' : /conflict|error|notMember|held|pending|signedOut/.test(phase) ? 'show warn' : 'show'; }
    if (!box || !A) return;
    if (document.activeElement && box.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName) && box.dataset.phase === phase) return;   // 入力中は作り直さない
    box.dataset.phase = phase;
    h = '<h3>クラウド同期</h3><p>状態：<b>' + label() + '</b>' + (remote && remote.at ? '<br>クラウドの版 ' + remote.rev + '（' + esc(when(remote.at)) + '・' + esc(remote.device) + '）' : '') + (email ? '<br>ログイン：' + esc(email) : '') + (err ? '<br><b style="color:#a3231b">' + esc(err) + '</b>' : '') + '</p>';
    if (phase === 'conflict') {
      h += '<div class="adm-row"><p>' + WHY[conflict] + (remote.error ? '<br>理由：' + esc(remote.error) : '') + '</p><p><b>この端末</b>：' + summary(A.saved()) + '</p>' + (remote.data ? '<p><b>クラウド</b>：' + summary(remote.data) + '</p>' : '')
        + (remote.data ? btn('cloud', 'クラウドの内容を使う') : '')
        + (canEdit() && !(conflict === 'first' && mobile) ? btn('local', 'この端末の内容を使う', true) : '')
        + '<p>使わなかったほうも消えません。この端末の内容は「バックアップ」タブの「控え」に、クラウドの内容は「クラウドの履歴」に残ります。' + (conflict === 'first' && mobile ? '初回はスマホからクラウドを置き換えられません。' : '') + '</p></div>';
    }
    if (phase === 'noCloud') h += !canEdit() ? '<p>編集できる利用者が、パソコンで初回保存をしてください。</p>' : mobile ? '<p>初回はパソコンから保存してください。</p>' : !A.isEdited(A.saved()) ? '<p>この口座はまだ編集していません。編集して保存すると、初回保存ができます。</p>' : '<p>この端末：' + summary(A.saved()) + '</p>' + btn('first', 'この内容をクラウドに初回保存');
    if (!uid) h += '<label class="f">メールアドレス<input id="c-mail" type="email" autocomplete="username"></label><label class="f">パスワード<input id="c-pw" type="password" autocomplete="current-password"></label>' + btn('in', 'ログイン') + '<p>Verdia のクラウド同期と同じログインを使います。データの保存先は別です。</p>';
    else h += btn('check', '今すぐ確認', true) + (role ? btn('hist', 'クラウドの履歴を見る', true) : '') + btn('out', 'ログアウト', true);
    if (hist && role) h += '<div>' + (hist.length ? hist.map(function (x, i) { return '<div class="adm-row">版 ' + x.rev + '　' + esc(when(x.at)) + '・' + esc(x.device) + (x.reason === 'conflict-local' ? '（競合時の控え）' : '') + '<div class="c" style="margin-top:7px"><button data-c="h' + i + '">下書きに入れる</button></div></div>'; }).join('') : '<p>履歴はまだありません。</p>') + '</div>';
    box.innerHTML = h;
  }
  function armed(b, t) { if (wait === b) { wait = null; return true; } wait = b; b.textContent = t; setTimeout(function () { if (wait === b) { wait = null; paint(); } }, 4000); return false; }
  function click(ev) {
    var b = ev.target, a = b.getAttribute && b.getAttribute('data-c'), d;
    if (!a) return;
    if (a === 'in') {
      var mail = document.getElementById('c-mail').value.trim(), pw = document.getElementById('c-pw').value;
      if (!mail || !pw) return A.msg('メールアドレスとパスワードを入力してください');
      b.disabled = true; err = '';
      load().then(function () { return E.signIn(mail, pw); }).then(function () { A.msg('ログインしました', true); }, function (e) {
        b.disabled = false; A.msg(/network/.test(e && e.code) || !E ? '通信できませんでした。電波の状態をご確認ください' : 'ログインできませんでした。メールアドレスとパスワードをご確認ください');
      });
    }
    if (a === 'out') { put(ON, null); E.signOut(); }
    if (a === 'check') { err = ''; check(); }
    if (a === 'hist') E.history().then(function (x) { hist = x; paint(); }, function () { A.msg('履歴を読み込めませんでした'); });
    if (a[0] === 'h' && a !== 'hist') { d = decode(hist[Number(a.slice(1))]); if (d.error) A.msg('この履歴は使えません。' + d.error); else A.toDraft(d.data, 'クラウドの履歴を下書きに入れました'); }
    if (a === 'first' && !busy && armed(b, 'もう一度押すと保存します')) { d = A.saved(); transmit(0, d, A.sig(d), epoch).then(function (r) { if (r === 'ok') A.msg('クラウドに初回保存しました', true); }); }
    if (a === 'cloud' && remote && remote.data && armed(b, 'もう一度押すとクラウドの内容にします')) {
      d = A.saved();
      if (!A.backup('クラウドの内容に置き換える前', d)) return A.msg('控えを保存できないため、置き換えを中止しました');
      if (canEdit()) E.addHistory((meta() || { rev: 0 }).rev, A.pack(d), device, 'conflict-local');
      apply(); A.msg('クラウドの内容にしました。この端末の内容は控えに残しています', true);
    }
    if (a === 'local' && remote && canEdit() && !busy && armed(b, 'もう一度押すとこの端末の内容で上書きします')) { d = A.saved(); transmit(remote.rev, d, A.sig(d), epoch).then(function (r) { if (r === 'ok') A.msg('この端末の内容をクラウドに保存しました。前の内容は履歴に残っています', true); }); }
  }

  window.addEventListener('online', function () { check(); });
  window.addEventListener('offline', function () { if (role && phase !== 'conflict') paint(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('storage', function (ev) { if (ev.key === ON && ev.newValue && A && !E) load(); });

  window.CloudSync = {
    start: function (core) { if (A || ACCOUNTS.indexOf(core.user()) < 0) return; A = core; user = A.user(); if (get(ON)) { phase = 'loading'; load(); } },   // 一度ログインした端末だけ、起動時につなぐ
    enabled: function (id) { return ACCOUNTS.indexOf(id) >= 0; },
    recheck: recheck,
    render: function (el) { el.onclick = click; el.dataset.phase = ''; paint(); },
    paint: paint, state: function () { return { phase: phase, conflict: conflict, rev: remote && remote.rev, role: role, busy: busy, meta: A && meta() }; }
  };
})();

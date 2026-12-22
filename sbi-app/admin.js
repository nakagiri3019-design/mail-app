// 架空銀行デモの管理画面（ホーム右下「メニュー」から開く）
// タブ：口座設定／入出金データ／デザイン／バックアップ
// ・保存先はこの端末の localStorage。accounts.json は書き換えない（変更した月だけを上書きとして持つ）
// ・DESIGN_DEFAULT が全端末共通の初期値
// ・実在する金融機関の名前は使えない（保存・復元・読み込みのすべてで拒否）。デモ表記は位置だけ選べ、非表示にはできない
(function () {
  'use strict';
  var DESIGN_KEY = 'corp-demo-design-v1', DATA_KEY = 'corp-demo-data-v1:', PREV_KEY = 'corp-demo-prev-v1:';
  var YEAR = 2026, MK = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  var DESIGN_DEFAULT = {
    bankName: 'ヴェルディア銀行', logoText: 'VERDIA', branchName: '法人営業部', branchNo: '001',
    notice: '【お知らせ】システムメンテナンスを予定しています', copyright: '© Verdia Bank (Demo)',
    logoShape: 'leaf', color: '#14584a', demoPos: 'head',
    sizeBalance: 100, sizeName: 100, sizeAmount: 100, hidden: []
  };
  var TEXT = [
    ['bankName', '銀行名', 20], ['logoText', 'ロゴの文字', 12], ['branchName', '支店名', 14],
    ['branchNo', '支店番号（数字3ケタ）', 3], ['notice', 'お知らせの文', 60], ['copyright', '画面下の著作権表示', 40]
  ];
  var SIZES = [['sizeBalance', '残高の文字'], ['sizeName', '明細の摘要'], ['sizeAmount', '明細の金額']];
  var SECT = [['notice', '銀行からのお知らせ'], ['loan', '借入の案内'], ['debit', 'デビット'], ['purpose', '目的別口座'], ['products', 'ご利用中の商品'], ['recent', '最近の入出金'], ['promo', '優遇プログラム'], ['links', 'お知らせ・一覧リンク'], ['help', 'メンテナンス・質問']];
  var POS = { head: 'タイトルの下（上部に固定）', section: '「デビット」の上', bottom: '画面の最下部', balance: '残高・見出しの横' };
  var KIND = [['', '自動'], ['green', '振込入金'], ['bout', '振込出金'], ['debit', 'デビット'], ['atm', 'ATM'], ['fee', '手数料'], ['point', 'ポイント']];
  var SHAPES = {
    leaf: ['葉', '<path d="M4 20C3 9 10 3 21 3c0 11-6 18-17 17zM4 20L14 10" />'],
    hex: ['六角', '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 8l4 2v4l-4 2-4-2v-4z"/>'],
    wave: ['波', '<path d="M2 9c4-5 6-5 10 0s6 5 10 0M2 16c4-5 6-5 10 0s6 5 10 0"/>'],
    ring: ['輪', '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>']
  };
  var REAL = ['sbi', 'smtb', 'docomo', 'ドコモ', '住信', 'neobank', 'ネオバンク', '三井', '三菱', 'ufj', 'mufg', 'smbc', 'みずほ', 'ミズホ', 'mizuho', 'りそな', 'リソナ', 'resona',
    'ゆうちょ', 'ユウチヨ', '郵便', '郵貯', 'jpbank', 'japanpost', '楽天', 'ラクテン', 'rakuten', 'paypay', 'ペイペイ', 'ソニー', 'sony', 'auじぶん', 'じぶん銀行', 'jibun', 'イオン', 'aeon', 'セブン銀行', 'sevenbank', 'ローソン', 'lawson',
    'gmo', 'あおぞら', 'アオゾラ', 'aozora', 'sbj', 'オリックス', 'orix', '大和', 'daiwa', 'みんなの銀行', 'uiバンク', '信用金庫', '信金', '信用組合', '信組', '農協', '農業協同', 'jaバンク', '労働金庫', 'ろうきん', '農林中央', '商工中金', '日本銀行', '埼玉', '横浜銀行', '千葉銀行', '福岡銀行', '静岡銀行', '京都銀行', '北洋', 'きらぼし', '東京スター', 'citi', 'hsbc', 'trunk', '新生', '北海道', '七十七', '常陽', '足利', '群馬', '武蔵野', '京葉', '八十二', '北陸', '北國', '十六', '百五', '滋賀', '南都', '紀陽', '池田泉州', '関西みらい', '山陰', '中国銀行', '広島', '山口', '阿波', '百十四', '伊予', '四国', '西日本シティ', '肥後', '鹿児島', '琉球', '沖縄', 'スルガ', '名古屋', '愛知', '第四', '岩手', '秋田', '山形', '東邦', '青森', 'みちのく'];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function num(s) { return parseInt(String(s).replace(/[+,]/g, ''), 10) || 0; }
  function yen(n) { return n.toLocaleString('en-US'); }
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function write(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function norm(s) { return String(s).normalize('NFKC').toLowerCase().replace(/[\s\-_・.,、。＊*]/g, ''); }

  // ---- 検証 ----
  function checkDesign(b) {
    var i, j, k;
    for (i = 0; i < TEXT.length; i++) {
      k = TEXT[i][0];
      if (typeof b[k] !== 'string' || !b[k].trim() || b[k].length > TEXT[i][2]) return TEXT[i][1] + 'を正しく入力してください';
      for (j = 0; j < REAL.length; j++) if (norm(b[k]).indexOf(norm(REAL[j])) >= 0) return TEXT[i][1] + 'に実在の金融機関名（' + REAL[j] + '）が含まれるため使えません';
    }
    if (!/^\d{3}$/.test(b.branchNo)) return '支店番号は数字3ケタで入力してください';
    if (!/^#[0-9a-f]{6}$/i.test(b.color)) return '色が正しくありません';
    if (!SHAPES.hasOwnProperty(b.logoShape) || !POS.hasOwnProperty(b.demoPos)) return '選択が正しくありません';
    for (i = 0; i < SIZES.length; i++) if (!(b[SIZES[i][0]] >= 70 && b[SIZES[i][0]] <= 130)) return '文字サイズが正しくありません';
    if (!Array.isArray(b.hidden)) return '表示設定が正しくありません';
    return '';
  }
  // 読み込んだ口座データを決まった形に組み直す。おかしければ null
  function cleanData(d) {
    if (!d || typeof d !== 'object') return null;
    var out = { info: null, months: {} }, ok = true;
    if (d.info) out.info = { name: String(d.info.name || '').slice(0, 40), kana: String(d.info.kana || '').slice(0, 40), no: String(d.info.no || '') };
    if (out.info && (!out.info.name || !/^\d{7}$/.test(out.info.no))) return null;
    Object.keys(d.months || {}).forEach(function (k) {
      var mi = MK.indexOf(k), rows = d.months[k], seen = false;
      if (mi < 0 || !Array.isArray(rows)) { ok = false; return; }
      out.months[k] = rows.map(function (r) {
        if (r && r.t === 'day' && /^\d{1,2}日$/.test(r.v)) { seen = true; return { t: 'day', v: r.v }; }
        if (!r || r.t !== 'tx' || !seen || !/^[+-][\d,]+$/.test(r.amt) || !/^-?[\d,]+$/.test(r.bal)) { ok = false; return null; }
        return row(String(r.name || '').slice(0, 60), KIND.some(function (x) { return x[0] === r.ic; }) ? r.ic : '', num(r.amt), num(r.bal));
      });
    });
    return ok ? out : null;
  }
  function row(name, ic, v, bal) {
    var r = { t: 'tx', name: name, amt: (v < 0 ? '-' : '+') + yen(Math.abs(v)), pos: v > 0, bal: yen(bal) };
    if (ic) r.ic = ic;
    if (ic === 'debit' || (!ic && name.indexOf('デビット') >= 0)) r.blue = true;
    return r;
  }

  // ---- 口座データ（元データ＋この端末の変更） ----
  var user = new URLSearchParams(location.search).get('user') || 'nakagiri';
  var base = null, data = null;
  function cfg(k, rows) {
    var i = 0, o = 0;
    rows.forEach(function (r) { if (r.t === 'tx') { var v = num(r.amt); if (v > 0) i += v; else o -= v; } });
    return { label: YEAR + '年' + (MK.indexOf(k) + 1) + '月', in: yen(i), out: yen(o), data: rows };
  }
  function overlay(id, account) {
    user = id; base = account;
    data = cleanData(read(DATA_KEY + id)) || { info: null, months: {} };
    var m = Object.assign({}, account.months);
    Object.keys(data.months).forEach(function (k) { m[k] = cfg(k, data.months[k]); });
    var info = Object.assign({}, account.info);
    info.no = String(info.accountNo || '').split('-').pop();
    if (data.info) Object.assign(info, data.info);
    // 支店は元データ（実在銀行の支店）を使わず、デザイン設定の値に置き換える
    info.branch = design.branchName + '（' + design.branchNo + '）' + info.no;
    info.accountNo = design.branchNo + '-' + info.no;
    return { info: info, months: m };
  }
  function current() { return overlay(user, base); }
  function commit(next) {
    if (!write(PREV_KEY + user, data) || !write(DATA_KEY + user, next)) return false;
    refresh(); return true;
  }
  function refresh() { apply(design); initPage(); }
  // 全取引を古い順に並べる
  function flat() {
    var m = current().months, L = [];
    MK.forEach(function (k, mi) {
      var day = 0, a = [];
      if (!m[k]) return;
      m[k].data.forEach(function (r) {
        if (r.t === 'day') day = parseInt(r.v, 10);
        else if (r.t === 'tx') a.push({ m: mi, d: day, name: r.name, ic: r.ic || '', v: num(r.amt), bal: num(r.bal) });
      });
      L = L.concat(a.reverse());
    });
    return L;
  }
  // 並びを保存。from より後の残高を delta だけずらし、触った月以降を上書きとして持つ
  function saveList(L, months) {
    var bad = L.filter(function (x) { return x.bal < 0; })[0];
    if (bad) return 'この内容だと ' + (bad.m + 1) + '月' + bad.d + '日の残高がマイナス（' + yen(bad.bal) + '円）になるため保存できません';
    var next = clone(data);
    months.forEach(function (mi) {
      var rows = [], day = -1;
      L.filter(function (x) { return x.m === mi; }).reverse().forEach(function (x) {
        if (x.d !== day) { day = x.d; rows.push({ t: 'day', v: day + '日' }); }
        rows.push(row(x.name, x.ic, x.v, x.bal));
      });
      next.months[MK[mi]] = rows;
    });
    return commit(next) ? '' : 'この端末に保存できませんでした';
  }
  function touched(L, from) {   // from 月と、それより後でデータのある月
    var s = {}; s[from] = 1;
    L.forEach(function (x) { if (x.m > from) s[x.m] = 1; });
    return Object.keys(s).map(Number);
  }
  function removeAt(L, i) { var v = L[i].v; L.splice(i, 1); for (; i < L.length; i++) L[i].bal -= v; }
  function insert(L, t, newest) {
    var i = 0, prev;
    while (i < L.length && (L[i].m * 100 + L[i].d < t.m * 100 + t.d || (newest && L[i].m === t.m && L[i].d === t.d))) i++;
    prev = i > 0 ? L[i - 1].bal : (L.length ? L[0].bal - L[0].v : 0);
    t.bal = prev + t.v; L.splice(i, 0, t);
    for (i++; i < L.length; i++) L[i].bal += t.v;
  }

  // ---- デザインの反映 ----
  function svg(shape, size) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' + SHAPES[shape][1] + '</svg>';
  }
  function loadDesign() {
    var b = Object.assign({}, clone(DESIGN_DEFAULT), read(DESIGN_KEY) || {});
    return checkDesign(b) ? clone(DESIGN_DEFAULT) : b;
  }
  var design = loadDesign(), draft = clone(design);
  function apply(b) {
    var st = document.documentElement.style;
    st.setProperty('--brand', b.color);
    st.setProperty('--sz-bal', b.sizeBalance / 100); st.setProperty('--sz-name', b.sizeName / 100); st.setProperty('--sz-amt', b.sizeAmount / 100);
    document.body.setAttribute('data-demo', b.demoPos);
    document.querySelectorAll('[data-brand]').forEach(function (el) { el.textContent = b[el.getAttribute('data-brand')]; });
    document.querySelectorAll('[data-brand-logo]').forEach(function (el) { el.innerHTML = svg(b.logoShape, el.getAttribute('data-brand-logo')); });
    document.querySelectorAll('[data-sect]').forEach(function (el) { el.classList.toggle('sect-off', b.hidden.indexOf(el.getAttribute('data-sect')) >= 0); });
  }

  // ---- 管理画面 ----
  var tab = 'account', month = null, editing = null, wait = null;
  function msg(t, ok) { var e = $('adm-msg'); e.textContent = t || ''; e.className = ok ? 'ok' : 'ng'; }
  function armed(btn, text) {   // 取り消しにくい操作は2回押しで実行
    if (wait === btn) { wait = null; return true; }
    wait = btn; var o = btn.textContent; btn.textContent = text;
    setTimeout(function () { if (wait === btn) wait = null; if (btn.isConnected) btn.textContent = o; }, 4000);
    return false;
  }
  function input(id, label, val, attr) { return '<label class="f">' + label + '<input id="' + id + '" value="' + esc(val) + '" ' + (attr || '') + '></label>'; }
  function show(t) {
    tab = t; editing = null; wait = null; msg('');
    document.querySelectorAll('.adm-tabs button').forEach(function (b) { b.classList.toggle('on', b.value === t); });
    ({ account: vAccount, tx: vTx, design: vDesign, backup: vBackup })[t]();
    window.scrollTo(0, 0);
  }

  function vAccount() {
    var c = current(), L = flat(), bal = L.length ? L[L.length - 1].bal : 0;
    $('adm-body').innerHTML = '<div class="adm-sec"><h3>口座設定</h3>'
      + input('a-name', '口座名義', c.info.name, 'maxlength="40"') + input('a-kana', '口座名義（カナ）', c.info.kana, 'maxlength="40"')
      + input('a-no', '口座番号（数字7ケタ）', c.info.no, 'maxlength="7" inputmode="numeric"')
      + '<p>銀行名・支店名は「デザイン」で変更します。</p><button class="adm-btn" id="a-save">口座設定を保存</button></div>'
      + '<div class="adm-sec"><h3>現在残高</h3>' + input('a-bal', '現在残高（円）', yen(bal), 'inputmode="numeric"')
      + '<p>変更すると、差額の分だけ全期間の残高がずれます。入出金の金額は変わりません。</p><button class="adm-btn sub" id="a-balsave">残高を変更</button></div>';
    $('a-save').onclick = function () {
      var i = { name: $('a-name').value.trim(), kana: $('a-kana').value.trim(), no: $('a-no').value.normalize('NFKC').trim() };
      if (!i.name || !i.kana) return msg('口座名義とカナを入力してください');
      if (!/^\d{7}$/.test(i.no)) return msg('口座番号は数字7ケタで入力してください');
      var n = clone(data); n.info = i;
      commit(n) ? msg('保存しました', true) : msg('この端末に保存できませんでした');
    };
    $('a-balsave').onclick = function () {
      var s = $('a-bal').value.normalize('NFKC').replace(/[,円\s]/g, '');
      if (!/^\d{1,12}$/.test(s)) return msg('残高は数字で入力してください');
      if (!L.length) return msg('取引がないため、先に入出金データを追加してください');
      var L2 = flat(), df = Number(s) - L2[L2.length - 1].bal;
      L2.forEach(function (x) { x.bal += df; });
      var e = saveList(L2, touched(L2, L2[0].m));
      if (e) return msg(e);
      vAccount(); msg('残高を変更しました', true);
    };
  }

  function vTx() {
    var L = flat(), c = current();
    if (month === null) month = L.length ? L[L.length - 1].m : 11;
    var h = '<div class="adm-sec"><h3>入出金データ</h3><label class="f">表示する月<select id="t-month">'
      + MK.map(function (k, i) { return '<option value="' + i + '"' + (i === month ? ' selected' : '') + '>' + YEAR + '年' + (i + 1) + '月（' + L.filter(function (x) { return x.m === i; }).length + '件）</option>'; }).join('')
      + '</select></label><button class="adm-btn" id="t-add">＋ 取引を追加</button></div><div id="t-form"></div><div class="adm-sec list">';
    var any = false;
    for (var i = L.length - 1; i >= 0; i--) if (L[i].m === month) {
      any = true;
      h += '<div class="t-row"><div class="a"><b>' + L[i].d + '日</b> ' + esc(L[i].name) + '</div><div class="b"><span class="' + (L[i].v > 0 ? 'in' : '') + '">' + (L[i].v > 0 ? '+' : '-') + yen(Math.abs(L[i].v)) + '円</span><small>残高 ' + yen(L[i].bal) + '円</small></div>'
        + '<div class="c"><button data-act="edit" data-i="' + i + '">編集</button><button data-act="copy" data-i="' + i + '">コピー</button><button data-act="del" data-i="' + i + '">削除</button></div></div>';
    }
    if (!any) h += '<p>この月の取引はありません。</p>';
    $('adm-body').innerHTML = h + '</div>';
    $('t-month').onchange = function () { month = Number(this.value); msg(''); vTx(); };
    $('t-add').onclick = function () { form(null, null); };
    document.querySelectorAll('.t-row button').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.i), x = L[i];
        if (b.dataset.act !== 'del') return form(b.dataset.act === 'edit' ? i : null, x);
        if (!armed(b, '本当に削除')) return;
        var L2 = flat(); removeAt(L2, i);
        var e = saveList(L2, touched(L2, x.m));
        if (e) return msg(e);
        vTx(); msg('削除しました', true);
      };
    });
  }
  function form(idx, x) {
    editing = idx; msg('');
    var last = new Date(YEAR, month + 1, 0).getDate(), today = new Date();
    var day = x ? x.d : (today.getFullYear() === YEAR && today.getMonth() === month ? today.getDate() : last);
    var p = function (n) { return String(n).padStart(2, '0'); };
    $('t-form').innerHTML = '<div class="adm-sec"><h3>' + (idx === null ? '取引を追加' : '取引を編集') + '</h3>'
      + input('f-date', '日付', YEAR + '-' + p((x ? x.m : month) + 1) + '-' + p(day), 'type="date" min="' + YEAR + '-01-01" max="' + YEAR + '-12-31"')
      + '<div class="two"><label class="r"><input type="radio" name="f-io" value="1"' + (x && x.v > 0 ? ' checked' : '') + '>入金</label><label class="r"><input type="radio" name="f-io" value="-1"' + (!x || x.v < 0 ? ' checked' : '') + '>出金</label></div>'
      + input('f-name', '摘要', x ? x.name : '', 'maxlength="60"') + input('f-amt', '金額（円）', x ? yen(Math.abs(x.v)) : '', 'inputmode="numeric"')
      + '<label class="f">アイコン<select id="f-ic">' + KIND.map(function (k) { return '<option value="' + k[0] + '"' + (x && x.ic === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select></label>'
      + '<label class="f">同じ日の中での位置<select id="f-pos">' + (idx === null ? '' : '<option value="keep">変えない</option>') + '<option value="new">一番新しい（上）</option><option value="old">一番古い（下）</option></select></label>'
      + '<button class="adm-btn" id="f-save">' + (idx === null ? '追加' : '変更を保存') + '</button><button class="adm-btn sub" id="f-cancel">キャンセル</button></div>';
    $('t-form').scrollIntoView({ block: 'center' });
    $('f-cancel').onclick = function () { $('t-form').innerHTML = ''; msg(''); };
    $('f-save').onclick = saveForm;
  }
  function saveForm() {
    var dt = $('f-date').value.match(/^(\d{4})-(\d\d)-(\d\d)$/), name = $('f-name').value.trim();
    var amt = $('f-amt').value.normalize('NFKC').replace(/[,円\s]/g, '');
    if (!dt || Number(dt[1]) !== YEAR) return msg('日付は' + YEAR + '年の中で選んでください');
    if (!name) return msg('摘要を入力してください');
    if (!/^\d{1,12}$/.test(amt) || !Number(amt)) return msg('金額は1円以上の数字で入力してください');
    var t = { m: Number(dt[2]) - 1, d: Number(dt[3]), name: name, ic: $('f-ic').value, v: Number(amt) * Number(document.querySelector('input[name="f-io"]:checked').value) };
    var L = flat(), pos = $('f-pos').value, from = t.m, o = editing === null ? null : L[editing];
    if (o) from = Math.min(from, o.m);
    if (o && pos === 'keep' && o.m === t.m && o.d === t.d) {
      for (var i = editing, df = t.v - o.v; i < L.length; i++) L[i].bal += df;
      o.name = t.name; o.ic = t.ic; o.v = t.v;
    } else {
      if (o) removeAt(L, editing);
      insert(L, t, pos !== 'old');
    }
    var e = saveList(L, touched(L, from));
    if (e) return msg(e);
    var was = editing; month = t.m; vTx(); msg(was === null ? '追加しました' : '変更しました', true);
  }

  function vDesign() {
    var b = draft;
    $('adm-body').innerHTML = '<div id="adm-pv"><div class="l"><span id="adm-pv-logo"></span><span id="adm-pv-text"></span></div><div id="adm-pv-name"></div></div>'
      + '<div class="adm-sec"><h3>文言</h3>' + TEXT.map(function (f) { return input('d-' + f[0], f[1], b[f[0]], 'maxlength="' + f[2] + '"'); }).join('') + '<p>実在する金融機関の名前は使えません。</p></div>'
      + '<div class="adm-sec"><h3>ロゴの形と色</h3><div id="adm-shapes">' + Object.keys(SHAPES).map(function (k) { return '<button type="button" value="' + k + '">' + svg(k, 26) + SHAPES[k][0] + '</button>'; }).join('') + '</div><label>テーマ色<input type="color" id="adm-color" value="' + b.color + '"></label></div>'
      + '<div class="adm-sec"><h3>文字サイズ</h3>' + SIZES.map(function (s) { return '<label class="f">' + s[1] + ' <b id="v-' + s[0] + '">' + b[s[0]] + '%</b><input type="range" min="70" max="130" step="5" id="d-' + s[0] + '" value="' + b[s[0]] + '"></label>'; }).join('') + '</div>'
      + '<div class="adm-sec"><h3>表示する項目</h3>' + SECT.map(function (s) { return '<label class="r"><input type="checkbox" value="' + s[0] + '"' + (b.hidden.indexOf(s[0]) < 0 ? ' checked' : '') + '>' + s[1] + '</label>'; }).join('') + '</div>'
      + '<div class="adm-sec"><h3>デモ表記の位置（ホーム）</h3><p>入出金明細では、画面下の注意書きの上に表示します。</p>' + Object.keys(POS).map(function (k) { return '<label class="r"><input type="radio" name="d-pos" value="' + k + '"' + (k === b.demoPos ? ' checked' : '') + '>' + POS[k] + '</label>'; }).join('') + '</div>'
      + '<button class="adm-btn sub" id="d-prev">プレビュー</button><button class="adm-btn" id="d-save">デザインを保存</button><button class="adm-btn sub" id="d-reset">初期値に戻す</button>';
    function pv() {
      msg('');
      $('adm-pv').style.background = b.color; $('adm-pv-logo').innerHTML = svg(b.logoShape, 26);
      $('adm-pv-text').textContent = b.logoText; $('adm-pv-name').textContent = b.bankName;
      document.querySelectorAll('#adm-shapes button').forEach(function (x) { x.classList.toggle('on', x.value === b.logoShape); });
    }
    TEXT.forEach(function (f) { $('d-' + f[0]).oninput = function () { b[f[0]] = this.value; pv(); }; });
    SIZES.forEach(function (s) { $('d-' + s[0]).oninput = function () { b[s[0]] = Number(this.value); $('v-' + s[0]).textContent = this.value + '%'; }; });
    $('adm-color').oninput = function () { b.color = this.value; pv(); };
    document.querySelectorAll('#adm-shapes button').forEach(function (x) { x.onclick = function () { b.logoShape = x.value; pv(); }; });
    document.querySelectorAll('#adm-body input[type=checkbox]').forEach(function (x) { x.onchange = function () { b.hidden = b.hidden.filter(function (k) { return k !== x.value; }); if (!x.checked) b.hidden.push(x.value); }; });
    document.querySelectorAll('input[name="d-pos"]').forEach(function (r) { r.onchange = function () { b.demoPos = r.value; }; });
    $('d-prev').onclick = function () { var e = checkDesign(b); if (e) return msg(e); apply(b); $('adm-pvbar').classList.add('show'); showScreen('screen-home'); };
    $('d-save').onclick = saveDesign;
    $('d-reset').onclick = function () { draft = clone(DESIGN_DEFAULT); vDesign(); msg('初期値を入れました。「デザインを保存」で反映されます', true); };
    pv();
  }
  function saveDesign() {
    TEXT.forEach(function (f) { draft[f[0]] = draft[f[0]].trim(); });
    var e = checkDesign(draft);
    if (e) { msg(e); return false; }
    if (!write(DESIGN_KEY, draft)) { msg('この端末に保存できませんでした'); return false; }
    design = clone(draft); refresh(); msg('デザインを保存しました', true); return true;
  }

  function vBackup() {
    $('adm-body').innerHTML = '<div class="adm-sec"><h3>バックアップ</h3><p>この口座の変更内容とデザインを、1つのファイルに書き出します。</p><button class="adm-btn" id="b-out">ファイルに書き出す</button></div>'
      + '<div class="adm-sec"><h3>復元</h3><label class="f">バックアップファイル<input type="file" id="b-file" accept=".json,application/json"></label><div id="b-conf"></div></div>'
      + '<div class="adm-sec"><h3>元に戻す</h3><button class="adm-btn sub" id="b-prev">口座データを1つ前に戻す</button><button class="adm-btn sub" id="b-reset">この口座を初期状態に戻す</button><p>初期状態に戻すと、この端末で変えた口座設定と入出金データが消えます。デザインは変わりません。</p></div>';
    $('b-out').onclick = function () {
      var a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify({ format: 'corp-demo-backup', version: 1, user: user, savedAt: new Date().toISOString(), data: data, design: design }, null, 2)], { type: 'application/json' }));
      a.href = u; a.download = 'corp-demo-backup-' + user + '.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 1000); msg('書き出しました', true);
    };
    $('b-file').onchange = function () {
      var f = this.files[0]; $('b-conf').innerHTML = ''; msg('');
      if (f) f.text().then(function (t) { confirmRestore(t); });
    };
    $('b-prev').onclick = function () {
      var p = cleanData(read(PREV_KEY + user));
      if (!p) return msg('戻せるデータがありません');
      commit(p) ? msg('1つ前に戻しました', true) : msg('この端末に保存できませんでした');
    };
    $('b-reset').onclick = function () { if (armed(this, 'もう一度押すと初期状態に戻します')) { commit({ info: null, months: {} }); vBackup(); msg('初期状態に戻しました', true); } };
  }
  function confirmRestore(t) {
    var j, d, g, e;
    try { j = JSON.parse(t); } catch (x) { return msg('ファイルを読み取れませんでした'); }
    if (!j || j.format !== 'corp-demo-backup') return msg('この管理画面のバックアップではありません');
    if (j.user !== user) return msg('別の口座（' + j.user + '）のバックアップです');
    d = cleanData(j.data); g = Object.assign({}, clone(DESIGN_DEFAULT), j.design || {}); e = checkDesign(g);
    if (!d) return msg('口座データの形式が正しくありません');
    if (e) return msg(e);
    $('b-conf').innerHTML = '<p>' + esc(String(j.savedAt).slice(0, 10)) + ' のバックアップです。今の口座データとデザインを置き換えます。</p><button class="adm-btn" id="b-do">復元する</button>';
    $('b-do').onclick = function () {
      if (!write(DESIGN_KEY, g)) return msg('この端末に保存できませんでした');
      design = g; draft = clone(g);
      if (!commit(d)) return msg('口座データを保存できませんでした');
      vBackup(); msg('復元しました', true);
    };
  }

  document.querySelectorAll('.adm-tabs button').forEach(function (b) { b.onclick = function () { show(b.value); }; });
  $('pv-back').onclick = function () { $('adm-pvbar').classList.remove('show'); apply(design); showScreen('screen-admin'); };
  $('pv-save').onclick = function () { $('adm-pvbar').classList.remove('show'); showScreen('screen-admin'); saveDesign(); };
  window.Admin = {
    overlay: overlay, esc: esc,
    open: function () { if (!base || $('adm-pvbar').classList.contains('show')) return; draft = clone(design); showScreen('screen-admin'); show(tab); }
  };
  apply(design);
})();

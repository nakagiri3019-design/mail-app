// デモ管理画面（ホーム右下「メニュー」から開く）
// ・元データ（accounts.json・index.html の1〜5月）は書き換えない。元と違う月・項目だけを、口座ごとにこの端末の localStorage に持つ
// ・例外は「公開版に反映」（手元の localhost だけ）。admin_server.py が保存済みの変更を accounts.json に書き込み、push する
// ・編集はまず下書きに入り、「保存して反映」を押すまで画面には出ない（プレビューで確認できる）
// ・銀行名・支店名は架空のものだけ登録できる（検査は bankcheck.js）。名義にも実在する金融機関名は新しく登録できない。摘要は相手先の記録なので、実在する金融機関名を含めて登録できる
// ・ロゴ・画像・デモ表記には編集項目を作らない
// ・外から来たデータ（復元・クラウド受信）は必ず accept を通す。保存も同じ検査（reject）を通る
// ・月のキーは 2026年＝jan〜dec、2027年以降＝y2027m01 の形
(function () {
  'use strict';
  var SAVE = 'sbi-demo-data-v1:', DRAFT = 'sbi-demo-draft-v1:', PREV = 'sbi-demo-prev-v1:', KEEP = 'sbi-demo-keep-v1:', FORMAT = 'sbi-demo-backup';
  var MK = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], Y0 = 2026, Y1 = 2099;
  var HOME = [['fee', '今月の振込手数料（円）'], ['point', 'ポイント'], ['mail', '未読メールの数'], ['debitMonth', 'デビットご利用の月（1〜12）'],
    ['debitAmt', 'デビットのご利用額（円）'], ['azukari', '目的別口座：預り金（円）'], ['sashi', '目的別口座：差押口座（円）']];
  var KIND = [['', '自動（摘要から判断）'], ['green', '振込入金'], ['bout', '振込出金'], ['debit', 'デビット'], ['atm', 'ATM'], ['fee', '手数料'], ['point', 'ポイント・利息']];

  if (!window.CloudSync) window.CloudSync = { start: function () {}, recheck: function () {}, render: function () {}, enabled: function () { return false; } };   // 同期の部品がなくても管理画面は動く

  // ---- 小道具 ----
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function num(s) { return Number(String(s).replace(/[+,]/g, '')) || 0; }
  function yen(n) { return n.toLocaleString('en-US'); }
  function p2(n) { return String(n).padStart(2, '0'); }
  function digits(s) { return String(s).normalize('NFKC').replace(/[,円\s]/g, ''); }
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function write(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }

  // ---- 月のキー。ym は「年×12＋月（0〜11）」の通し番号 ----
  function keyOf(ym) { var y = Math.floor(ym / 12), m = ym % 12; return y === Y0 ? MK[m] : 'y' + y + 'm' + p2(m + 1); }
  function ymOf(k) {
    var i = MK.indexOf(k), r;
    if (i >= 0) return Y0 * 12 + i;
    r = /^y(20\d\d)m(0[1-9]|1[0-2])$/.exec(k);
    return r && Number(r[1]) > Y0 ? Number(r[1]) * 12 + Number(r[2]) - 1 : null;
  }
  function label(ym) { return Math.floor(ym / 12) + '年' + (ym % 12 + 1) + '月'; }
  function byYm(a, b) { return ymOf(a) - ymOf(b); }

  // ---- 口座の状態 ----
  var user = null, base = null, homeBase = null, bankBase = null, codeBase = null, html0 = null;   // 元データ（html0 は index.html に書かれた初期値）
  var CODE0 = { bank: '9999', branch: '001' };   // 銀行コード・支店番号の初期値
  var saved = null, draft = null, preview = false;
  function empty() { return { rev: 0, info: null, bank: null, code: null, home: null, months: {}, baseSig: '', savedAt: '' }; }
  function isEdited(d) { return !!(d.info || d.bank || d.code || d.home || Object.keys(d.months).length); }
  function body(d) { return JSON.stringify([d.info, d.bank, d.home, Object.keys(d.months).sort(byYm).map(function (k) { return [k, d.months[k]]; })].concat(d.code ? [d.code] : [])); }
  function dirty() { return !!draft && body(draft) !== body(saved); }
  // 内容の指紋（版や保存日時は含まない）。項目の並び順をそろえてから計算する
  function sig(d) { var s = body(shape(d) || d); return s.length + '-' + hash(s) + '-' + hash(s.split('').reverse().join('') + '#'); }
  function baseSig() { return hash(JSON.stringify([base.info, Object.keys(base.months).sort(byYm).map(function (k) { return [k, base.months[k].data]; })])); }
  function baseInfo() { return { name: base.info.name, kana: base.info.kana, no: String(base.info.accountNo).split('-').pop() }; }

  // 月ごとの行 → 古い順の取引一覧（raw は元の行。触らない項目をそのまま残すため）
  function flat(d) {
    var keys = Object.keys(base.months), L = [];
    Object.keys(d.months).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    keys.sort(byYm).forEach(function (k) {
      var day = 0, a = [];
      (d.months[k] || base.months[k].data).forEach(function (r) {
        if (r.t === 'day') day = parseInt(r.v, 10);
        else if (r.t === 'tx') a.push({ ym: ymOf(k), d: day, v: num(r.amt), bal: num(r.bal), raw: r });
      });
      L = L.concat(a.reverse());
    });
    return L;
  }
  // 最初の取引の前の残高から、すべての残高を計算し直す
  function opening(L) { return L.length ? L[0].bal - L[0].v : 0; }
  function recalc(L, open) { L.forEach(function (x) { open += x.v; x.bal = open; }); return L; }
  function rowsOf(L) {
    var by = {};
    L.forEach(function (x) { var k = keyOf(x.ym); (by[k] = by[k] || []).push(x); });
    Object.keys(by).forEach(function (k) {
      var rows = [], day = -1;
      by[k].slice().reverse().forEach(function (x) {
        if (x.d !== day) { day = x.d; rows.push({ t: 'day', v: day + '日' }); }
        rows.push(Object.assign({}, x.raw, { bal: yen(x.bal) }));
      });
      by[k] = rows;
    });
    return by;
  }
  function monthCfg(ym, rows) {
    var i = 0, o = 0;
    rows.forEach(function (r) { if (r.t === 'tx') { var v = num(r.amt); if (v > 0) i += v; else o -= v; } });
    return { label: label(ym), in: yen(i), out: yen(o), data: rows };
  }
  function newRow(name, ic, v) {
    var r = { t: 'tx' };
    if (ic) r.ic = ic;
    r.name = name;
    if (ic === 'debit' || (!ic && name.indexOf('デビット') >= 0)) r.blue = true;
    r.amt = (v < 0 ? '-' : '+') + yen(Math.abs(v)); r.pos = v > 0; r.bal = '0';
    return r;
  }

  // 保存済みのデータを読む。銀行名・支店名が検査に通らないときは、その部分だけ使わない（番号も同じ）
  function load() {
    var d = shape(read(SAVE + user)) || empty();
    if (d.bank && BankCheck.check(d.bank)) d.bank = null;
    if (d.code && BankCheck.code(d.code)) d.code = null;
    return d;
  }
  // 元データの銀行名・番号・ホームの表示。「公開版に反映」した口座は accounts.json の pub の値を使う（検査に通るものだけ）
  function setBase() {
    if (!html0) {
      html0 = { home: {}, bank: { name: $('info-bank').textContent, branch: document.querySelector('[data-branch]').textContent } };
      document.querySelectorAll('[data-home]').forEach(function (e) { html0.home[e.getAttribute('data-home')] = e.textContent; });
    }
    var p = base.pub || {}, d = shape({ bank: p.bank, code: p.code, home: p.home }) || empty();
    bankBase = d.bank && !BankCheck.check(d.bank) ? d.bank : html0.bank;
    codeBase = d.code && !BankCheck.code(d.code) ? d.code : CODE0;
    homeBase = Object.assign({}, html0.home, d.home || {});
  }
  // この端末の保存より後に「公開版に反映」されていたら、控えに残して公開された内容に切り替える（クラウド同期中の端末は同期に任せる）
  function adopt() {
    var on; try { on = localStorage.getItem('sbi-demo-cloud-on'); } catch (e) { return; }
    if (on || !base.pub || !isEdited(saved) || !(String(base.pub.at) > saved.savedAt)) return;
    if (!backup('公開版に反映された内容に切り替える前', saved)) return;
    var n = empty(); n.rev = saved.rev + 1; n.savedAt = base.pub.at; n.baseSig = baseSig();
    if (write(SAVE + user, n)) saved = n;
  }
  // 画面に出す口座データ（元データ＋保存した変更。プレビュー中は下書き）
  function view(id, account) {
    if (user !== id || base !== account) {
      user = id; base = account; draft = null; preview = false;
      setBase();
      saved = load();
      adopt();
      setTimeout(function () { CloudSync.start(core); }, 0);
    }
    var d = preview ? draft : saved, h = Object.assign({}, homeBase, d.home || {});
    document.querySelectorAll('[data-home]').forEach(function (e) {
      var k = e.getAttribute('data-home');
      e.textContent = h[k];
      if (k === 'mail') e.style.display = h[k] === '0' ? 'none' : '';
    });
    var bk = d.bank || bankBase;
    $('info-bank').textContent = bk.name;
    document.querySelector('[data-branch]').textContent = bk.branch;
    $('info-bankcode').textContent = (d.code || codeBase).bank;
    return isEdited(d) ? merged(d) : account;      // 未編集なら元データをそのまま使う
  }
  function merged(d) {
    var account = base, out = { info: Object.assign({}, account.info), months: Object.assign({}, account.months) };
    if (d.info) { out.info.name = d.info.name; out.info.kana = d.info.kana; out.info.accountNo = '001-' + d.info.no; }
    if (d.code) out.info.branchNo = d.code.branch;
    if (Object.keys(d.months).length) {
      var L = flat(d), rows = rowsOf(recalc(L, opening(L))), ks, i, k;
      ks = Object.keys(account.months).concat(Object.keys(rows)).map(ymOf);
      for (i = Math.min.apply(null, ks); i <= Math.max.apply(null, ks); i++) { k = keyOf(i); out.months[k] = monthCfg(i, rows[k] || []); }   // 間の月も空で埋める
    }
    return out;
  }
  function refresh() { initPage(); }

  // ---- 検査 ----
  // 読み込んだデータを決まった形に組み直す。形がおかしければ null
  function shape(d) {
    if (!d || typeof d !== 'object') return null;
    var o = empty(), ok = true;
    // 知らない項目（ロゴ・画像など）が入ったデータは受け付けない
    if (Object.keys(d).some(function (k) { return !o.hasOwnProperty(k); })) return null;
    o.rev = Number(d.rev) || 0; o.baseSig = String(d.baseSig || ''); o.savedAt = String(d.savedAt || '');
    if (d.info) {
      o.info = { name: String(d.info.name || '').slice(0, 40), kana: String(d.info.kana || '').slice(0, 40), no: String(d.info.no || '') };
      if (!o.info.name || !o.info.kana || !/^\d{7}$/.test(o.info.no)) return null;
    }
    if (d.bank) {
      if (typeof d.bank.name !== 'string' || typeof d.bank.branch !== 'string') return null;
      o.bank = { name: d.bank.name, branch: d.bank.branch };
    }
    if (d.code) {
      if (typeof d.code.bank !== 'string' || typeof d.code.branch !== 'string') return null;
      o.code = { bank: d.code.bank, branch: d.code.branch };
    }
    if (d.home) {
      o.home = {};
      HOME.forEach(function (f) {
        var v = d.home[f[0]];
        if (v === undefined) return;
        if (!/^\d{1,3}(,\d{3}){0,3}$/.test(v) || (f[0] === 'debitMonth' && !(num(v) >= 1 && num(v) <= 12))) ok = false;
        o.home[f[0]] = String(v);
      });
      if (!Object.keys(o.home).length) o.home = null;
    }
    Object.keys(d.months || {}).forEach(function (k) {
      var ym = ymOf(k), rows = d.months[k], last = 0;
      if (ym === null || !Array.isArray(rows)) { ok = false; return; }
      var max = new Date(Math.floor(ym / 12), ym % 12 + 1, 0).getDate(), cur = 99;
      o.months[k] = rows.map(function (r) {
        if (r && r.t === 'day' && /^\d{1,2}日$/.test(r.v)) {
          var n = parseInt(r.v, 10);
          if (n < 1 || n > max || n >= cur) ok = false;
          cur = last = n; return { t: 'day', v: r.v };
        }
        if (!r || r.t !== 'tx' || !last || typeof r.name !== 'string' || !r.name.trim() || r.name.length > 60
          || !/^[+-]\d{1,3}(,\d{3}){0,3}$/.test(r.amt) || !num(r.amt) || !/^-?\d{1,3}(,\d{3}){0,4}$/.test(r.bal)
          || (r.ic !== undefined && !KIND.some(function (x) { return x[0] && x[0] === r.ic; }))) { ok = false; return null; }
        var t = { t: 'tx' };
        if (r.ic) t.ic = r.ic;
        t.name = r.name;
        if (r.blue === true) t.blue = true;
        t.amt = r.amt;
        if (typeof r.pos === 'boolean') t.pos = num(r.amt) > 0;
        t.bal = r.bal;
        return t;
      });
    });
    return ok ? o : null;
  }
  // 保存・復元してよい内容か。だめなら理由を返す
  function reject(d) {
    var b = baseInfo(), L = flat(d), i, k, w, own = d.bank ? d.bank.name : '';
    if (d.bank && (w = BankCheck.check(d.bank))) return w;
    if (d.code && (w = BankCheck.code(d.code))) return w;
    if (d.info) for (i = 0; i < 2; i++) {
      k = ['name', 'kana'][i]; w = d.info[k] !== b[k] && BankCheck.text(d.info[k], own);
      if (w) return '名義に実在する金融機関名（' + w + '）が含まれるため登録できません';
    }
    recalc(L, opening(L));
    for (i = 0; i < L.length; i++) if (L[i].bal < 0) return label(L[i].ym) + L[i].d + '日の残高がマイナス（' + yen(L[i].bal) + '円）になるため登録できません';
    if (L.length > 5000) return '取引が5,000件を超えるため登録できません';
    return '';
  }

  // 外から来たデータの入口（JSON復元・クラウド受信で共通）。使えるなら data、だめなら error を返す
  function accept(raw) {
    var d = shape(raw), e = d ? reject(d) : 'データの内容が正しくないため取り込めません';
    return e ? { error: e } : { data: d };
  }

  // ---- 下書き ----
  function setDraft(next) {
    var e = reject(next);
    if (e) return e;
    draft = next;
    if (!write(DRAFT + user, dirty() ? draft : null)) return 'この端末に下書きを保存できませんでした';
    bar(); return '';
  }
  // 取引一覧から、元データと違う月だけを下書きに入れる
  // 項目の並び順の違いは無視して、同じ行かどうかを見る
  function same(p, q) { var f = function (r) { return r.t === 'day' ? r.v : [r.ic || '', r.name, !!r.blue, r.amt, !!r.pos, r.bal]; }; return JSON.stringify(p.map(f)) === JSON.stringify(q.map(f)); }
  function setList(L, open) {
    var next = clone(draft), rows = rowsOf(recalc(L, open));
    next.months = {};
    Object.keys(base.months).concat(Object.keys(rows)).forEach(function (k) {
      var r = rows[k] || [], b = base.months[k] ? base.months[k].data : [];
      if (!same(r, b)) next.months[k] = r;
    });
    return setDraft(next);
  }
  function save() {
    var now = load(), next, e;
    if (now.rev !== draft.rev) return 'ほかのタブで先に保存されています。「破棄」を押すと、最新の内容から編集し直せます';
    if ((e = reject(draft))) return e;
    next = clone(draft); next.rev++; next.baseSig = baseSig(); next.savedAt = new Date().toISOString();
    if (!shape(next)) return '読み直せない内容が含まれているため、保存を中止しました';
    if (!write(PREV + user, now) || !write(SAVE + user, next)) return 'この端末に保存できませんでした';
    write(DRAFT + user, null);
    saved = next; draft = clone(next); preview = false; refresh(); bar();
    CloudSync.recheck();
    return '';
  }

  // ---- 控え（クラウドの内容に置き換える前の状態など。新しい順に5件） ----
  function keeps() { var k = read(KEEP + user); return Array.isArray(k) ? k : []; }
  function backup(reason, d) {
    var k = keeps();
    if (k[0] && sig(k[0].data) === sig(d)) return true;
    k.unshift({ at: new Date().toISOString(), reason: reason, data: d });
    return write(KEEP + user, k.slice(0, 5));
  }
  function toDraft(d, t) { d = clone(d); d.rev = saved.rev; done(setDraft(d), t + '。確認して「保存して反映」を押してください'); }
  // 編集の途中か（途中の間は、クラウドの新しい内容を画面に反映しない）
  function editing() {
    if (preview) return true;
    if ($('screen-admin').style.display !== 'block') return false;
    if (dirty() || ($('t-form') && $('t-form').innerHTML)) return true;
    return [].some.call(document.querySelectorAll('#adm-body .adm-sec:not(#cloud-box) input:not([type=file])'), function (e) { return e.value !== e.defaultValue; });
  }
  // クラウドの内容をこの端末に保存して表示する（d は accept を通ったもの）
  function applyRemote(d) {
    var now = load(), next = clone(d), old = draft && dirty() ? draft : shape(read(DRAFT + user));
    if (old && body(old) !== body(now) && !backup('クラウドの内容を反映する前の下書き', old)) return false;
    next.rev = now.rev + 1;
    if (!write(PREV + user, now) || !write(SAVE + user, next)) return false;
    write(DRAFT + user, null);
    saved = next; draft = null; refresh();
    if ($('screen-admin').style.display === 'block') { draft = clone(saved); show(tab); }
    return true;
  }
  var core = {
    user: function () { return user; }, saved: load, isEdited: isEdited, sig: sig, accept: accept, editing: editing, applyRemote: applyRemote, backup: backup, toDraft: toDraft, msg: msg,
    pack: function (d) { d = clone(shape(d) || d); if (!d.code) delete d.code; return JSON.stringify(d); },
    summary: function (d) { var L = flat(d); return { count: L.length, balance: yen(L.length ? L[L.length - 1].bal : 0), bank: (d.bank || bankBase).name }; }
  };

  // ---- 画面の枠 ----
  var css = '#screen-admin{display:none;background:#f3f4f6;min-height:100vh;padding-bottom:150px}'
    + '.adm-bar{position:sticky;top:0;z-index:600;background:#fff;border-bottom:1px solid #e9ebee;height:52px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700}'
    + '.adm-bar button{position:absolute;left:8px;border:0;background:none;font-size:14px;color:#1a73e8;padding:12px 8px}'
    + '.adm-tabs{position:sticky;top:52px;z-index:600;display:flex;background:#fff;border-bottom:1px solid #e9ebee}'
    + '.adm-tabs button{flex:1;border:0;border-bottom:3px solid transparent;background:none;padding:13px 0;font-size:11px;white-space:nowrap;font-weight:700;color:#6b7280}'
    + '.adm-tabs button.on{color:#1f3a5f;border-bottom-color:#1f3a5f}'
    + '#adm-cloud{display:none;padding:8px 14px;background:#eef3f9;color:#1f3a5f;font-size:12px}#adm-cloud.show{display:block}#adm-cloud.warn{background:#fff4d6;color:#7a5200}'
    + '#adm-pub{display:none;align-items:center;gap:10px;padding:9px 14px;background:#e8f3ec;color:#17653a;font-size:12px;line-height:1.5}#adm-pub.show{display:flex}#adm-pub span{flex:1}#adm-pub button{border:1px solid #17653a;border-radius:7px;background:#17653a;color:#fff;font-size:12px;font-weight:700;font-family:inherit;padding:9px 12px}#adm-pub button:disabled{background:#fff;color:#8a9099;border-color:#cfd4da}'
    + '#adm-msg{margin:12px 12px 0;padding:11px 14px;border-radius:8px;font-size:13px;line-height:1.6}#adm-msg:empty{display:none}#adm-msg.ok{background:#e3f4e8;color:#17653a}#adm-msg.ng{background:#fdeaea;color:#a3231b}'
    + '.adm-sec{background:#fff;margin:12px;padding:16px;border-radius:12px}.adm-sec h3{font-size:15px;margin-bottom:12px}.adm-sec p{font-size:12px;color:#5b616a;line-height:1.7;margin-top:8px}'
    + '.adm-sec label.f{display:block;font-size:13px;color:#4a4f57;margin-bottom:12px}.adm-sec label.f input,.adm-sec label.f select{display:block;width:100%;margin-top:4px;padding:11px;font-size:16px;font-family:inherit;border:1px solid #cfd4da;border-radius:8px;background:#fff;color:#1a1a1a}'
    + '.adm-two{display:flex;gap:10px}.adm-two>label.f{flex:1;min-width:0}'
    + '.adm-btn{display:block;width:100%;margin-top:10px;padding:13px;border:1px solid #1f3a5f;border-radius:8px;background:#1f3a5f;color:#fff;font-size:14px;font-weight:700;font-family:inherit}.adm-btn.sub{background:#fff;color:#1f3a5f}'
    + '.adm-row{padding:12px 0;border-bottom:1px solid #e9ebee;font-size:13px}.adm-row:last-child{border:0}.adm-row .b{display:flex;justify-content:space-between;align-items:baseline;margin:5px 0 8px;font-size:15px;font-weight:700}.adm-row .in{color:#1a7f4b}.adm-row small{font-size:11px;font-weight:400;color:#6b7280}'
    + '.adm-row .c{display:flex;gap:8px}.adm-row .c button{flex:1;padding:9px 0;border:1px solid #cfd4da;border-radius:7px;background:#fff;color:#2b2f36;font-size:12px;font-family:inherit}'
    + '#adm-save,#adm-pv{display:none;position:fixed;left:0;right:0;bottom:0;max-width:430px;margin:0 auto;z-index:5000;padding:10px 12px calc(12px + env(safe-area-inset-bottom,0px));background:#fff;border-top:1px solid #cfd4da;font-size:12px;color:#4a4f57}'
    + '#adm-save.show,#adm-pv.show{display:block}#adm-pv{background:#fff7e0}.adm-acts{display:flex;gap:8px}.adm-acts .adm-btn{margin-top:7px;padding:11px 0;font-size:13px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var scr = document.createElement('div'); scr.id = 'screen-admin';
  scr.innerHTML = '<div class="adm-bar"><button type="button" id="adm-back">‹ ホーム</button>デモ管理画面</div>'
    + '<div class="adm-tabs"><button value="account">口座・ホーム</button><button value="tx">入出金</button><button value="preview">プレビュー</button><button value="backup">バックアップ</button><button value="cloud">クラウド</button></div><div id="adm-cloud"></div><div id="adm-pub"><span></span><button type="button">公開版に反映</button></div>'
    + '<div id="adm-msg" role="status"></div><div id="adm-body"></div>'
    + '<div id="adm-save">未保存の下書きがあります<div class="adm-acts"><button class="adm-btn sub" data-a="drop">破棄</button><button class="adm-btn sub" data-a="pv">プレビュー</button><button class="adm-btn" data-a="save">保存して反映</button></div></div>';
  var phone = document.querySelector('.phone'); phone.appendChild(scr);
  var pvbar = document.createElement('div'); pvbar.id = 'adm-pv';
  pvbar.innerHTML = 'プレビュー中（まだ保存していません）<div class="adm-acts"><button class="adm-btn sub" data-a="back">管理画面へ戻る</button><button class="adm-btn sub" data-a="scr">明細を見る</button><button class="adm-btn" data-a="save">保存して反映</button></div>';
  phone.appendChild(pvbar);

  var tab = 'account', month = null, wait = null;
  function msg(t, ok) { var e = $('adm-msg'); e.textContent = t || ''; e.className = ok ? 'ok' : 'ng'; if (t) window.scrollTo(0, 0); }
  function done(e, t) { if (e) msg(e); else { show(tab); msg(t, true); } }
  function armed(btn, text) {   // 取り消しにくい操作は2回押しで実行
    if (wait === btn) { wait = null; return true; }
    var o = btn.textContent; wait = btn; btn.textContent = text;
    setTimeout(function () { if (wait === btn) wait = null; if (btn.isConnected) btn.textContent = o; }, 4000);
    return false;
  }
  function bar() { $('adm-save').classList.toggle('show', dirty()); pubBar(); }
  function input(id, lab, val, attr) { return '<label class="f">' + lab + '<input id="' + id + '" value="' + esc(val) + '" autocomplete="off" ' + (attr || '') + '></label>'; }
  function show(t) {
    tab = t; wait = null; msg('');
    document.querySelectorAll('.adm-tabs button').forEach(function (b) { b.classList.toggle('on', b.value === t); });
    ({ account: vAccount, tx: vTx, preview: vPreview, backup: vBackup, cloud: vCloud })[t]();
    bar(); CloudSync.recheck(); window.scrollTo(0, 0);
  }
  function open() {
    if (!base || preview || document.documentElement.classList.contains('demo-lock')) return;
    if (!draft) {
      draft = shape(read(DRAFT + user));
      if (draft && draft.rev !== saved.rev && body(draft) !== body(saved)) backup('保存されなかった下書き', draft);   // ほかで先に保存された下書きは控えに残す
      if (!draft || draft.rev !== saved.rev || reject(draft)) draft = clone(saved);
    }
    document.querySelector('.adm-tabs [value=cloud]').style.display = CloudSync.enabled(user) ? '' : 'none';
    showScreen('screen-admin'); show(tab);
    if (isEdited(saved) && saved.baseSig !== baseSig()) msg('元データ（accounts.json）が、前回の保存のあとに変わっています。この口座で編集した月には、その変更は出ません。');
  }
  function startPreview() { preview = true; pvbar.classList.add('show'); refresh(); showScreen('screen-home'); pvText('home'); }
  function pvText(s) { var b = pvbar.querySelector('[data-a=scr]'); b.value = s; b.textContent = s === 'home' ? '明細を見る' : 'ホームを見る'; }
  function endPreview() { preview = false; pvbar.classList.remove('show'); refresh(); showScreen('screen-admin'); show(tab); }

  // ---- 口座・ホーム ----
  function vAccount() {
    var i = draft.info || baseInfo(), bk = draft.bank || bankBase, co = draft.code || codeBase, h = Object.assign({}, homeBase, draft.home || {}), L = flat(draft);
    var bal = L.length ? L[L.length - 1].bal : 0;
    $('adm-body').innerHTML = '<div class="adm-sec"><h3>銀行名・支店名（架空のものだけ）</h3>'
      + input('a-bank', '銀行名', bk.name, 'maxlength="20"') + input('a-branch', '支店名', bk.branch, 'maxlength="14"')
      + '<button class="adm-btn" id="a-bankset">銀行名・支店名を下書きに入れる</button><p>実在する金融機関の名前と、よく似た名前は登録できません。</p></div>'
      + '<div class="adm-sec"><h3>銀行コード・支店番号（デモ専用）</h3><div class="adm-two">' + input('a-bcode', '銀行コード', co.bank, 'maxlength="4"') + input('a-brno', '支店番号（数字3ケタ）', co.branch, 'maxlength="3" inputmode="numeric"') + '</div>'
      + '<button class="adm-btn" id="a-codeset">番号を下書きに入れる</button><p>銀行コードは、実在する金融機関と重ならない 9990〜9999 か D000〜D999 だけ登録できます。表示には必ず「（架空）」が付きます。初期値は 9999 と 001 です。</p></div>'
      + '<div class="adm-sec"><h3>口座情報</h3>'
      + input('a-name', '名義', i.name, 'maxlength="40"') + input('a-kana', 'カナ', i.kana, 'maxlength="40"') + input('a-no', '口座番号（数字7ケタ）', i.no, 'maxlength="7" inputmode="numeric"')
      + '<button class="adm-btn" id="a-info">口座情報を下書きに入れる</button></div>'
      + '<div class="adm-sec"><h3>現在残高</h3>' + input('a-bal', '現在残高（円）', yen(bal), 'inputmode="numeric"')
      + '<button class="adm-btn" id="a-balset">残高を下書きに入れる</button><p>差額の分だけ、すべての取引の残高が同じ額ずれます。入出金の金額は変わりません。途中の残高がマイナスになるときは変更できないので、入出金タブで取引を追加してください。</p></div>'
      + '<div class="adm-sec"><h3>ホームの表示内容</h3>' + HOME.map(function (f) { return input('h-' + f[0], f[1], h[f[0]], 'inputmode="numeric"'); }).join('')
      + '<button class="adm-btn" id="a-home">表示内容を下書きに入れる</button></div>';
    $('a-bankset').onclick = function () {
      var n = { name: $('a-bank').value.trim(), branch: $('a-branch').value.trim() }, d = clone(draft);
      d.bank = JSON.stringify(n) === JSON.stringify(bankBase) ? null : n;
      done(setDraft(d), '銀行名・支店名を下書きに入れました');
    };
    $('a-codeset').onclick = function () {
      var n = { bank: digits($('a-bcode').value).toUpperCase(), branch: digits($('a-brno').value) }, d = clone(draft);
      d.code = n.bank === codeBase.bank && n.branch === codeBase.branch ? null : n;
      done(setDraft(d), '銀行コード・支店番号を下書きに入れました');
    };
    $('a-info').onclick = function () {
      var n = { name: $('a-name').value.trim(), kana: $('a-kana').value.trim(), no: digits($('a-no').value) }, d = clone(draft);
      if (!n.name || !n.kana) return msg('名義とカナを入力してください');
      if (!/^\d{7}$/.test(n.no)) return msg('口座番号は数字7ケタで入力してください');
      d.info = JSON.stringify(n) === JSON.stringify(baseInfo()) ? null : n;
      done(setDraft(d), '口座情報を下書きに入れました');
    };
    $('a-balset').onclick = function () {
      var s = digits($('a-bal').value), L2 = flat(draft);
      if (!/^\d{1,12}$/.test(s)) return msg('残高は数字で入力してください');
      if (!L2.length) return msg('取引がないため、先に入出金タブで取引を追加してください');
      done(setList(L2, opening(L2) + Number(s) - L2[L2.length - 1].bal), '残高を下書きに入れました');
    };
    $('a-home').onclick = function () {
      var d = clone(draft), n = {}, e = '';
      HOME.forEach(function (f) {
        var s = digits($('h-' + f[0]).value);
        if (!/^\d{1,12}$/.test(s) || (f[0] === 'debitMonth' && !(Number(s) >= 1 && Number(s) <= 12))) { e = e || '「' + f[1] + '」を正しい数字で入力してください'; return; }
        if (yen(Number(s)) !== homeBase[f[0]]) n[f[0]] = yen(Number(s));
      });
      if (e) return msg(e);
      d.home = Object.keys(n).length ? n : null;
      done(setDraft(d), '表示内容を下書きに入れました');
    };
  }

  // ---- 入出金 ----
  function vTx() {
    var L = flat(draft), n = {}, now = new Date(), i, x, h, any = false;
    L.forEach(function (t) { n[t.ym] = (n[t.ym] || 0) + 1; });
    n[now.getFullYear() * 12 + now.getMonth()] = n[now.getFullYear() * 12 + now.getMonth()] || 0;
    if (month === null) month = L.length ? L[L.length - 1].ym : now.getFullYear() * 12 + now.getMonth();
    n[month] = n[month] || 0;
    h = '<div class="adm-sec"><h3>入出金</h3><label class="f">表示する月<select id="t-month">'
      + Object.keys(n).map(Number).sort(function (a, b) { return b - a; }).map(function (m) { return '<option value="' + m + '"' + (m === month ? ' selected' : '') + '>' + label(m) + '（' + n[m] + '件）</option>'; }).join('')
      + '</select></label><button class="adm-btn" id="t-add">＋ 取引を追加</button><p>取引日は2026年〜2099年で選べます。以降の残高・月合計・グラフは自動で計算し直します。</p></div><div id="t-form"></div><div class="adm-sec">';
    for (i = L.length - 1; i >= 0; i--) if ((x = L[i]).ym === month) {
      any = true;
      h += '<div class="adm-row"><b>' + x.d + '日</b>　' + esc(x.raw.name) + '<div class="b"><span class="' + (x.v > 0 ? 'in' : '') + '">' + (x.v > 0 ? '入金 ' : '出金 ') + yen(Math.abs(x.v)) + '円</span><small>残高 ' + yen(x.bal) + '円</small></div>'
        + '<div class="c"><button data-act="edit" data-i="' + i + '">編集</button><button data-act="copy" data-i="' + i + '">コピー</button><button data-act="del" data-i="' + i + '">削除</button></div></div>';
    }
    $('adm-body').innerHTML = h + (any ? '' : '<p>この月の取引はありません。</p>') + '</div>';
    $('t-month').onchange = function () { month = Number(this.value); show('tx'); };
    $('t-add').onclick = function () { form(null, null); };
    document.querySelectorAll('.adm-row button').forEach(function (b) {
      b.onclick = function () {
        var j = Number(b.dataset.i), L2 = flat(draft), o = opening(L2);
        if (b.dataset.act !== 'del') return form(b.dataset.act === 'edit' ? j : null, L2[j]);
        if (!armed(b, '本当に削除')) return;
        L2.splice(j, 1);
        done(setList(L2, o), '削除しました（下書き）');
      };
    });
  }
  function form(idx, x) {
    var now = new Date(), ym = x ? x.ym : month, last = new Date(Math.floor(ym / 12), ym % 12 + 1, 0).getDate();
    var day = x ? x.d : (now.getFullYear() * 12 + now.getMonth() === ym ? now.getDate() : last);
    msg('');
    $('t-form').innerHTML = '<div class="adm-sec"><h3>' + (idx === null ? '取引を追加' : '取引を編集') + '</h3>'
      + input('f-date', '取引日', Math.floor(ym / 12) + '-' + p2(ym % 12 + 1) + '-' + p2(day), 'type="date" min="' + Y0 + '-01-01" max="' + Y1 + '-12-31"')
      + input('f-name', '摘要', x ? x.raw.name : '', 'maxlength="60"')
      + '<div class="adm-two">' + input('f-in', '入金額（円）', x && x.v > 0 ? yen(x.v) : '', 'inputmode="numeric"') + input('f-out', '出金額（円）', x && x.v < 0 ? yen(-x.v) : '', 'inputmode="numeric"') + '</div>'
      + '<label class="f">アイコン<select id="f-ic">' + KIND.map(function (k) { return '<option value="' + k[0] + '"' + (x && (x.raw.ic || '') === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select></label>'
      + '<label class="f">同じ日の中での位置<select id="f-pos">' + (idx === null ? '' : '<option value="keep">変えない</option>') + '<option value="new">一番新しい（上）</option><option value="old">一番古い（下）</option></select></label>'
      + '<button class="adm-btn" id="f-ok">' + (idx === null ? '追加（下書きに入れる）' : '変更（下書きに入れる）') + '</button><button class="adm-btn sub" id="f-no">キャンセル</button></div>';
    $('t-form').scrollIntoView({ block: 'start' }); window.scrollBy(0, -110);
    $('f-no').onclick = function () { $('t-form').innerHTML = ''; msg(''); };
    $('f-ok').onclick = function () { submit(idx); };
  }
  function submit(idx) {
    var dt = /^(\d{4})-(\d\d)-(\d\d)$/.exec($('f-date').value), name = $('f-name').value.trim(), a = digits($('f-in').value), b = digits($('f-out').value);
    if (!dt || Number(dt[1]) < Y0 || Number(dt[1]) > Y1) return msg('取引日は' + Y0 + '年〜' + Y1 + '年の日付を選んでください');
    if (!name) return msg('摘要を入力してください');
    if (!!a === !!b) return msg('入金額と出金額は、どちらか片方だけを入力してください');
    if (!/^\d{1,12}$/.test(a || b) || !Number(a || b)) return msg('金額は1円以上の数字で入力してください');
    var v = a ? Number(a) : -Number(b), ic = $('f-ic').value, pos = $('f-pos').value, L = flat(draft), open = opening(L), i = 0, e, was = month;
    var t = { ym: Number(dt[1]) * 12 + Number(dt[2]) - 1, d: Number(dt[3]), v: v, raw: newRow(name, ic, v) }, o = idx === null ? null : L[idx];
    if (o && o.raw.name === name && (o.raw.ic || '') === ic && o.v === v) t.raw = o.raw;   // 日付・位置だけの変更なら元の行のまま
    if (o && pos === 'keep' && o.ym === t.ym && o.d === t.d) L[idx] = t;
    else {
      if (o) L.splice(idx, 1);
      while (i < L.length && (L[i].ym * 100 + L[i].d < t.ym * 100 + t.d || (pos !== 'old' && L[i].ym === t.ym && L[i].d === t.d))) i++;
      L.splice(i, 0, t);
    }
    month = t.ym;
    if ((e = setList(L, open))) { month = was; return msg(e); }
    done('', (idx === null ? '追加' : '変更') + 'しました（下書き）');
  }

  // ---- プレビュー ----
  function vPreview() {
    var L = flat(draft), S = flat(saved), a = S.length ? S[S.length - 1].bal : 0, b = L.length ? L[L.length - 1].bal : 0;
    $('adm-body').innerHTML = '<div class="adm-sec"><h3>下書きと保存済みの違い</h3>' + (dirty()
      ? '<div class="adm-row">現在残高<div class="b"><span>' + yen(a) + '円 → ' + yen(b) + '円</span></div></div><div class="adm-row">取引の件数<div class="b"><span>' + S.length + '件 → ' + L.length + '件</span></div></div>'
        + '<div class="adm-row">銀行名・番号・口座情報・ホームの表示<div class="b"><span>' + (JSON.stringify([draft.info, draft.bank, draft.code, draft.home]) === JSON.stringify([saved.info, saved.bank, saved.code, saved.home]) ? '変更なし' : '変更あり') + '</span></div></div>'
        + '<button class="adm-btn" id="p-go">ホームと明細で見る</button>'
      : '<p>未保存の下書きはありません。</p>') + '<p>プレビュー中も、デモ表記は常に表示されます。</p></div>';
    if ($('p-go')) $('p-go').onclick = startPreview;
  }

  // ---- バックアップ ----
  function vBackup() {
    $('adm-body').innerHTML = '<div class="adm-sec"><h3>書き出し</h3><p>この口座（' + esc(user) + '）の保存済みの変更を、JSON ファイルに書き出します。下書きは含みません。</p><button class="adm-btn" id="b-out">JSON を書き出す</button></div>'
      + '<div class="adm-sec"><h3>復元</h3><label class="f">バックアップの JSON ファイル<input type="file" id="b-file" accept=".json,application/json"></label><p>読み込んだ内容は下書きに入ります。プレビューで確認してから保存してください。</p></div>'
      + '<div class="adm-sec"><h3>元に戻す</h3><button class="adm-btn sub" id="b-prev">1つ前の保存内容を下書きに入れる</button><button class="adm-btn sub" id="b-reset">この口座を初期状態に戻す（下書き）</button><p>どちらも「保存して反映」を押すまで、画面の表示は変わりません。</p></div>'
      + '<div class="adm-sec"><h3>この口座の状態</h3><p>' + (isEdited(saved) ? '編集済み（最終保存 ' + esc(new Date(saved.savedAt).toLocaleString('ja-JP')) + '）。' : '未編集（元データのまま）') + '</p></div>'
      + '<div class="adm-sec"><h3>控え</h3><p>クラウドの内容に置き換える前などに、自動で残したものです（新しい順に5件まで）。</p>' + keeps().map(function (k, i) { return '<div class="adm-row">' + esc(new Date(k.at).toLocaleString('ja-JP')) + '<br>' + esc(k.reason) + '<div class="c" style="margin-top:7px"><button data-keep="' + i + '">下書きに入れる</button></div></div>'; }).join('') + '</div>';
    document.querySelectorAll('[data-keep]').forEach(function (b) { b.onclick = function () { var k = keeps()[Number(b.dataset.keep)], d = accept(k && k.data); if (d.error) return msg('この控えは使えません。' + d.error); toDraft(d.data, '控えを下書きに入れました'); }; });
    $('b-out').onclick = function () {
      var n = new Date(), a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: FORMAT, version: 1, user: user, savedAt: n.toISOString(), note: '架空のデモデータ', data: saved }, null, 1)], { type: 'application/json' }));
      a.download = FORMAT + '-' + user + '-' + n.getFullYear() + p2(n.getMonth() + 1) + p2(n.getDate()) + '-' + p2(n.getHours()) + p2(n.getMinutes()) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); msg('書き出しました', true);
    };
    $('b-file').onchange = function () { if (this.files[0]) this.files[0].text().then(restore); };
    $('b-prev').onclick = function () { var p = shape(read(PREV + user)); if (!p) return msg('1つ前の保存内容はありません'); p.rev = saved.rev; done(setDraft(p), '1つ前の保存内容を下書きに入れました'); };
    $('b-reset').onclick = function () { var d = empty(); d.rev = saved.rev; done(setDraft(d), isEdited(saved) ? '初期状態を下書きに入れました。「保存して反映」で確定します' : '下書きを初期状態に戻しました'); };
  }
  // ---- クラウド（中身は cloudsync.js） ----
  function vCloud() {
    $('adm-body').innerHTML = '<div class="adm-sec" id="cloud-box"></div><div class="adm-sec"><h3>しくみ</h3><p>「保存して反映」した内容だけを、この口座（' + esc(user) + '）の専用の場所に自動で送ります。ほかの端末で保存した内容は自動で届きます。口座ごとに別々に同期します。</p><p>ログインは端末ごとに1回です。ログインしなければ、この端末の中だけで動きます。</p></div>';
    CloudSync.render($('cloud-box'));
  }
  function restore(text) {
    var j, d;
    try { j = JSON.parse(text); } catch (e) { return msg('JSON ファイルとして読み取れませんでした'); }
    if (!j || j.format !== FORMAT || j.version !== 1) return msg('この管理画面のバックアップではありません');
    if (j.user !== user) return msg('別の口座（' + j.user + '）のバックアップなので復元できません');
    d = accept(j.data);
    if (d.error) return msg('復元できません。' + d.error);
    d = d.data; d.rev = saved.rev;
    done(setDraft(d), '復元する内容を下書きに入れました。確認して「保存して反映」を押してください');
  }

  // ---- 公開版に反映（手元の localhost を admin_server.py で開いたときだけ） ----
  var PUBLIC = 'https://nakagiri3019-design.github.io/mail-app/sbi-app/accounts.json';
  var pubOn = false, pubBusy = false, pubNote = '';
  // 元データとの違いを、accounts.json に書く形にまとめる。違いがなければ null
  function pubData() {
    if (!base || !isEdited(saved)) return null;
    var out = merged(saved), p = base.pub || {}, months = {}, n = 0;
    Object.keys(out.months).forEach(function (k) {
      var b = base.months[k], m = out.months[k];
      if (b && same(m.data, b.data)) return;
      n++; months[k] = { old: b ? b.data : null, new: { label: m.label, in: m.in, out: m.out, data: m.data } };
    });
    var pub = {}, home = Object.assign({}, p.home, saved.home || {});
    if (saved.bank || p.bank) pub.bank = saved.bank || p.bank;
    if (saved.code || p.code) pub.code = saved.code || p.code;
    if (Object.keys(home).length) pub.home = home;
    var now = {}; ['bank', 'code', 'home'].forEach(function (k) { if (p[k]) now[k] = p[k]; });
    var flatObj = function (o) { return JSON.stringify(['bank', 'code', 'home'].map(function (k) { return o[k] ? Object.keys(o[k]).sort().map(function (x) { return [x, o[k][x]]; }) : 0; })); };
    if (!n && JSON.stringify(out.info) === JSON.stringify(base.info) && flatObj(pub) === flatObj(now)) return null;
    return { user: user, info: out.info, oldInfo: base.info, pub: pub, oldAt: p.at || '', months: months };
  }
  function pubBar() {
    var e = $('adm-pub'), b = e.querySelector('button'), has = pubOn && !!pubData();
    e.classList.toggle('show', pubOn);
    if (!pubOn) return;
    e.querySelector('span').textContent = pubBusy ? '公開版に送っています…' : dirty() ? '公開版：先に下書きを「保存して反映」してください' : has ? '公開版：まだ出していない変更があります' : pubNote || '公開版：出していない変更はありません';
    b.disabled = pubBusy || dirty() || !has;
    if (wait !== b) b.textContent = '公開版に反映';
  }
  function publish() {
    var data = pubData(), id = user, e;
    if (!data || pubBusy || dirty()) return;
    if ((e = reject(saved))) return msg(e);
    pubBusy = true; pubNote = ''; msg(''); pubBar();
    fetch('/__publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json(); }, function () { return { error: 'ローカルのサーバーにつながりません。start_meisai_full.bat で開き直してください' }; })
      .then(function (r) {
        pubBusy = false;
        if (!r.ok) { pubBar(); return msg(r.error || '反映できませんでした'); }
        // 手元の元データも、公開した内容に合わせる
        base.info = data.info; base.pub = Object.assign({ at: r.at }, data.pub);
        Object.keys(data.months).forEach(function (k) { base.months[k] = data.months[k].new; });
        setBase(); adopt(); draft = clone(saved); refresh();
        pubNote = '公開版：GitHub に送りました。公開ページに出るまで1〜2分かかります'; show(tab);
        watchPub(id, r.at, 0);
      });
  }
  // 公開ページの accounts.json が新しくなったか確かめる
  function watchPub(id, at, n) {
    setTimeout(function () {
      fetch(PUBLIC + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (l) {
        return l.some(function (a) { return a.id === id && a.pub && a.pub.at >= at; });
      }).catch(function () { return false; }).then(function (ok) {
        if (ok) pubNote = '公開版：反映されました（' + new Date().toLocaleTimeString('ja-JP') + '）';
        else if (n >= 24) pubNote = '公開版：GitHub には送りましたが、公開ページでまだ確認できません。少し待って公開ページを開いてください';
        else return watchPub(id, at, n + 1);
        pubBar();
      });
    }, 15000);
  }
  $('adm-pub').querySelector('button').onclick = function () { if (armed(this, 'もう一度押すと公開')) publish(); };
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) fetch('/__publish').then(function (r) { if (r.ok) { pubOn = true; if (base && draft) pubBar(); } }, function () {});

  // ---- 操作の結線 ----
  document.querySelectorAll('.adm-tabs button').forEach(function (b) { b.onclick = function () { show(b.value); }; });
  $('adm-back').onclick = function () { showScreen('screen-home'); CloudSync.recheck(); };
  $('adm-cloud').onclick = function () { show('cloud'); };
  $('adm-save').onclick = function (ev) {
    var a = ev.target.getAttribute('data-a');
    if (a === 'pv') startPreview();
    if (a === 'save') done(save(), '保存して反映しました');
    if (a === 'drop' && armed(ev.target, '本当に破棄')) { saved = load(); draft = clone(saved); write(DRAFT + user, null); refresh(); showScreen('screen-admin'); done('', '下書きを破棄しました'); }
  };
  pvbar.onclick = function (ev) {
    var a = ev.target.getAttribute('data-a'), e;
    if (a === 'back') endPreview();
    if (a === 'scr') { var to = ev.target.value === 'home' ? 'meisai' : 'home'; closePanels(); showScreen('screen-' + to); pvText(to); }
    if (a === 'save') { e = save(); endPreview(); done(e, '保存して反映しました'); }
  };
  // 別のタブで保存されたら、下書きがなければそのまま取り込む（あれば保存時に知らせる）
  window.addEventListener('storage', function (ev) {
    if (!base || ev.key !== SAVE + user || preview || (draft && dirty())) return;
    saved = load(); draft = null; refresh();
    if ($('screen-admin').style.display === 'block') open();
    CloudSync.recheck();
  });

  window.Admin = {
    view: view, esc: esc, open: open, accept: accept,
    edited: function () { return !!base && (isEdited(saved) || preview || !!base.pub); },
    isPreview: function () { return preview; }
  };
})();

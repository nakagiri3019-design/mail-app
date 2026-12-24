// 入出金明細の PDF（取引明細書の形。表は今までの明細PDFと同じ寸法、上部も同じ項目構成で銀行名などは架空）。この端末の中だけで作り、明細を外部へ送らない
// ・名義・銀行名・番号・取引は、いま画面に出ている内容（管理画面で保存した内容）をそのまま使う
// ・全ページに「デモ画面・架空のデータです」の帯と「デモ SAMPLE」の透かしを、画像の中に直接描く。ロゴ・社印・住所・帳票番号など、実在の銀行を示すものは入れない
(function () {
  'use strict';
  // 単位は pt（A4）。表の寸法・文字サイズ・位置は、今までの明細PDF（meisai_server の app.py と台紙）と同じ数値。変えないこと
  var W = 595, H = 842, SCALE = 3, PER = 45;
  var LEFT = 15.12, RIGHT = 575.28, VX = [89.28, 290.34, 384.12, 478.26], HEAD = 253.94, TOP = 265.64, ROW = 11.7, FS_DATE = 9.5, FS_DESC = 9.3, FS_NUM = 8.5;
  // MS明朝がある端末（Windows）は MS明朝、ない端末（スマホなど）は今までの公開版と同じ同梱の明朝
  var MIN = '"MS Mincho","ＭＳ 明朝",MeisaiMincho,"Hiragino Mincho ProN","Noto Serif CJK JP",serif';
  var FONT = '"Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic UI","Yu Gothic",Meiryo,sans-serif';
  var ready = null;
  function font() {   // 同梱の明朝を読み込む（読めなくても端末の明朝で作れる）
    if (!ready) ready = new FontFace('MeisaiMincho', 'url(meisai_mincho.ttf)').load().then(function (f) { document.fonts.add(f); }, function () { ready = null; });
    return ready;
  }
  function $(id) { return document.getElementById(id); }
  function num(s) { return Number(String(s).replace(/[+,]/g, '')) || 0; }
  function yen(n) { return n.toLocaleString('en-US'); }
  function p2(n) { return String(n).padStart(2, '0'); }
  function jp0(s) { var a = s.split('-'); return a[0] + '年' + a[1] + '月' + a[2] + '日'; }   // 表の日付は月日を2ケタにそろえる
  function jp1(s) { var a = s.split('-').map(Number); return a[0] + '年 ' + a[1] + '月 ' + a[2] + '日'; }   // 作成日・対象期間の書き方

  // 期間内の取引を古い順に。open は期間の最初の取引より前の残高
  function collect(from, to) {
    var all = [];
    Object.keys(MONTHS).forEach(function (k) {
      var m = /(\d{4})年(\d{1,2})月/.exec((MONTHS[k] && MONTHS[k].label) || ''), day = 0, a = [];
      if (!m) return;
      (MONTHS[k].data || []).forEach(function (r) {
        if (r.t === 'day') day = parseInt(r.v, 10);
        else if (r.t === 'tx' && day) a.push({ date: m[1] + '-' + p2(m[2]) + '-' + p2(day), name: r.name, v: num(r.amt), bal: num(r.bal) });
      });
      all.push([Number(m[1]) * 12 + Number(m[2]), a.reverse()]);
    });
    all = all.sort(function (a, b) { return a[0] - b[0]; }).reduce(function (s, x) { return s.concat(x[1]); }, []);
    var rows = all.filter(function (x) { return x.date >= from && x.date <= to; }), before = all.filter(function (x) { return x.date < from; });
    return { rows: rows, open: rows.length ? rows[0].bal - rows[0].v : before.length ? before[before.length - 1].bal : 0,
      inSum: rows.reduce(function (s, x) { return s + (x.v > 0 ? x.v : 0); }, 0), outSum: rows.reduce(function (s, x) { return s - (x.v < 0 ? x.v : 0); }, 0) };
  }
  function account() {
    return { bank: $('info-bank').textContent, code: $('info-bankcode').textContent, branch: document.querySelector('[data-branch]').textContent,
      no: $('info-accountNo').textContent, name: $('info-name').textContent, kana: $('info-kana').textContent };
  }

  // ---- 1ページを描く ----
  function draw(d, ac, page, pages, part, last) {
    var c = document.createElement('canvas'), g = c.getContext('2d'), i, y;
    c.width = W * SCALE; c.height = H * SCALE; g.scale(SCALE, SCALE);
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    // yy は文字の下端（ベースライン）。max があれば、収まるまで文字を小さくする
    function t(s, x, yy, size, align, fam, color, max) {
      g.fillStyle = color || '#000'; g.textAlign = align || 'left'; g.textBaseline = 'alphabetic';
      // 小さい文字のままだと字の幅が整数に丸められ、文字間隔が広がる。出力の大きさで描いて丸めを防ぐ
      g.save(); g.scale(1 / SCALE, 1 / SCALE); g.textRendering = 'geometricPrecision';
      do { g.font = size * SCALE + 'px ' + (fam || MIN); } while (max && g.measureText(s).width > max * SCALE && (size -= 0.3) > 4);
      g.fillText(s, x * SCALE, yy * SCALE); g.restore();
    }
    function box(x, yy, w, h, color) { g.fillStyle = color; g.fillRect(x, yy, w, h); }

    // ---- 上部（項目・位置・文字サイズは今までの明細PDFと同じ。銀行名は架空、住所の位置には支店名と銀行コード） ----
    t('デモ画面・架空のデータです（実在の口座ではありません）', W / 2, 22, 9, 'center', FONT, '#5b5f66');
    t(ac.name + '　様', 23.4, H - 783.54, 15.84, 'left', MIN, '#000', 360);
    t('作成日：', 421.8, 60.5 - 1.5, 10); t(jp1(d.made), 463, 60.5 - 1.5, 10);
    t(ac.bank, 403, 75, 10.8, 'left', MIN, '#000', 172); t(ac.branch + '　銀行コード：' + ac.code + '（架空）', 403, 91.5, 10, 'left', MIN, '#000', 172);
    t('（支店番号：' + ac.no.split('-')[0] + '　口座番号：' + ac.no.split('-').pop() + '）', 23.4, H - 735.3, 11.9);
    '取引明細書'.split('').forEach(function (s, k) { t(s, 211.32 + k * 34, H - 702, 15.84); }); t('（デモ）', 366, H - 702, 12);
    t('種別：代表口座', 23.4, H - 673.4, 10); t('商品種別：普通預金', 23.4, H - 659.2, 10); t('通貨：円', 162, H - 659.2, 10);
    box(14.04, 187.34, 562.32, 61.2, 'rgb(242,242,242)');
    t('対象期間：', 23.4, H - 642.7, 10); t(jp1(d.from) + ' ～ ' + jp1(d.to), 75, H - 642.8, 9.9);
    t('表示カテゴリ：', 23.4, H - 627.2, 10); t('出金、入金、デビットカード', 91.8, H - 627.2, 9.9);
    t('非表示カテゴリ：', 288, H - 627.2, 10); t('振込入金専用口座', 368, H - 627.2, 9.9);

    // ---- 表（今までの明細PDFと同じ） ----
    box(LEFT, HEAD, RIGHT - LEFT, ROW, 'rgb(120,120,120)');
    g.strokeStyle = '#000'; g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 1.08;
    for (i = 0; i <= PER; i++) g.strokeRect(LEFT, HEAD + i * ROW, RIGHT - LEFT, ROW);
    VX.forEach(function (x) { g.beginPath(); g.moveTo(x, HEAD); g.lineTo(x, HEAD + (PER + 1) * ROW); g.stroke(); });
    g.lineWidth = 1.8; g.lineJoin = 'miter'; g.strokeRect(LEFT, HEAD, RIGHT - LEFT, (PER + 1) * ROW);
    var E = [LEFT].concat(VX, RIGHT);
    ['日付', '内容', '出金金額', '入金金額', '残高'].forEach(function (s, k) { t(s, (E[k] + E[k + 1]) / 2 + [1, 0.33, -0.58, -2.5, -3.67][k], H - 578.03, 10, 'center'); });   // 右の数値は台紙の見出し位置との差
    part.forEach(function (x, k) {
      y = TOP + (k + 1) * ROW - 2.6;
      t(jp0(x.date), (LEFT + VX[0]) / 2, y, FS_DATE, 'center'); t(x.name, VX[0] + 1.5, y, FS_DESC, 'left', MIN, '#000', VX[1] - VX[0] - 3);
      t(x.v < 0 ? yen(-x.v) : '0', VX[2] - 1.5, y, FS_NUM, 'right'); t(x.v > 0 ? yen(x.v) : '0', VX[3] - 1.5, y, FS_NUM, 'right'); t(yen(x.bal), RIGHT - 1.5, y, FS_NUM, 'right');
    });
    if (last) t('以下余白', VX[1] - 1.5, TOP + (part.length + 1) * ROW - 2.6, FS_DESC, 'right');
    t(page + ' / ' + pages, 293.3, H - 9.71, 9, 'center');
    t('この書類はデモ用の見本です。残高や取引の証明には使えません。', LEFT, 812, 7.5, 'left', FONT, '#555');

    // ---- 透かし（今までと同じ位置・大きさ・色） ----
    [170, 420, 670].forEach(function (wy) { g.save(); g.translate(W / 2, H - wy); g.rotate(-28 * Math.PI / 180); t('デモ SAMPLE', 0, 0, 54, 'center', MIN, 'rgba(209,0,0,0.22)'); g.restore(); });
    return c;
  }

  // ---- 画像を並べた PDF を組み立てる ----
  function pdf(images) {
    var enc = new TextEncoder(), parts = [], pos = 0, off = [], n = images.length;
    function put(x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); pos += b.length; }
    function obj(i, head, data) { off[i] = pos; put(i + ' 0 obj\n' + head); if (data) { put('\nstream\n'); put(data); put('\nendstream'); } put('\nendobj\n'); }
    put('%PDF-1.4\n');
    obj(1, '<</Type/Catalog/Pages 2 0 R>>');
    obj(2, '<</Type/Pages/Count ' + n + '/Kids[' + images.map(function (_, i) { return (4 + i * 3) + ' 0 R'; }).join(' ') + ']>>');
    obj(3, '<</Title(DEMO SAMPLE)/Subject(Fictional demo data)>>');
    images.forEach(function (im, i) {
      var k = 4 + i * 3, s = 'q 595 0 0 842 0 0 cm /I Do Q';
      obj(k, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ' + (k + 2) + ' 0 R>>>>/Contents ' + (k + 1) + ' 0 R>>');
      obj(k + 1, '<</Length ' + s.length + '>>', s);
      obj(k + 2, '<</Type/XObject/Subtype/Image/Width ' + im.w + '/Height ' + im.h + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + im.data.length + '>>', im.data);
    });
    var x = pos;
    put('xref\n0 ' + off.length + '\n0000000000 65535 f \n' + off.slice(1).map(function (o) { return String(o).padStart(10, '0') + ' 00000 n \n'; }).join(''));
    put('trailer\n<</Size ' + off.length + '/Root 1 0 R/Info 3 0 R>>\nstartxref\n' + x + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }
  // 古い順に 1ページ45行ずつ。最後の「以下余白」も1行使う（今までの明細PDFと同じ）
  function split(rows) {
    var out = [], n = Math.max(1, Math.ceil((rows.length + 1) / PER)), i;
    for (i = 0; i < n; i++) out.push(rows.slice(i * PER, (i + 1) * PER));
    return out;
  }
  async function make(from, to) {
    await font();
    var d = collect(from, to), ac = account(), n = new Date(), pages = split(d.rows), images = [];
    d.from = from; d.to = to; d.made = n.getFullYear() + '-' + p2(n.getMonth() + 1) + '-' + p2(n.getDate()); d.end = d.rows.length ? d.rows[d.rows.length - 1].bal : d.open;
    for (var i = 0; i < pages.length; i++) {
      var c = draw(d, ac, i + 1, pages.length, pages[i], i === pages.length - 1);
      var b = await new Promise(function (r) { c.toBlob(r, 'image/jpeg', 0.9); });
      if (!b) throw new Error('image');
      images.push({ w: c.width, h: c.height, data: new Uint8Array(await b.arrayBuffer()) });
      c.width = c.height = 0;   // スマホのメモリを早めに空ける
    }
    return { blob: pdf(images), pages: pages.length, count: d.rows.length, inSum: d.inSum, outSum: d.outSum, open: d.open, end: d.end };
  }

  // ---- 期間を選ぶ画面 ----
  function close() { var e = $('stm-ov'); if (e) e.remove(); }
  function open() {
    if (window.Admin && Admin.isPreview()) return alert('プレビュー中は PDF を作れません。保存してから作成してください。');
    close();
    var m = /(\d{4})年(\d{1,2})月/.exec((MONTHS[curMonthKey] && MONTHS[curMonthKey].label) || ''), n = new Date(), y = m ? Number(m[1]) : n.getFullYear(), mo = m ? Number(m[2]) : n.getMonth() + 1;
    var ov = document.createElement('div'), btn = 'flex:1;padding:13px 0;border:1px solid #1f3a5f;border-radius:8px;font:700 14px inherit;font-family:inherit;';
    var inp = 'display:block;width:100%;margin:4px 0 12px;padding:11px;font-size:16px;font-family:inherit;border:1px solid #cfd4da;border-radius:8px;background:#fff;color:#1a1a1a';
    ov.id = 'stm-ov'; ov.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:6000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:20px';
    ov.innerHTML = '<div role="dialog" aria-label="明細PDFの作成" style="width:100%;max-width:360px;background:#fff;border-radius:14px;padding:20px;font-size:13px;color:#4a4f57"><div style="font-size:16px;font-weight:700;color:#1a1a1a;margin-bottom:14px">明細PDFの作成</div>'
      + '<label>開始日<input type="date" id="stm-from" min="2026-01-01" max="2099-12-31" style="' + inp + '"></label><label>終了日<input type="date" id="stm-to" min="2026-01-01" max="2099-12-31" style="' + inp + '"></label>'
      + '<div id="stm-msg" role="status" style="min-height:20px;line-height:1.6">全ページにデモ表記が入ります。</div><div style="display:flex;gap:10px;margin-top:12px"><button type="button" id="stm-no" style="' + btn + 'background:#fff;color:#1f3a5f">閉じる</button><button type="button" id="stm-ok" style="' + btn + 'background:#1f3a5f;color:#fff">作成</button></div></div>';
    document.body.appendChild(ov);
    $('stm-from').value = y + '-' + p2(mo) + '-01'; $('stm-to').value = y + '-' + p2(mo) + '-' + p2(new Date(y, mo, 0).getDate());
    $('stm-no').onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    $('stm-ok').onclick = async function () {
      var f = $('stm-from').value, t = $('stm-to').value, b = this, say = function (s, ng) { var e = $('stm-msg'); if (e) { e.textContent = s; e.style.color = ng ? '#a3231b' : ''; } };
      if (!f || !t || f > t) return say('開始日と終了日を正しく選んでください', true);
      b.disabled = true; say('作成中…');
      try {
        var r = await make(f, t), a = document.createElement('a');
        a.href = URL.createObjectURL(r.blob); a.download = 'demo_meisai_' + f.replace(/-/g, '') + '-' + t.replace(/-/g, '') + '.pdf';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
        say('作成しました（' + r.count + '件・' + r.pages + 'ページ）');
      } catch (e) { console.error('PDF生成エラー:', e); say('PDF を作成できませんでした。期間を短くしてもう一度お試しください', true); }
      b.disabled = false;
    };
  }
  window.Statement = { open: open, make: make };
})();

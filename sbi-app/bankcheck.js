// 実在する金融機関名の検査（管理画面の入力・保存・JSON復元・クラウド受信で共通に使う）
// issuer(銀行名)        … 口座の銀行名。実在名と、それに酷似した名前を止める（架空の「○○銀行」は通す）
// branch(支店名, 銀行名) … 支店名。金融機関名が入っていれば止める（地名の支店は通す）
// text(名義, 自分の架空銀行名) … 金融機関名が入っていれば止める。摘要には使わない
// どれも、問題があれば当たった名前（文字列）、なければ空文字を返す
(function (root) {
  'use strict';
  var SMALL = { 'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ', 'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ヮ': 'ワ' };
  // 見た目がそっくりな字・旧字体を同じ字とみなす
  var LOOK = { '力': 'カ', '二': 'ニ', '口': 'ロ', '工': 'エ', '八': 'ハ', '夕': 'タ', '卜': 'ト', '才': 'オ', '千': 'チ', '一': '', '國': '国', '廣': '広', '濱': '浜', '濵': '浜', '櫻': '桜', '冨': '富', '髙': '高', '丼': '井', '佳': '住', '仕': '住', '反': '友', '干': 'チ', '夫': '天', '末': '未', '太': '大', '士': '土', '曰': '日', '丸': '九',
    '0': 'o', '1': 'i', 'l': 'i', '5': 's', '8': 'b' };
  // 全角／半角・ひらがな／カタカナ・小さいカナ・長音・空白・記号・大文字の違いをそろえる
  function norm(s) {
    return String(s).normalize('NFKC')
      .replace(/[ぁ-ゖ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); })
      .replace(/[ァィゥェォッャュョヮ]/g, function (c) { return SMALL[c]; })
      .replace(/[^0-9A-Za-zァ-ヺ一-龠々]/g, '').toLowerCase();
  }
  function look(s) { return norm(s).replace(/[\s\S]/g, function (c) { return LOOK.hasOwnProperty(c) ? LOOK[c] : c; }); }
  function list(s) { return s.split(/[\s、]+/).filter(Boolean); }

  // どこに入っていても止める名前（大手・ネット銀行・ブランド）
  var PARTS = list('三井 住友 三菱 ミツイ スミトモ ミツビシ mitsui sumitomo mitsubishi UFJ ユーエフジェイ MUFG SMBC SMTB みずほ 瑞穂銀行 mizuho りそな resona ゆうちょ 郵貯 郵便貯金 JapanPost JPBank yucho'
    + ' 住信 スミシン SBI エスビーアイ NEOBANK ネオバンク docomo ドコモ PayPay ペイペイ 楽天 ラクテン rakuten ソニー sony auじぶん じぶん銀行 jibun セブン銀行 ローソン lawson イオン銀行 aeon 大和ネクスト GMO あおぞら aozora'
    + ' オリックス orix 新生銀行 shinsei みんなの銀行 ジャパンネット trunk トランク 商工中金 商工組合中央 農林中金 農林中央 信金中金 日本政策 citibank シティバンク HSBC SBJ JAバンク');
  // 金融機関の種類を表す語。実在するものが多く見分けられないため、銀行名には使えない
  var KINDS = list('信用金庫 シンヨウキンコ 信金 シンキン 信用組合 シンヨウクミアイ 信組 シンクミ 労働金庫 労金 ロウキン 農業協同組合 農協 ノウキョウ 漁業協同組合 漁協');
  // 名前の中心部分が同じ・ほとんど同じなら止める銀行（「銀行」は付けない）
  var CORES = list('みずほ りそな 埼玉りそな ゆうちょ セブン イオン ローソン ソニー 楽天 じぶん ペイペイ オリックス 新生 みんなの UI 三和 東京三菱 日本 日本政策投資 国際協力 整理回収 野村 ジャパンネット シティ スタンダードチャータード ドイツ ハナ 新韓 ウリィ 国民 中国工商 中国建設 バンコック'
    + ' 北海道 北洋 青森 みちのく 青森みちのく 秋田 北都 荘内 フィデア 山形 きらやか 岩手 東北 北日本 仙台 七十七 東邦 福島 大東 群馬 東和 足利 栃木 常陽 筑波 武蔵野 千葉 千葉興業 京葉 きらぼし 東京スター 東日本 東京都民 八千代 新東京 東京 横浜 神奈川'
    + ' 第四北越 第四 北越 大光 山梨中央 八十二 八十二長野 長野 北陸 富山 富山第一 北國 福井 福邦 静岡 スルガ 清水 静岡中央 愛知 あいち 名古屋 中京 大垣共立 十六 三十三 三重 第三 百五 滋賀 京都 近畿大阪 関西アーバン 関西みらい 池田泉州 池田 泉州 大正 南都 紀陽 但馬 みなと'
    + ' 鳥取 島根 山陰合同 中国 トマト 広島 もみじ 山口 西京 阿波 徳島 徳島大正 百十四 香川 伊予 愛媛 四国 高知 福岡 福岡中央 西日本シティ 筑邦 北九州 佐賀 佐賀共栄 十八 親和 十八親和 長崎 肥後 熊本 大分 豊和 宮崎 宮崎太陽 鹿児島 南日本 琉球 沖縄 沖縄海邦'
    + ' ホッカイドウ ホクヨウ チバ ヨコハマ シズオカ キョウト フクオカ ヒロシマ グンマ ジョウヨウ ハチジュウニ シチジュウシチ ホクリク スルガ ナゴヤ シンセイ ニホン トウキョウ オキナワ リュウキュウ'
    + ' chiba yokohama shizuoka kyoto fukuoka hiroshima suruga nagoya hokkaido okinawa');
  // これを足し引きしただけの名前は、同じ名前とみなす
  var FILL = list('株式会社 ホールディングス フィナンシャル グループ コーポレート ビジネス デジタル ダイレクト インターネット ネット オンライン 信託 新しい 新 中央 第一 日本 ジャパン 法人 本店 公式 business digital online net japan corporation co ltd inc the of').map(look).sort(function (a, b) { return b.length - a.length; });
  var BANKWORD = /銀行|ギンコウ|バンク|bank/g;
  var P = PARTS.map(function (w) { return [look(w), w]; }), K = KINDS.map(function (w) { return [look(w), w]; });
  var C = CORES.map(function (w) { return [look(w), w]; });
  // 摘要・名義用：「銀行」などの語と、「銀行」が付かない呼び名（会社名と紛れる語は入れない）
  var T = list('銀行 ギンコウ').concat(KINDS, list('三井住友 ミツイスミトモ SMBC SMTB 三菱UFJ ミツビシUFJ UFJ ユーエフジェイ MUFG みずほ Mizuho りそな Resona ゆうちょ 郵便貯金 JapanPost JPBank 住信 スミシン SBI NEOBANK ネオバンク あおぞら Aozora auじぶん じぶんBK セブンBK ローソンBK イオンBK 楽天BK RakutenBank SonyBank PayPayBank JAバンク 大和ネクスト 商工中金 ショウコウチュウキン 農林中金 ノウリンチュウキン シティバンク Citibank HSBC'))
    .map(function (w) { return [norm(w), w]; });
  var FICT = list('ヴェルディア銀行 ヴェルディアギンコウ Verdia銀行 サンプル銀行 デモ銀行 テスト銀行 架空銀行').map(norm);

  function find(t, L) { for (var i = 0; i < L.length; i++) if (L[i][0] && t.indexOf(L[i][0]) >= 0) return L[i][1]; return ''; }
  // 編集距離（隣り合う字の入れ替えも1回と数える）
  function dist(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; for (j = 1; j <= b.length; j++) d[i][j] = i ? 0 : j; }
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function near(t, L) {
    for (var i = 0; i < L.length; i++) {
      var w = L[i][0], n = Math.min(w.length, t.length);
      if (t === w || (n >= 3 && dist(t, w) <= (n >= 7 ? 2 : 1)) || (w.length === 2 && t.length === 2 && t[0] === w[1] && t[1] === w[0])) return L[i][1];
    }
    return '';
  }
  function strip(t) { FILL.forEach(function (f) { if (f) t = t.split(f).join(''); }); return t; }
  // 使える字だけにする（キリル文字など、見た目だけ同じ別の字を防ぐ）
  function badChar(s) { var r = /[^ぁ-ゖァ-ヺー一-龠々〇0-9A-Za-z 　・.&\-()（）]/.exec(String(s).normalize('NFKC')); return r ? r[0] : ''; }

  function issuer(s) {
    var t = look(s), c = t.replace(BANKWORD, ''), k = strip(c);
    return find(t, P) || find(t, K) || near(c, C) || (k ? near(k, C) || near(k, P) || near(c, P) : '一般的な語だけの銀行名');
  }
  function text(s, own) {
    var t = norm(s);
    FICT.concat(own && !issuer(own) ? [norm(own)] : []).forEach(function (f) { if (f) t = t.split(f).join('/'); });
    return find(t, T);
  }
  function branch(s, bank) {
    var t = look(s), c = strip(t.replace(/支店|出張所|営業部|営業所|センター/g, ''));
    return find(norm(s), T) || find(t, P) || find(look(String(bank || '') + s), P) || near(c, P);
  }
  // 銀行名・支店名の組をまとめて調べる。だめなら理由を返す
  function check(b) {
    var w;
    if (!b || typeof b.name !== 'string' || typeof b.branch !== 'string' || !b.name.trim() || !b.branch.trim()) return '銀行名と支店名を入力してください';
    if (b.name.length > 20 || b.branch.length > 14) return '銀行名は20文字、支店名は14文字までで入力してください';
    if ((w = badChar(b.name) || badChar(b.branch))) return '銀行名・支店名に使えない文字（' + w + '）が含まれています';
    if ((w = issuer(b.name))) return '銀行名「' + b.name + '」は、実在する金融機関の名前（' + w + '）と同じか、よく似ているため登録できません';
    if ((w = branch(b.branch, b.name))) return '支店名「' + b.branch + '」に、実在する金融機関の名前（' + w + '）と同じか、よく似た語が含まれるため登録できません';
    return '';
  }
  // 銀行コード・支店番号。銀行コードは実在するもの（数字4ケタで、公開一覧では最大9900）と重ならない範囲だけ。だめなら理由を返す
  function code(c) {
    if (!c || typeof c.bank !== 'string' || !/^(999\d|D\d{3})$/.test(c.bank)) return '銀行コードは、デモ専用の番号（9990〜9999 または D000〜D999）で入力してください。ほかの番号は実在する金融機関と重なるおそれがあるため登録できません';
    if (typeof c.branch !== 'string' || !/^\d{3}$/.test(c.branch)) return '支店番号は数字3ケタで入力してください';
    return '';
  }
  root.BankCheck = { check: check, code: code, issuer: issuer, branch: branch, text: text };
})(typeof window !== 'undefined' ? window : globalThis);

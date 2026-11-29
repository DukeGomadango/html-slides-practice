// ダイキングループの生産拠点(所在地を都市でまとめたもの)
//
// 出典: ダイキン工業 公式サイト「グループ会社一覧」の地域別ページ
//   https://www.daikin.com/locations/group/{east_asia,asia,europe,north_america,middle_east,latin_america,oceania,africa}
//   (2026-11-29 閲覧)。「Manufacturing Base」の印が付いた会社だけを拾い、一覧に書かれた住所の都市に置いた。
//   日本の4製作所の年・製品は https://www.daikin.co.jp/corporate/overview/summary/locations/jp/ の各ページ。
// 注意:
//   - 位置(緯度経度)は住所の都市のおおよその中心。工場の正確な位置ではない。
//   - 一覧の住所が本社・事務所のもの(例: リヤド、サンパウロ、ソウル)でも、そのまま置いている。
//   - 中国の空調工場は、この一覧には載っていない(中国は統括会社から中文サイトへのリンクだけ)。網羅ではない。
//   - africa のページには「Manufacturing Base」の印がある会社はなかった。

export const REGIONS = {
  jp:    '日本',
  ea:    '東アジア(日本以外)',
  sea:   '東南アジア',
  in:    'インド',
  me:    '中東・トルコ',
  eu:    '欧州',
  na:    '北米',
  south: '中南米・オセアニア',
};

// side: ラベルを最初に試す側(r / l / t / b)。重なる・はみ出すときは map.js がほかの側を試す
export const PLACES = [
  // ---- 日本 ----
  { id: 'sakai',    region: 'jp', name: '堺(大阪)',       lon: 135.48, lat: 34.57, side: 'l', companies: ['堺製作所 金岡工場・臨海工場'] },
  { id: 'settsu',   region: 'jp', name: '摂津(大阪)',     lon: 135.56, lat: 34.78, side: 'l', companies: ['淀川製作所'] },
  { id: 'kusatsu',  region: 'jp', name: '草津(滋賀)',     lon: 135.96, lat: 35.02, side: 'r', companies: ['滋賀製作所'] },
  { id: 'kamisu',   region: 'jp', name: '神栖(茨城)',     lon: 140.66, lat: 35.89, side: 'r', companies: ['鹿島製作所'] },

  // ---- 東アジア(日本以外) ----
  { id: 'suzhou',   region: 'ea', name: '蘇州(中国)',     lon: 120.63, lat: 31.26, side: 'l', companies: ['AAF China'] },
  { id: 'seoul',    region: 'ea', name: 'ソウル(韓国)',   lon: 127.04, lat: 37.50, side: 'r', companies: ['Daikin Advanced Materials Korea'] },
  { id: 'siheung',  region: 'ea', name: '始興(韓国)',     lon: 126.80, lat: 37.38, side: 'l', companies: ['Daikin Finetech Korea'] },
  { id: 'taipei',   region: 'ea', name: '台北(台湾)',     lon: 121.58, lat: 25.08, side: 'r', companies: ['Daikin Applied Systems (Taiwan)'] },

  // ---- 東南アジア ----
  { id: 'chonburi', region: 'sea', name: 'チョンブリ(タイ)', lon: 101.02, lat: 13.43, side: 'r', companies: ['Daikin Industries (Thailand)', 'Daikin Airconditioning (Thailand)'] },
  { id: 'rayong',   region: 'sea', name: 'ラヨーン(タイ)',   lon: 101.12, lat: 13.03, side: 'r', companies: ['Daikin Compressor Industries'] },
  { id: 'sbuloh',   region: 'sea', name: 'スンガイブロー(マレーシア)', lon: 101.58, lat: 3.21, side: 'r', companies: ['Daikin Malaysia'] },
  { id: 'shahalam', region: 'sea', name: 'シャーアラム(マレーシア)', lon: 101.52, lat: 3.07, side: 'l', companies: ['Daikin Electronic Devices Malaysia', 'Daikin Refrigeration Malaysia', 'Daikin Steel Malaysia', 'American Air Filter Manufacturing'] },
  { id: 'banting',  region: 'sea', name: 'バンティン(マレーシア)', lon: 101.50, lat: 2.81, side: 'b', companies: ['Daikin Refrigeration Malaysia'] },
  { id: 'bekasi',   region: 'sea', name: 'ブカシ(インドネシア)', lon: 107.15, lat: -6.33, side: 'r', companies: ['PT Daikin Industries Indonesia', 'PT Daikin Manufacturing Indonesia'] },

  // ---- インド ----
  { id: 'neemrana', region: 'in', name: 'ニムラナ(インド)', lon: 76.38, lat: 27.99, side: 'r', companies: ['Daikin Airconditioning India'] },

  // ---- 中東・トルコ ----
  { id: 'hendek',   region: 'me', name: 'ヘンデック(トルコ)', lon: 30.75, lat: 40.80, side: 'r', companies: ['Daikin Isitma Ve Sogutma Sistemleri(ダイキン・トルコ)'] },
  { id: 'riyadh',   region: 'me', name: 'リヤド(サウジアラビア)', lon: 46.68, lat: 24.71, side: 'l', companies: ['Daikin Airconditioning Saudi Arabia'] },
  { id: 'dubai',    region: 'me', name: 'ドバイ(UAE)', lon: 55.06, lat: 25.01, side: 'r', companies: ['Daikin Middle East and Africa'] },

  // ---- 欧州 ----
  { id: 'oostende',  region: 'eu', name: 'オーステンデ(ベルギー)', lon: 2.92, lat: 51.22, side: 'b', companies: ['Daikin Europe N.V.'] },
  { id: 'oss',       region: 'eu', name: 'オス(オランダ)',       lon: 5.52, lat: 51.76, side: 'r', companies: ['Daikin Chemical Netherlands'] },
  { id: 'cramlington', region: 'eu', name: 'クラムリントン(英国)', lon: -1.59, lat: 55.08, side: 'l', companies: ['Daikin Applied (UK)'] },
  { id: 'dartford',  region: 'eu', name: 'ダートフォード(英国)', lon: 0.22, lat: 51.45, side: 'l', companies: ['J&E Hall International'] },
  { id: 'plzen',     region: 'eu', name: 'プルゼニ(チェコ)',     lon: 13.37, lat: 49.74, side: 'r', companies: ['Daikin Industries Czech Republic'] },
  { id: 'brno',      region: 'eu', name: 'ブルノ(チェコ)',       lon: 16.61, lat: 49.20, side: 'r', companies: ['Daikin Device Czech Republic'] },
  { id: 'guglingen', region: 'eu', name: 'ギューグリンゲン(ドイツ)', lon: 9.00, lat: 49.07, side: 'r', companies: ['Daikin Manufacturing Germany'] },
  { id: 'rottenmann', region: 'eu', name: 'ロッテンマン(オーストリア)', lon: 14.36, lat: 47.52, side: 'r', companies: ['AHT Cooling Systems'] },
  { id: 'pierrebenite', region: 'eu', name: 'ピエール=ベニット(フランス)', lon: 4.82, lat: 45.70, side: 'l', companies: ['Daikin Chemical France'] },
  { id: 'parabiago', region: 'eu', name: 'パラビアーゴ(イタリア)', lon: 8.95, lat: 45.56, side: 't', companies: ['Duplomatic MS'] },
  { id: 'collebeato', region: 'eu', name: 'コッレベアート(イタリア)', lon: 10.21, lat: 45.58, side: 'r', companies: ['Daikin Compounding Italy'] },
  { id: 'pegognaga', region: 'eu', name: 'ペゴニャーガ(イタリア)', lon: 10.86, lat: 44.99, side: 'b', companies: ['Zanotti'] },
  { id: 'ariccia',   region: 'eu', name: 'アリッチャ(イタリア)', lon: 12.67, lat: 41.72, side: 'r', companies: ['Daikin Applied Europe'] },

  // ---- 北米 ----
  { id: 'plymouth', region: 'na', name: 'プリマス(ミネソタ州)', lon: -93.46, lat: 45.01, side: 'r', companies: ['Daikin Applied Americas'] },
  { id: 'waller',   region: 'na', name: 'ウォーラー(テキサス州)', lon: -95.93, lat: 30.06, side: 'r', companies: ['Daikin Comfort Technologies North America(Daikin Texas Technology Park)'] },
  { id: 'decatur',  region: 'na', name: 'ディケーター(アラバマ州)', lon: -86.98, lat: 34.61, side: 'r', companies: ['Daikin America(Decatur Plant)', 'MDA Manufacturing'] },
  { id: 'hanover',  region: 'na', name: 'ハノーバー(マサチューセッツ州)', lon: -70.81, lat: 42.11, side: 'r', companies: ['Cri-Tech'] },

  // ---- 中南米・オセアニア ----
  { id: 'saopaulo', region: 'south', name: 'サンパウロ(ブラジル)', lon: -46.72, lat: -23.57, side: 'r', companies: ['Daikin Ar Condicionado Brasil'] },
  { id: 'sydney',   region: 'south', name: 'シドニー(オーストラリア)', lon: 150.92, lat: -33.92, side: 'l', companies: ['Daikin Australia'] },
];

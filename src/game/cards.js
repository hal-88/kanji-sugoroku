// カード26種の中身と、カードの絵
// kind: move（進む）／attack（こうげき）／counter（反撃＝あいての番に使う）／magic（ふしぎ）
// target: one（あいて1人をえらぶ）／ahead（自分より前の人全員）
// hold: 使えない。手札に もっているだけで はたらくカード（ふしぎなたまご）
import { rand } from './rng.js';
export const CARDS = {
  dice2:   { name: 'ふたつぶり',     kind: 'move',    price: 30, weight: 14, desc: 'サイコロを 2こ ふって、合計で 進む' },
  dice3:   { name: 'みっつぶり',     kind: 'move',    price: 60, weight: 6,  desc: 'サイコロを 3こ ふって、合計で 進む' },
  lucky6:  { name: 'ラッキー6',      kind: 'move',    price: 25, weight: 10, desc: 'ふった サイコロが かならず 6 になる' },
  jump:    { name: 'ひとっとび',     kind: 'move',    price: 25, weight: 12, desc: 'すぐに 3マス 進む（そのあと サイコロも ふれる）' },
  pick:    { name: 'えらべるサイコロ', kind: 'move',  price: 30, weight: 8,  desc: 'サイコロの 目を 1〜6から 自分で えらべる' },
  warp:    { name: 'おいつきワープ', kind: 'move',    price: 60, weight: 5,  desc: 'いちばん前の 人の すぐ うしろへ ワープ（そのあと サイコロも ふれる）' },
  attack:  { name: 'じゃまだて',     kind: 'attack',  price: 20, weight: 12, desc: 'あいて 1人を 3マス もどす', target: 'one' },
  stop:    { name: 'とおせんぼ',     kind: 'attack',  price: 30, weight: 8,  desc: 'あいて 1人を 1回 休みに する', target: 'one' },
  thief:   { name: 'ポイントどろぼう', kind: 'attack', price: 25, weight: 10, desc: 'あいて 1人の ポイントを 20 うばう', target: 'one' },
  bomb:    { name: 'ばくだん',       kind: 'attack',  price: 50, weight: 4,  desc: '自分より 前にいる 人 全員を 5マス もどす', target: 'ahead' },
  swap:    { name: 'いれかえ',       kind: 'attack',  price: 80, weight: 6,  desc: 'あいて 1人と、いる 場所を 入れかえる', target: 'one' },
  snatch:  { name: 'カードどろぼう', kind: 'attack',  price: 30, weight: 8,  desc: 'あいて 1人の カードを 1まい うばう（なにが とれるかは おたのしみ）', target: 'one' },
  guard:   { name: 'おまもり',       kind: 'counter', price: 20, weight: 12, desc: 'こうげきされた とき、1回 ふせぐ' },
  reflect: { name: 'はねかえし',     kind: 'counter', price: 40, weight: 6,  desc: 'こうげきされた とき、あいてに はね返す' },
  hint:    { name: 'ヒントめがね',   kind: 'magic',   price: 15, weight: 9,  desc: 'この番の 問題で、読みの さいしょの 1文字が 見える' },
  draw:    { name: 'くじびき',       kind: 'magic',   price: 35, weight: 8,  desc: 'カードを 2まい ひける' },
  kakusu:  { name: '画数ダッシュ',   kind: 'move',    price: 30, weight: 8,  desc: '漢字を 3つから 1つ えらぶ。その 画数の 一の位が サイコロの 目に なる（9画なら 9マス、20画なら 0マス）' },
  hatashi: { name: 'はたしじょう',   kind: 'magic',   price: 20, weight: 8,  desc: 'あいて 1人と けっとうする。どこに いても できて、ことわれない。勝ったら さらに 3マス 進む。負けても もどらない', target: 'one' },
  relay:   { name: 'どっかんリレー', kind: 'attack',  price: 20, weight: 6,  desc: 'あいて 1人に ばくだんを つける。もっている 人が 問題に 正解すると、つぎの 人へ（3人いじょうなら 使った人は とばす）。いつか ばくはつして 5マス もどる', target: 'one' },
  unique:  { name: 'かぶったらダメ！', kind: 'magic', price: 20, weight: 8,  desc: '全員が こっそり 1〜5を えらぶ。だれとも かぶらなかった 人だけ、その数だけ 進む。使った人は 2ばい 進む' },
  egg:     { name: 'ふしぎなたまご', kind: 'magic',   price: 35, weight: 8,  desc: 'もったまま 自分の番に 3問 正解すると、なにかが かえる', hold: true, left: 3 },
  egg1:    { name: 'ふしぎなたまご', kind: 'magic',   price: 35, weight: 0,  desc: 'ひびが 入ってきた。あと 2問 正解で かえる', hold: true, left: 2 },
  egg2:    { name: 'ふしぎなたまご', kind: 'magic',   price: 35, weight: 0,  desc: 'もうすぐ かえる！ あと 1問 正解', hold: true, left: 1 },
  ijiwaru: { name: 'いじわる出題',   kind: 'attack',  price: 10, weight: 8,  desc: 'あいて 1人の つぎの番の 問題を、3つの 漢字から えらぶ。まちがえたら あいては 4マス もどる。ただし 正解されると、あいてに ＋10ポイント', target: 'one' },
  doko:    { name: 'どこまでいける？', kind: 'move',  price: 35, weight: 6,  desc: 'サイコロの かわりに、問題を つづけて 読む。1問 正解で ＋2マス（5問まで）。やめるまえに まちがえると 0マス' },
  ana:     { name: 'おとしあな',     kind: 'magic',   price: 20, weight: 8,  desc: '今 いる マスと うしろ 2マスに あなを ほる。止まった 人は おちて 4マス もどり、自分に 20ポイント くれる（自分は おちない）' },
  present: { name: 'びっくりプレゼント', kind: 'magic', price: 20, weight: 8, desc: '箱に「30ポイント」か「3マス もどる ワナ」を こっそり 入れて わたす。あいては「あける」か「かえす」。あいてが ひっかかったら、自分が 3マス 進む', target: 'one' },
  hippari: { name: 'ひっぱりあげる', kind: 'magic',   price: 15, weight: 8,  desc: 'いちばん うしろの 人を 5マス 進めて、おれいに 30ポイント もらう' },
};
// 山札・お店に 出てくるカード（そだったたまごは 出てこない）
export const CARD_IDS = Object.keys(CARDS).filter(id => CARDS[id].weight > 0);
/** 自分の番に「使う」ことが できるカードか */
export const canPlay = id => CARDS[id].kind !== 'counter' && !CARDS[id].hold;
/** たまごの つぎの すがた（null＝かえる） */
export const eggNext = id => ({ egg: 'egg1', egg1: 'egg2', egg2: null })[id];
export const HAND_MAX = 3;
const KIND = { move: '進む', attack: 'こうげき', counter: '反撃', magic: 'ふしぎ' };

export function drawCard() {
  const total = CARD_IDS.reduce((a, id) => a + CARDS[id].weight, 0);
  let r = rand() * total;
  for (const id of CARD_IDS) { r -= CARDS[id].weight; if (r <= 0) return id; }
  return 'dice2';
}
// お店にならべる3まい（同じものは出さない）
export function shopItems(n = 3) {
  const out = [];
  while (out.length < n) { const id = drawCard(); if (!out.includes(id)) out.push(id); }
  return out;
}
export function timingText(id) {
  const c = CARDS[id];
  if (c.kind === 'counter') return 'あいての番に、こうげきされたら 使える';
  if (id === 'dice2' || id === 'dice3' || id === 'lucky6') return '使うと すぐ サイコロを ふる';
  if (id === 'pick') return '使うと すぐ 目を えらぶ';
  if (id === 'kakusu') return '使うと すぐ 漢字を えらぶ（10秒）';
  if (id === 'doko') return '使うと すぐ 問題が はじまる（サイコロと ポイントは なし）';
  if (c.hold) return `もっているだけで いいよ。あと ${c.left}問 正解で かえる`;
  return '使ったあと、サイコロを ふる';
}

/* ---------- 絵 ---------- */
const PIPS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const mini = v => `<span class="md ${v === 1 ? 'one' : ''}">${PIPS[v].map(p => `<i style="grid-area:${Math.ceil(p / 3)}/${(p - 1) % 3 + 1}"></i>`).join('')}</span>`;
export const miniDie = mini;
const svg = inner => `<svg viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`;
const INK = '#2B2233';
const eggSvg = crack => svg(`<path d="M32 5 C46 5 54 26 54 38 C54 51 44 60 32 60 C20 60 10 51 10 38 C10 26 18 5 32 5 Z" fill="#FFF3D6" stroke="${INK}" stroke-width="4"/>
    <circle cx="24" cy="22" r="4.5" fill="#B57BFF"/><circle cx="41" cy="25" r="5.5" fill="#7FD8B0"/><circle cx="20" cy="46" r="5" fill="#FF8FA8"/><circle cx="39" cy="49" r="4" fill="#B57BFF"/>${crack}`);
const ART = {
  dice2: `<span class="md-row">${mini(3)}${mini(5)}</span>`,
  dice3: `<span class="md-row three">${mini(2)}${mini(6)}${mini(4)}</span>`,
  lucky6: `<span class="md-row">${mini(6)}</span><span class="spark s1">✦</span><span class="spark s2">✦</span>`,
  jump: svg(`<path d="M10 52 Q30 2 52 38" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
    <path d="M40 36 L54 42 L56 27" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="22" y="60" font-size="20" font-weight="900" fill="${INK}" font-family="Mochiy Pop One, sans-serif">+3</text>`),
  attack: svg(`<path d="M54 52 Q34 2 12 38" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
    <path d="M24 36 L10 42 L8 27" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="24" y="60" font-size="20" font-weight="900" fill="${INK}" font-family="Mochiy Pop One, sans-serif">−3</text>`),
  stop: svg(`<polygon points="22,6 42,6 58,22 58,42 42,58 22,58 6,42 6,22" fill="#FF5C7A" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <text x="32" y="43" text-anchor="middle" font-size="28" font-weight="900" fill="#fff" font-family="Zen Maru Gothic, sans-serif">休</text>`),
  thief: svg(`<circle cx="30" cy="34" r="22" fill="#FFD45C" stroke="${INK}" stroke-width="4"/>
    <circle cx="30" cy="34" r="15" fill="none" stroke="#E8A100" stroke-width="3"/>
    <text x="30" y="44" text-anchor="middle" font-size="26" font-weight="900" fill="${INK}" font-family="Mochiy Pop One, sans-serif">P</text>
    <path d="M44 10 L58 10 M52 4 L58 10 L52 16" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`),
  bomb: svg(`<circle cx="28" cy="38" r="20" fill="#3B3345" stroke="${INK}" stroke-width="4"/>
    <circle cx="21" cy="31" r="5" fill="#fff" opacity=".55"/>
    <rect x="34" y="14" width="10" height="9" rx="2" transform="rotate(35 39 18)" fill="#8A7F96" stroke="${INK}" stroke-width="3"/>
    <path d="M42 14 Q48 6 54 10" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M56 3 L58 9 L63 8 L59 12 L62 17 L56 14 L53 18 L53 12 L48 10 L53 8 Z" fill="#FFB020" stroke="${INK}" stroke-width="2"/>`),
  guard: svg(`<path d="M32 5 L55 13 V30 C55 46 45 55 32 60 C19 55 9 46 9 30 V13 Z" fill="#9FD4FF" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M32 14 L46 19 V31 C46 41 40 47 32 51 C24 47 18 41 18 31 V19 Z" fill="#fff" opacity=".7"/>
    <path d="M24 33 L30 39 L41 26" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
  reflect: svg(`<path d="M14 54 V28 A16 16 0 0 1 46 28 V40" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
    <path d="M36 34 L46 46 L56 34" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M8 10 L14 16 M20 6 L20 14 M4 22 L12 22" stroke="#FFB020" stroke-width="4" stroke-linecap="round"/>`),
  pick: svg(`<rect x="10" y="10" width="44" height="44" rx="10" fill="#fff" stroke="${INK}" stroke-width="4"/>
    <text x="32" y="46" text-anchor="middle" font-size="34" font-weight="900" fill="#E0242B" font-family="Mochiy Pop One, sans-serif">?</text>
    <path d="M46 40 L46 58 L50 54 L53 61 L57 59 L54 52 L60 52 Z" fill="#FFD45C" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`),
  warp: svg(`<ellipse cx="32" cy="40" rx="26" ry="12" fill="#B57BFF" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="32" cy="40" rx="16" ry="7" fill="#7A4FD6" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="32" cy="40" rx="7" ry="3" fill="#2B2233"/>
    <path d="M32 30 V6 M22 15 L32 5 L42 15" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`),
  swap: svg(`<path d="M10 24 H48" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
    <path d="M38 13 L50 24 L38 35" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M54 44 H16" fill="none" stroke="#FF5C7A" stroke-width="7" stroke-linecap="round"/>
    <path d="M26 33 L14 44 L26 55" fill="none" stroke="#FF5C7A" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`),
  snatch: svg(`<rect x="8" y="14" width="26" height="36" rx="5" transform="rotate(-12 21 32)" fill="#FF8FA8" stroke="${INK}" stroke-width="4"/>
    <text x="21" y="40" text-anchor="middle" transform="rotate(-12 21 32)" font-size="18" font-weight="900" fill="#fff" font-family="Mochiy Pop One, sans-serif">?</text>
    <path d="M38 34 Q50 34 56 22" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    <path d="M46 20 L57 20 L57 31" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`),
  hint: svg(`<circle cx="18" cy="34" r="12" fill="#E6F6FF" stroke="${INK}" stroke-width="4.5"/>
    <circle cx="46" cy="34" r="12" fill="#E6F6FF" stroke="${INK}" stroke-width="4.5"/>
    <path d="M30 32 Q32 28 34 32" fill="none" stroke="${INK}" stroke-width="4"/>
    <text x="18" y="40" text-anchor="middle" font-size="15" font-weight="900" fill="${INK}" font-family="Zen Maru Gothic, sans-serif">あ</text>
    <path d="M52 8 L54 14 L60 16 L54 18 L52 24 L50 18 L44 16 L50 14 Z" fill="#FFD45C" stroke="${INK}" stroke-width="2"/>`),
  draw: svg(`<rect x="8" y="26" width="48" height="32" rx="6" fill="#B57BFF" stroke="${INK}" stroke-width="4"/>
    <rect x="20" y="24" width="24" height="7" rx="3.5" fill="${INK}"/>
    <rect x="22" y="4" width="13" height="24" rx="3" transform="rotate(-14 28 16)" fill="#fff" stroke="${INK}" stroke-width="3"/>
    <rect x="31" y="6" width="13" height="22" rx="3" transform="rotate(12 37 16)" fill="#FFD45C" stroke="${INK}" stroke-width="3"/>
    <text x="32" y="51" text-anchor="middle" font-size="16" font-weight="900" fill="#fff" font-family="Mochiy Pop One, sans-serif">+2</text>`),
  kakusu: svg(`<rect x="5" y="7" width="40" height="40" rx="6" fill="#fff" stroke="${INK}" stroke-width="4"/>
    <path d="M25 10 V44 M8 27 H42" stroke="#D9D2E0" stroke-width="2" stroke-dasharray="3 3"/>
    <path d="M14 19 H36 M25 13 V38 M23 23 Q19 32 12 36 M27 23 Q31 32 38 36" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="47" cy="46" r="14" fill="#FFD45C" stroke="${INK}" stroke-width="4"/>
    <text x="47" y="53" text-anchor="middle" font-size="19" font-weight="900" fill="#E0242B" font-family="Mochiy Pop One, sans-serif">7</text>`),
  hatashi: svg(`<rect x="13" y="5" width="38" height="54" rx="3" fill="#FFF8E6" stroke="${INK}" stroke-width="4"/>
    <path d="M32 7 V57" stroke="#E5D9BC" stroke-width="2.5"/>
    <text x="32" y="29" text-anchor="middle" font-size="22" font-weight="900" fill="${INK}" font-family="Zen Maru Gothic, sans-serif">勝</text>
    <text x="32" y="52" text-anchor="middle" font-size="22" font-weight="900" fill="#E0242B" font-family="Zen Maru Gothic, sans-serif">負</text>`),
  relay: svg(`<circle cx="26" cy="36" r="16" fill="#3B3345" stroke="${INK}" stroke-width="4"/>
    <circle cx="20" cy="30" r="4" fill="#fff" opacity=".55"/>
    <path d="M36 22 Q40 14 46 16" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M48 7 L50 13 L56 12 L52 17 L55 22 L49 20 L45 24 L45 18 L40 15 L46 13 Z" fill="#FFB020" stroke="${INK}" stroke-width="2"/>
    <path d="M10 58 H50" fill="none" stroke="#FF5C7A" stroke-width="6" stroke-linecap="round"/>
    <path d="M44 49 L55 58 L44 63" fill="none" stroke="#FF5C7A" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M50 34 H60 M49 42 H56" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`),
  unique: svg(`<rect x="4" y="16" width="24" height="32" rx="5" transform="rotate(-8 16 32)" fill="#D9D2E0" stroke="${INK}" stroke-width="3.5"/>
    <text x="16" y="40" text-anchor="middle" transform="rotate(-8 16 32)" font-size="20" font-weight="900" fill="${INK}" font-family="Mochiy Pop One, sans-serif">3</text>
    <rect x="36" y="16" width="24" height="32" rx="5" transform="rotate(8 48 32)" fill="#D9D2E0" stroke="${INK}" stroke-width="3.5"/>
    <text x="48" y="40" text-anchor="middle" transform="rotate(8 48 32)" font-size="20" font-weight="900" fill="${INK}" font-family="Mochiy Pop One, sans-serif">3</text>
    <path d="M20 18 L44 46 M44 18 L20 46" stroke="#E0242B" stroke-width="7" stroke-linecap="round"/>`),
  egg: eggSvg(''),
  egg1: eggSvg(`<path d="M13 34 L21 30 L26 37 L33 31" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`),
  egg2: eggSvg(`<path d="M12 35 L20 29 L27 38 L35 29 L42 38 L52 31" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M27 38 L24 47 M35 29 L38 20" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <path d="M4 20 L10 23 M60 20 L54 23 M4 48 L10 46 M60 48 L54 46" stroke="#FFB020" stroke-width="4" stroke-linecap="round"/>`),
  ijiwaru: svg(`<rect x="7" y="17" width="42" height="42" rx="6" fill="#fff" stroke="${INK}" stroke-width="4"/>
    <text x="28" y="50" text-anchor="middle" font-size="32" font-weight="900" fill="${INK}" font-family="Zen Maru Gothic, sans-serif">難</text>
    <path d="M33 19 L30 3 L41 11 Q46 9 51 11 L62 3 L59 20 Q61 34 46 35 Q31 34 33 19 Z" fill="#B57BFF" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M38 17 L43 20 M54 17 L49 20" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <path d="M40 25 Q46 31 52 25" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`),
  doko: svg(`<path d="M5 58 V46 H18 V35 H31 V24 H44 V13 H58 V58 Z" fill="#7FD8B0" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <text x="38" y="52" text-anchor="middle" font-size="19" font-weight="900" fill="${INK}" font-family="Mochiy Pop One, sans-serif">+2</text>
    <path d="M7 34 L25 14 M13 12 L26 13 L26 26" fill="none" stroke="#E0242B" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`),
  ana: svg(`<ellipse cx="32" cy="47" rx="28" ry="13" fill="#C99A62" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="32" cy="47" rx="19" ry="7.5" fill="${INK}"/>
    <path d="M32 5 V32 M21 22 L32 34 L43 22" fill="none" stroke="#E0242B" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M8 26 L13 31 M56 26 L51 31" stroke="#FFB020" stroke-width="4" stroke-linecap="round"/>`),
  present: svg(`<rect x="9" y="29" width="46" height="30" rx="4" fill="#FF8FA8" stroke="${INK}" stroke-width="4"/>
    <rect x="5" y="19" width="54" height="13" rx="4" fill="#FF5C7A" stroke="${INK}" stroke-width="4"/>
    <path d="M32 19 Q13 17 17 7 Q24 1 32 19 Q40 1 47 7 Q51 17 32 19 Z" fill="#FFD45C" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <text x="32" y="54" text-anchor="middle" font-size="21" font-weight="900" fill="#fff" stroke="${INK}" stroke-width="3" paint-order="stroke" font-family="Mochiy Pop One, sans-serif">?</text>`),
  hippari: svg(`<circle cx="50" cy="15" r="10" fill="#FFD45C" stroke="${INK}" stroke-width="4"/>
    <circle cx="15" cy="47" r="10" fill="#9FD4FF" stroke="${INK}" stroke-width="4"/>
    <path d="M42 24 L23 40" stroke="#C99A62" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 8"/>
    <path d="M42 24 L23 40" stroke="${INK}" stroke-width="2.5"/>
    <path d="M7 32 V11 M1 18 L7 10 L14 18" fill="none" stroke="#E0242B" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="45" y="58" text-anchor="middle" font-size="19" font-weight="900" fill="${INK}" font-family="Mochiy Pop One, sans-serif">+5</text>`),
};

export function cardHTML(id, { cls = '', price = false, i = null, disabled = false } = {}) {
  const c = CARDS[id];
  return `<div class="kcard k-${c.kind} ${cls} ${disabled ? 'off' : ''}" data-id="${id}"${i !== null ? ` data-i="${i}"` : ''} title="${c.name}：${c.desc}">
    <span class="kc-kind">${KIND[c.kind]}</span>
    <span class="kc-art">${ART[id]}</span>
    <span class="kc-name ${c.name.length > 5 ? 'long' : ''}">${c.name}</span>
    ${price ? `<span class="kc-price">${c.price}<small>P</small></span>` : ''}
  </div>`;
}
export const backHTML = (cls = '') => `<div class="kcard back ${cls}"><span class="kc-q">？</span></div>`;

/* ---------- 大きい絵（たまごから 出てくるもの・プレゼント） ---------- */
const big = inner => `<svg viewBox="0 0 120 100" aria-hidden="true">${inner}</svg>`;
const shell = `<path d="M30 78 Q30 96 60 96 Q90 96 90 78 L82 70 L74 79 L66 70 L58 79 L50 70 L42 79 L36 71 Z" fill="#FFF3D6" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><circle cx="46" cy="87" r="3.5" fill="#B57BFF"/><circle cx="72" cy="88" r="4" fill="#7FD8B0"/>`;
export const HATCH_ART = {
  dash: big(`<path d="M50 40 Q30 28 24 44 Q32 58 50 56 Z" fill="#4DA3FF" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><ellipse cx="64" cy="50" rx="26" ry="28" fill="#6FC3FF" stroke="${INK}" stroke-width="4"/><path d="M60 23 Q56 10 66 12 Q70 4 76 14 Q72 18 70 23" fill="#FF6B7A" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><circle cx="72" cy="42" r="6" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="74" cy="42" r="2.6" fill="${INK}"/><path d="M87 44 L104 50 L87 57 Z" fill="#FFB020" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><path d="M6 34 H18 M2 52 H16 M8 68 H20" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>${shell}`),
  points: big(`<g stroke="${INK}" stroke-width="4" fill="#FFD23F"><circle cx="42" cy="58" r="17"/><circle cx="78" cy="58" r="17"/><circle cx="60" cy="38" r="20"/></g><text x="60" y="47" text-anchor="middle" font-size="25" font-weight="900" fill="${INK}">P</text><path d="M22 20 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 Z M98 12 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3 Z" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>${shell}`),
  cards: big(`<g stroke="${INK}" stroke-width="4"><rect x="26" y="16" width="36" height="52" rx="7" fill="#B57BFF" transform="rotate(-14 44 42)"/><rect x="58" y="16" width="36" height="52" rx="7" fill="#FF8FA8" transform="rotate(14 76 42)"/></g><g fill="#fff" font-size="26" font-weight="900" text-anchor="middle"><text x="43" y="51" transform="rotate(-14 44 42)">？</text><text x="77" y="51" transform="rotate(14 76 42)">？</text></g>${shell}`),
  monster: big(`<path d="M34 34 L28 12 L46 24 Z M86 34 L92 12 L74 24 Z" fill="#FFD23F" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M28 84 Q22 22 60 22 Q98 22 92 84 Z" fill="#7FD36B" stroke="${INK}" stroke-width="4"/><circle cx="47" cy="44" r="9" fill="#fff" stroke="${INK}" stroke-width="3.5"/><circle cx="73" cy="44" r="9" fill="#fff" stroke="${INK}" stroke-width="3.5"/><circle cx="49" cy="45" r="3.5" fill="${INK}"/><circle cx="71" cy="45" r="3.5" fill="${INK}"/><path d="M42 59 H78 Q76 74 60 74 Q44 74 42 59 Z" fill="#E0242B" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><path d="M47 60 l4 7 l4 -7 M65 60 l4 7 l4 -7" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>${shell}`),
  boiled: big(`<path d="M60 10 C80 10 92 38 92 58 C92 80 78 92 60 92 C42 92 28 80 28 58 C28 38 40 10 60 10 Z" fill="#fff" stroke="${INK}" stroke-width="4"/><circle cx="60" cy="60" r="18" fill="#FFB020" stroke="#E88A00" stroke-width="3"/><path d="M52 53 Q56 48 62 49" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`),
};
const giftBox = `<rect x="24" y="52" width="72" height="42" rx="6" fill="#FF8FA8" stroke="${INK}" stroke-width="4"/><rect x="54" y="52" width="12" height="42" fill="#FFD45C" stroke="${INK}" stroke-width="3"/>`;
export const GIFT_ART = {
  box: big(`${giftBox}<rect x="17" y="36" width="86" height="18" rx="6" fill="#FF5C7A" stroke="${INK}" stroke-width="4"/><rect x="53" y="36" width="14" height="18" fill="#FFD45C" stroke="${INK}" stroke-width="3"/><path d="M60 36 Q28 34 34 15 Q48 6 60 36 Q72 6 86 15 Q92 34 60 36 Z" fill="#FFD45C" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`),
  points: big(`<g stroke="${INK}" stroke-width="4" fill="#FFD23F"><circle cx="38" cy="40" r="15"/><circle cx="82" cy="40" r="15"/><circle cx="60" cy="28" r="20"/></g><text x="60" y="37" text-anchor="middle" font-size="25" font-weight="900" fill="${INK}">P</text>${giftBox}`),
  trap: big(`<path d="M60 56 L48 50 L72 44 L48 38 L66 32" fill="none" stroke="#8A7F96" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M42 18 Q42 3 60 4 Q80 4 80 19 Q80 33 62 33 L50 33 Q46 30 47 27 Q38 27 42 18 Z" fill="#E0242B" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M58 12 Q66 10 70 15" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M26 14 L34 19 M22 30 L32 30 M96 14 L88 19 M99 30 L90 30" stroke="#FFB020" stroke-width="5" stroke-linecap="round"/>${giftBox}`),
};

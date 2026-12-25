// 決闘の ミニゲーム（2026-12-25 に 足した 3つ）の 問題づくり
//   漢字つなひき／画数じゅんばんタッチ／部首なかまさがし
// 運は かならず rand()（オンラインで みんなの iPad が 同じ 問題に なるように）。画面の ことは game.js
import { rand } from './rng.js';
import { QUESTIONS, normalize } from './questions.js';
import { STROKES } from '../data/strokes.js';
import { LIST, B } from './duel.js';

const pick = a => a[Math.floor(rand() * a.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const isKanji = c => c >= '一' && c <= '鿿';

/* ---------- 漢字つなひき：ことばと 読みを 見せて「あってる／ちがう」 ---------- */
// ぜんぶの 問題（読みを ならした 形と 長さは 先に 作って おく）
const ALLQ = Object.values(QUESTIONS).flat().map(x => ({ kanji: x.kanji, yomi: x.yomi, norm: normalize(x.yomi), len: Array.from(x.yomi).length }));
// ちがう 読み：同じ 漢字を ふくむ べつの ことばの 読み（温度 → おんせん）か、長さの 近い 読み
function wrongYomi(q) {
  const ok = normalize(q.yomi), len = Array.from(q.yomi).length;
  const chars = Array.from(q.kanji).filter(isKanji);
  const other = ALLQ.filter(x => x.kanji !== q.kanji && x.norm !== ok);
  const near = other.filter(x => chars.some(c => x.kanji.includes(c)));
  const far = other.filter(x => Math.abs(x.len - len) <= 1);
  const from = near.length && rand() < 0.6 ? near : far.length ? far : other;
  return pick(from).yomi;
}
// 2人ぶんの 問題（n問ずつ・同じ ことばは 出ない）。{ kanji, yomi＝正しい 読み, show＝見せる 読み, ok＝見せた 読みが 正しいか }
export function tugQuestions(grade, n) {
  const pool = shuffle((QUESTIONS[grade] || QUESTIONS[4]).slice());
  const list = from => {
    let last = null, run = 0;
    return from.map(q => {
      let ok = rand() < 0.5;
      if (ok === last && run >= 3) ok = !ok;   // 同じ 答えが 4回 つづかない ように
      run = ok === last ? run + 1 : 1;
      last = ok;
      return { kanji: q.kanji, yomi: q.yomi, show: ok ? q.yomi : wrongYomi(q), ok };
    });
  };
  return [list(pool.slice(0, n)), list(pool.slice(n, n * 2))];
}

/* ---------- 画数じゅんばんタッチ：4つの 漢字を 画数の 少ない じゅんに ---------- */
export const KAKU_GAP = 3;   // 画数は 3画いじょう はなす（見た目でも だいたい わかる ように）
// { tiles: [{ k＝漢字, n＝画数 }]（まぜてある）, need: 正しい じゅんの 番号 }。used＝もう 出た 漢字
export function strokeRound(grade, used = new Set()) {
  const table = STROKES[grade] || STROKES[4];
  const counts = Object.keys(table).map(Number).sort((x, y) => x - y);
  const build = ns => {
    const tiles = [];
    for (const n of ns) {
      const ks = Array.from(table[n]).filter(k => !used.has(k));
      if (!ks.length) return null;
      tiles.push({ k: pick(ks), n });
    }
    shuffle(tiles);
    return { tiles, need: tiles.map((_, i) => i).sort((x, y) => tiles[x].n - tiles[y].n) };
  };
  for (let t = 0; t < 300; t++) {
    const ns = shuffle(counts.slice()).slice(0, 4).sort((x, y) => x - y);
    if (ns.some((x, i) => i && x - ns[i - 1] < KAKU_GAP)) continue;
    const r = build(ns);
    if (r) return r;
  }
  // どうしても できない とき：小さい ほうから 3画いじょう あけて 4つ
  const ns = [];
  for (const n of counts) if (!ns.length || n - ns[ns.length - 1] >= KAKU_GAP) { ns.push(n); if (ns.length === 4) break; }
  used.clear();
  return build(ns);
}

/* ---------- 部首なかまさがし：8まいから その 部首の 漢字を 3つ ---------- */
export const NAKAMA_NEED = 3, NAKAMA_TILES = 8;
const RAD_OF = new Map(Object.values(LIST).flat().map(([k, b]) => [k, b]));   // 漢字 → 部首
// { key, glyph＝部首の 字, name＝部首の 名前, tiles: [{ k, hit }]（まぜてある）, need: あたりの 番号 }。used＝もう 出た 部首
export function nakamaRound(grade, used = new Set()) {
  const pool = [3, 4, 5, 6].filter(g => g <= Math.max(4, grade)).flatMap(g => LIST[g]);   // その 学年までの 漢字
  const by = {};
  for (const e of pool) (by[e[1]] ||= []).push(e);
  const keys = Object.keys(by).filter(b => by[b].length >= NAKAMA_NEED);
  const fresh = keys.filter(b => !used.has(b));
  const key = pick(fresh.length ? fresh : keys);
  const [glyph, name] = B[key];
  const hits = shuffle(by[key].slice()).slice(0, NAKAMA_NEED);
  // まぎらわしい はずれは 入れない：のこりの 部分が その 部首と 同じ 形（休 の 木）・のこりの 部分の 部首が それ（億 の 意）
  const others = shuffle(pool.filter(([, b, r]) => b !== key && B[b][0] !== glyph && r !== glyph && r !== key && RAD_OF.get(r) !== key));
  const tiles = shuffle([...hits, ...others.slice(0, NAKAMA_TILES - NAKAMA_NEED)].map(([k, b]) => ({ k, hit: b === key })));
  return { key, glyph, name, tiles, need: tiles.map((t, i) => (t.hit ? i : -1)).filter(i => i >= 0) };
}

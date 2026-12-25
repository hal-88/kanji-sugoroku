// 新しいカードの「きまりごと」だけ（画面は game.js）。運は かならず rand()＝どの iPad でも 同じ けっかに なる
import { rand } from './rng.js';
import { STROKES } from '../data/strokes.js';

/* どっかんリレー：つけたあと 3〜6番目の 番の おわりに ばくはつ */
export const bombFuse = () => 3 + Math.floor(rand() * 4);
// 正解したら つぎの 順番の 人へ。3人いじょうなら つけた人（by）を とばす（2人のときは とばさない）
export function bombNext(n, holder, by) {
  const k = (holder + 1) % n;
  return n > 2 && k === by ? (k + 1) % n : k;
}

/* はたしじょう：使った人が 勝ったら さらに 3マス 進む。負けても もどらない（ポイントは とられる） */
export const HATASHI = { win: 3 };

/* 画数ダッシュ：漢字を 3つ。一の位は ぜんぶ ちがう。大きい目（7〜9）と 小さい目（0〜3）が かならず 入る */
export function pickKakusu(grade) {
  const byStep = {};
  for (const [n, s] of Object.entries(STROKES[grade])) for (const k of s) (byStep[n % 10] ||= []).push({ k, strokes: +n, steps: n % 10 });
  const one = a => a[Math.floor(rand() * a.length)];
  const hi = one([7, 8, 9]), lo = one([0, 1, 2, 3]);
  const mid = one([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => d !== hi && d !== lo));
  const out = [hi, lo, mid].map(d => one(byStep[d]));
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/* かぶったらダメ！：だれとも かぶらなかった 人は true。使った人だけ 進む数が 2ばい */
export const uniqueWinners = picks => picks.map(v => picks.filter(x => x === v).length === 1);
export const UNIQUE_USER = 2;
export const uniqueSteps = (picks, user) => { const win = uniqueWinners(picks); return picks.map((v, i) => (win[i] ? v * (i === user ? UNIQUE_USER : 1) : 0)); };

/* ふしぎなたまご：なにが かえるか（数字は 出やすさ） */
export const HATCH_RATE = { dash: 3, points: 3, cards: 2, monster: 2, boiled: 1 };
export function pickHatch() {
  const all = Object.entries(HATCH_RATE);
  let r = rand() * all.reduce((a, [, w]) => a + w, 0);
  for (const [id, w] of all) { r -= w; if (r <= 0) return id; }
  return 'points';
}

/* いじわる出題：えらぶ問題の数・正解されたときに あいてが もらうポイント・まちがえたときに あいてが もどる マス */
export const IJIWARU = { choices: 3, reward: 10, back: 4 };

/* どこまでいける？：1問 正解で 2マス、5問まで */
export const DOKO = { step: 2, max: 5 };
export const dokoSteps = streak => Math.min(streak, DOKO.max) * DOKO.step;

/* おとしあな：今の マスと うしろ 2マスの 3つに ほる。つぎに そこに 止まった 人が 4マス もどって、ほった人に 20ポイント わたす
   ほった人は 自分の あなに おちない。スタートと、もう あなが あるマスには ほれない */
export const ANA_BACK = 4;
export const ANA = { count: 3, points: 20 };
// lane＝分かれ道の どっちの 道か（1本道の ところは 0）。同じ マス番号でも 道が ちがえば べつの マス
export const holeAt = (holes, pos, lane = 0) => holes.findIndex(h => h.pos === pos && (h.lane || 0) === lane);
// ほれる マス（今の マスから うしろへ 3つの うち、ほれる ところだけ）
// ln＝マス番号 → ほる人が 通ってきた 道（分かれ道の ない コースは いつも 0）
export const digSpots = (holes, pos, ln = () => 0) => Array.from({ length: ANA.count }, (_, k) => pos - k).filter(x => x > 0 && holeAt(holes, x, ln(x)) < 0);
export const canDig = (holes, pos, ln) => digSpots(holes, pos, ln).length > 0;
// i番の 人が pos に 止まったら おちる あな（自分の あなは おちない）。なければ -1
export const fallAt = (holes, pos, i, lane = 0) => { const k = holeAt(holes, pos, lane); return k >= 0 && holes[k].by !== i ? k : -1; };

/* びっくりプレゼント：あけたら あいて、かえしたら 使った人が 中身を うける
   あいてが ひっかかった（30ポイントを かえした・ワナを あけた）なら、使った人が さらに 3マス 進む */
export const PRESENT = { points: 30, back: 3, win: 3 };
export const presentTo = (from, to, answer) => (answer === 'open' ? to : from);
export const presentWin = (inside, open) => !!inside !== !!open;

/* ひっぱりあげる：自分より うしろの 人の中で いちばん うしろ（同じマスなら、番が つぎに 近い人）。いなければ null */
export const HIPPARI = { steps: 5, points: 30 };
export function lastBehind(players, me) {
  const n = players.length;
  const back = players.filter(q => q.i !== me.i && q.pos < me.pos);
  if (!back.length) return null;
  const turn = q => (q.i - me.i + n) % n;
  return back.reduce((a, q) => (q.pos < a.pos || (q.pos === a.pos && turn(q) < turn(a)) ? q : a));
}

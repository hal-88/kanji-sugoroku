// ゲームの進行（1台で2〜4人が交代で遊ぶ／オンラインでは 1人1台）
// オンライン：みんなの iPad が 同じ 運のたね で 同じ 進行を 動かし、人が えらんだことだけを NET で やりとりする
// 1回の番：「○○の番！」→（カードを 何まいでも 使える）→ サイコロ → 漢字の問題 → 正解なら進む＋ポイント → マスのできごと
import * as Stage from '../three/stage.js';
import { GOAL, FORK, laneAt, charDef } from '../three/stage.js';
import { LANES } from '../three/board.js';
import { main, ABORT } from '../ui/dialog.js';
import { rollDice } from '../ui/dice.js';
import { sfx } from '../sfx.js';
import { makeBag, isCorrect, hasKanji, pointsFor, QUESTIONS, normalize } from './questions.js';
import { CARDS, HAND_MAX, drawCard, shopItems, cardHTML, backHTML, timingText, miniDie, canPlay, eggNext, HATCH_ART, GIFT_ART } from './cards.js';
import { planAnswer, planCard, planCounter, planShop, planDiscard, planKakusu, planIjiwaru, planDoko, planPresent, planOpen, planLane } from './cpu.js';
import { rand, seedRng, newSeed } from './rng.js';
import { pickPairs, makeBoard, cpuFlip } from './duel.js';
import { tugQuestions, strokeRound, nakamaRound, NAKAMA_NEED } from './duelgames.js';
import { pickKakusu, bombFuse, bombNext, pickHatch, uniqueWinners, uniqueSteps, UNIQUE_USER, IJIWARU, DOKO, dokoSteps, ANA_BACK, ANA, digSpots, fallAt, canDig, PRESENT, presentTo, presentWin, HATASHI, HIPPARI, lastBehind } from './newcards.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

let S = null;          // いまのゲーム
let gameId = 0;        // やめたら増える（とちゅうの処理を止めるため）
let portraits = {};
let onExit = () => {};
let NET = null;        // オンラインのときだけ（src/online/net.js の makeNet）
class Abort extends Error {}
const chk = id => { if (id !== gameId) throw new Abort(); };
async function wait(ms) { const id = gameId; await sleep(ms); chk(id); }
async function dlg(opts) { const id = gameId; const v = await main.dialog(opts); if (v === ABORT || id !== gameId) throw new Abort(); return v; }

/* ---------- CPU 用 ---------- */
const cpuTurn = () => !!S && !!S.players[S.current] && !!S.players[S.current].cpu;
// CPU の番の お知らせは、少し 見せてから 自動で 次へ
// （オンラインでは みんなの 画面が そろうように、いつも 自動で 次へ）
const au = (o, ms = 1900) => (cpuTurn() || NET ? { ...o, auto: o.auto || ms } : o);
// CPU が えらぶ ようすを 見せてから とじる（sel＝えらんだものに 光をつける）
function cpuMount(value, sel, ms = 1700) {
  return (el, finish) => {
    el.classList.add('cpu');
    const t1 = setTimeout(() => { const n = sel && el.querySelector(sel); if (n) n.classList.add('cpu-pick'); }, ms * 0.45);
    const t2 = setTimeout(() => finish(value), ms);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  };
}

/* ---------- オンライン用 ---------- */
const isRemote = p => !!NET && !p.cpu && !NET.isMe(p);   // ほかの iPad の人
const me = () => (NET ? S.players.find(q => NET.isMe(q)) : null);
// ぬけた人は CPU（ふつう）に かわる
function leaveTo(e) {
  const q = S.players[e.v];
  if (!q || q.cpu) return;
  q.cpu = 2;
  q.away = true;   // 通信が もどったら、番の はじめに 人に もどれる（comeBack）
  toast(NET && q.uid === NET.uid ? '通信が 切れていたので、CPU が かわりに あそんでいるよ。もどれるまで 少し まってね' : `${q.name} が ぬけたので、CPU が かわりに あそぶよ`);
  paintPlayers();
  renderHand();
}
// CPU に かわった人が もどってきていたら、人に もどす。だれの番でも、番の はじめに たしかめる
// （もどる・もどらないは log に 書くので、どの iPad でも 同じ ところで 切りかわる）
async function comeBack() {
  if (!NET) return;
  const id = gameId;
  for (const q of S.players) {
    if (!q.away) continue;
    const t = setTimeout(() => { if (id === gameId) toast(`${q.name} さんが もどるのを まっているよ…`); }, 900);
    const e = await NET.back(q).finally(() => clearTimeout(t));
    chk(id);
    if (!e) throw new Abort();
    if (e.k === 'back') {
      q.cpu = 0;
      q.away = false;
      toast(q.uid === NET.uid ? 'もどってきたよ！ ここからは じぶんで あそべるよ' : `${q.name} さんが もどってきたよ！`, 'good');
      paintPlayers();
      renderHand();
    } else if (e.gone) q.away = false;   // 「やめる」で ぬけた人は もう もどらない
  }
}
// ほかの iPad の人が えらぶのを 見せる：届いたら 光らせて とじる
function watchMount(ep, sel, note) {
  return (el, finish) => {
    el.classList.add('cpu');
    let t = 0, alive = true;
    if (note) { const n = document.createElement('p'); n.className = 'note watch-note'; n.textContent = note; el.querySelector('.s-body').append(n); }
    ep.then(e => {
      if (!alive || !e) return;
      const q = e.k !== 'leave' && sel ? sel(e.v) : null;
      const n = q && el.querySelector(q);
      if (n) n.classList.add('cpu-pick');
      t = setTimeout(() => finish(e), n ? 750 : 0);
    });
    return () => { alive = false; clearTimeout(t); };
  };
}
// 1つ えらぶ ダイアログ。えらぶ人が CPU でも、この iPad の人でも、ほかの iPad の人でも 同じ 形で 使える
// pick: { kind, cpu: () => CPU のえらぶ値, mount: 自分で えらぶときの mount, sel: 値 → 光らせる セレクタ, ms }
async function choose(p, opts, pick) {
  const id = gameId;
  for (;;) {
    if (p.cpu) { const v = pick.cpu(); return dlg({ ...opts, mount: cpuMount(v, pick.sel ? pick.sel(v) : null, pick.ms) }); }
    if (!NET) return dlg({ ...opts, mount: pick.mount });
    if (NET.isMe(p)) {
      const v = await dlg({ ...opts, mount: pick.mount });
      const e = await NET.commit(pick.kind, v);
      chk(id);
      if (e.k === 'leave') { leaveTo(e); continue; }
      return e.v;
    }
    const e = await dlg({ ...opts, mount: watchMount(NET.next(p), pick.sel, `${p.name} さんが えらんでいます…`) });
    if (e.k === 'leave') { leaveTo(e); continue; }
    return e.v;
  }
}

/* ---------- カードの 中身は 本人だけ（2026-12-26 ゆぐの希望） ---------- */
// 1台を 2人いじょうで つかう とき。手札は ふせておいて、本人が ひらく
const shared = () => !NET && !!S && S.players.filter(q => !q.cpu).length > 1;
// ps の 人の カードを この画面に どう 出すか。'open'＝見せる／'cover'＝「○○さんだけ 見てね」の ふた／'back'＝うらがえし
function cardView(ps) {
  const who = ps.filter(q => !q.cpu);
  if (NET) return who.some(q => NET.isMe(q)) ? 'open' : 'back';
  if (!who.length) return 'back';
  return S.players.every(q => q.cpu || who.includes(q)) ? 'open' : 'cover';
}
const sees = p => cardView([p]) === 'open';
// カードの 中身が 出る 箱は かならず これを 通す。hidden＝見ては いけない 人の 画面で さしかえる ところ
// （自動で とじる 箱は、ふたを あける 前に とじてしまうので うらがえしに する）
function secret(ps, opts, hidden, head = '') {
  const v = cardView(ps);
  if (v === 'open') return opts;
  if (v === 'back' || opts.auto) return { ...opts, ...hidden };
  const who = ps.filter(q => !q.cpu);
  return {
    ...opts, cls: `${opts.cls || ''} covered`,
    body: `<div class="cover">${head}<div class="cover-ava">${who.map(q => ava(q, 'lg')).join('')}</div>
        <p><b>${who.map(q => `${esc(q.name)} さん`).join('と ')}</b>だけ 見てね</p>
        <button type="button" class="btn primary big cover-open">カードを 見る</button></div>
      <div class="under">${opts.body}</div>`,
  };
}

export const ava = (p, cls = '') => `<span class="ava ${cls}" style="--c:${charDef(p.char).ui}"><img src="${portraits[p.char]}" alt=""></span>`;
export function setPortraits(p) { portraits = p; }
export const isPlaying = () => !!S && !S.ended;
export const isOnline = () => !!NET;

// 確認用（npm run dev のときだけ）：__dev.warp(0, 37)／__dev.give(0, 'bomb')／__dev.points(0, 100)
if (import.meta.env.DEV) {
  window.__dev = {
    // __dev.warp(0, 20, 1) で こおりの道の 20マスめ（3つめは 分かれ道の 道。なければ 今の まま）
    warp(i, pos, lane) { const p = S.players[i]; p.pos = pos; if (lane != null) p.lane = lane ? 1 : 0; Stage.warp(i, pos, lane); paintPlayers(); },
    give(i, id) { S.players[i].cards.push(id); paintPlayers(); renderHand(); },
    points(i, n) { S.players[i].points = n; paintPlayers(); },
    shop: i => shop(S.players[i]).catch(() => {}),
    cardTile: i => cardTile(S.players[i]).catch(() => {}),
    duelIntro: (i, j) => duelIntro(S.players[i], S.players[j]).catch(() => {}),
    // 確認用：__dev.duel(0, 1, 'speed')（'memory'／'speed'／'jukugo'／'tug'／'kaku'／'nakama'）
    duel: (i, j, g) => (DUEL_GAMES.find(x => x.id === g) || DUEL_GAMES[0]).run(S.players[i], S.players[j]).then(r => { console.log('決闘', r.winner.name, r.got); return r; }).catch(() => {}),
    // 確認用：__dev.forceDuel('tug') で、つぎからの 決闘は かならず 起きて その ミニゲームに なる（null で もどす）。
    // オンラインの ためしでは みんなの 画面で 同じように よぶ（運の 数は そのまま 引くので ずれない）
    forceDuel: g => { devDuel = g || null; },
    // 確認用：__dev.hatch(0, 'dash')（'dash'／'points'／'cards'／'monster'／'boiled'）
    hatch: (i, got) => hatchEgg(S.players[i], got).catch(() => {}),
    // 確認用：__dev.hole(5) で 5マスめに おとしあな
    hole: (pos, by = -1, lane = 0) => { S.holes.push({ pos, by, lane }); paintHoles(); },
    state: () => S,
  };
  // 確認用パネル：ゲーム中に 左下の ボタンで ミニゲームを すぐ ためせる（公開ページには 出ない）
  const tryDuel = async id => {
    if (!S || S.ended || S.players.length < 2) return;
    const g = DUEL_GAMES.find(x => x.id === id);
    const [a, b] = S.players;
    await duelIntro(a, b, g.name);
    const r = await g.run(a, b);
    toast(`${r.winner.name} の かち！（${r.got[a.i]} − ${r.got[b.i]}）`, 'good');
  };
  const pad = document.createElement('div');
  pad.id = 'dev-duel';
  pad.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:70;display:flex;gap:6px;background:rgba(43,34,51,.85);padding:6px;border-radius:12px;font:700 13px sans-serif';
  pad.innerHTML = '<span style="color:#fff;align-self:center">決闘ためし</span>' +
    [{ id: 'memory', name: 'しんけいすいじゃく' }, { id: 'speed', name: '読み早押し' }, { id: 'jukugo', name: '熟語つなぎ' }, { id: 'tug', name: 'つなひき' }, { id: 'kaku', name: '画数じゅんばん' }, { id: 'nakama', name: '部首なかま' }].map(g => `<button data-g="${g.id}" style="padding:6px 10px;border-radius:8px;border:0;background:#FFD45C;font:inherit">${g.name}</button>`).join('');
  pad.addEventListener('click', e => { const g = e.target.dataset?.g; if (g) tryDuel(g).catch(() => {}); });
  document.body.append(pad);
}

/* ---------- はじめる・やめる ---------- */
export function startGame(settings, exitTo, net = null) {
  gameId++;
  main.finish(ABORT);
  if (NET && NET !== net) NET.stop();
  NET = net;
  onExit = exitTo;
  seedRng(settings.seed ?? newSeed());
  // オンラインは 順番を くじで きめる（運のたね で まぜるので みんなの iPad で 同じ 順番）
  const entry = settings.players.map((p, o) => ({ ...p, o }));
  if (net) for (let i = entry.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [entry[i], entry[j]] = [entry[j], entry[i]]; }
  S = {
    settings,
    players: entry.map((p, i) => ({
      o: p.o,   // 部屋での ならび（ルーレットの 絵に 使う）
      i, char: p.char, name: p.name || charDef(p.char).name, cpu: p.cpu || 0, plan: null, uid: p.uid || null,
      pos: 0, lane: 0, points: 0, skip: false, cards: [], usedCard: 0, hint: false,   // usedCard＝この番に 使った まい数。lane＝分かれ道で えらんだ 道（0＝もりの道・1＝こおりの道）
      nextQ: [],   // いじわる出題で えらばれた 問題 { q, by }（つぎの 自分の番に 前から 使う）
      stats: { asked: 0, correct: 0, missed: [], cardsUsed: 0 },
    })),
    current: 0, phase: 'busy', ended: false, actionResolve: null, handOpen: false,
    bag: makeBag(settings.grade),
    relays: [],   // どっかんリレーの ばくだん { holder, by＝つけた人, fuse, fresh }
    holes: [],    // おとしあな { pos, by, lane }
  };
  // はじめに みんなへ カードを 1まい（運のたね から ひくので オンラインでも 同じ）
  S.players.forEach(p => p.cards.push(drawCard()));
  Stage.setMap(settings.map || 'normal');
  Stage.setPlayers(S.players.map(p => p.char));
  Stage.setHoles([]);
  Stage.setView('follow');
  paintPlayers();
  renderHand();
  $('#turn-banner').innerHTML = '';
  run();
}
export function stopGame() {
  gameId++;
  main.finish(ABORT);
  if (NET) NET.stop();
  NET = null;
  S = null;
  setRollReady(false);
  $('#hand').innerHTML = '';
  $('#order-roulette')?.remove();
  Stage.setPlayers([]);
  Stage.setHoles([]);
  Stage.setCurrent(-1);
  Stage.setView('orbit');
}

/* ---------- 画面のぬりかえ ---------- */
const hasBomb = p => S.relays.some(b => b.holder === p.i);
const BOMB_ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="14" cy="19" r="10" fill="#3B3345"/><circle cx="10.5" cy="15.5" r="2.6" fill="#fff" opacity=".6"/><path d="M20 11 Q23 6 26 8" fill="none" stroke="#2B2233" stroke-width="2.5" stroke-linecap="round"/><circle class="spark" cx="27" cy="7" r="4" fill="#FFB020" stroke="#E0242B" stroke-width="1.5"/></svg>';
const paintHoles = () => Stage.setHoles(S.holes.map(h => ({ pos: h.pos, lane: h.lane || 0 })));
function paintPlayers() {
  if (!S) return;
  Stage.setBombs(S.players.map(p => S.relays.filter(b => b.holder === p.i).length));   // もっている 人は 3Dでも かかえる
  $('#players').innerHTML = S.players.map(p => `
    <div class="pcard ${p.i === S.current && !S.ended ? 'active' : ''} ${p.pos >= GOAL ? 'goal' : ''}" data-i="${p.i}">
      ${ava(p)}
      <div class="info">
        <div class="nm">${esc(p.name)}</div>
        <div class="pt">${p.points}<small> ポイント</small></div>
        <div class="rest">${p.pos >= GOAL ? 'ゴール！' : `あと ${GOAL - p.pos} マス`}</div>
      </div>
      <span class="hand-count" title="カード ${p.cards.length}まい">${'<i></i>'.repeat(p.cards.length)}</span>
      ${p.cpu ? '<span class="cpu-tag">CPU</span>' : ''}
      ${p.skip ? '<span class="badge" title="1回休み">休</span>' : ''}
      ${hasBomb(p) ? `<span class="badge bomb" title="ばくだん">${BOMB_ICON}</span>` : ''}
      ${p.nextQ.length ? '<span class="badge ij" title="いじわる出題">難</span>' : ''}
    </div>`).join('');
}
// いまの人の手札（右下）
function renderHand() {
  const box = $('#hand');
  if (!S || S.ended) { box.innerHTML = ''; return; }
  const cur = S.players[S.current];
  const p = NET ? me() : cur;
  if (!p) { box.innerHTML = ''; return; }
  if (p.cpu) {
    // CPU の手札は 見えない（うらがえし）
    const slots = Array.from({ length: HAND_MAX }, (_, k) => (p.cards[k] ? backHTML() : '<div class="kcard empty"></div>'));
    box.innerHTML = `<div class="hand-label">${esc(p.name)}（CPU）の カード</div><div class="hand-row">${slots.join('')}</div>`;
    return;
  }
  if (shared() && !S.handOpen) {
    // 1台を みんなで 見ているので、本人が タップするまで ふせておく
    const slots = Array.from({ length: HAND_MAX }, (_, k) => (p.cards[k] ? backHTML() : '<div class="kcard empty"></div>'));
    const has = p.cards.length > 0;
    box.innerHTML = `<div class="hand-label">${esc(p.name)} の カード ${has ? '<button type="button" class="hand-peek" data-peek>見る</button>' : ''}</div><div class="hand-row" ${has ? 'data-peek' : ''}>${slots.join('')}</div>`;
    return;
  }
  const mine = p === cur;
  const can = mine && S.phase === 'action';
  const slots = [];
  for (let k = 0; k < HAND_MAX; k++) {
    const id = p.cards[k];
    slots.push(id ? cardHTML(id, { i: k, cls: can && canPlay(id) ? 'usable' : '' }) : '<div class="kcard empty"></div>');
  }
  const note = !mine ? '（反撃カードは こうげきされたら 使える）' : p.usedCard ? `（この番 ${p.usedCard}まい 使ったよ）` : 'サイコロの前に 何まいでも';
  box.innerHTML = `<div class="hand-label">${NET ? 'あなた' : esc(p.name)} の カード <small>${note}</small>${shared() ? '<button type="button" class="hand-peek" data-peek>かくす</button>' : ''}</div><div class="hand-row">${slots.join('')}</div>`;
}
// ふせてある 手札を ひらく・とじる（1台で 2人いじょうの とき）
export function peekHand() {
  if (!shared() || S.ended) return;
  S.handOpen = !S.handOpen;
  sfx('tap');
  renderHand();
}
function bump(i) { const el = $(`#players .pcard[data-i="${i}"]`); if (el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } }
function setTurnBanner(p) { $('#turn-banner').innerHTML = `${ava(p)}<span class="nm">${esc(p.name)}</span><span>の番</span>`; }
function setRollReady(on, text = '') {
  const b = $('#btn-roll');
  b.disabled = !on;
  b.classList.toggle('ready', on);
  $('#hint').textContent = text;
}
let toastTimer = 0;
export function toast(text, tone = '') {
  const el = $('#toast');
  el.textContent = text;
  el.className = `toast show ${tone}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}
function floater(i, text, minus = false) {
  const { x, y } = Stage.screenPosOf(i);
  const el = document.createElement('div');
  el.className = `floater ${minus ? 'minus' : ''}`;
  el.textContent = text;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  $('#floaters').append(el);
  setTimeout(() => el.remove(), 1500);
}
async function splash(html) {
  const el = $('#splash');
  el.innerHTML = html;
  el.classList.add('show');
  await wait(REDUCED ? 500 : 1100);
  el.classList.remove('show');
  await wait(250);
}
async function lookAt(i, ms = 500) { Stage.setFocus(i); await wait(ms); }
function lookBack() { Stage.setFocus(null); }

/* ---------- 順番ルーレット（オンラインの はじめ） ---------- */
// 順番は startGame で もう きまっている。ここは 見せるだけ（時間は きまった 長さ なので みんなの 画面が そろう）
async function orderRoulette() {
  const tiles = [...S.players].sort((a, b) => a.o - b.o);   // 部屋での ならび
  const el = document.createElement('div');
  el.id = 'order-roulette';
  el.className = 'order-roulette';
  el.innerHTML = `
    <div class="or-box">
      <div class="or-title">じゅんばん ルーレット</div>
      <div class="or-row">${tiles.map(p => `<div class="or-tile" data-i="${p.i}">${ava(p, 'lg')}<span class="nm">${esc(p.name)}</span><b class="or-rank"></b></div>`).join('')}</div>
      <div class="or-msg">だれが 1番かな？</div>
    </div>`;
  document.body.append(el);
  const tile = p => $(`.or-tile[data-i="${p.i}"]`, el);
  const fix = (p, k) => { const t = tile(p); t.classList.remove('on'); t.classList.add('set'); $('.or-rank', t).textContent = `${k + 1}番`; };
  try {
    await wait(700);
    let rest = tiles.slice();
    for (let k = 0; k < S.players.length; k++) {
      const p = S.players[k];
      if (k && rest.length > 1) $('.or-msg', el).textContent = `つぎは ${k + 1}番！`;
      if (rest.length > 1 && !REDUCED) {
        // ぐるぐる 光らせて、だんだん ゆっくりに して p で 止める
        const n = rest.length * (k ? 2 : 3) + rest.indexOf(p) + 1;
        for (let s = 0; s < n; s++) {
          rest.forEach(q => tile(q).classList.toggle('on', q === rest[s % rest.length]));
          sfx('tick');
          const left = n - 1 - s;
          await wait(left > 5 ? 80 : 80 + (6 - left) * 55);
        }
        await wait(250);
      }
      fix(p, k);
      sfx(k ? 'point' : 'rolled');
      rest = rest.filter(q => q !== p);
      await wait(rest.length ? 550 : 300);
    }
    $('.or-msg', el).textContent = `${S.players[0].name} から スタート！`;
    sfx('good');
    await wait(1600);
  } finally {
    el.remove();
  }
}

/* ---------- 進行 ---------- */
async function run() {
  const id = gameId, st = S;
  try {
    await wait(600);
    if (NET) await orderRoulette();
    toast('みんなに カードを 1まい くばったよ！', 'good');
    sfx('card');
    await wait(900);
    while (!st.ended) {
      await playTurn(st.players[st.current]);
      chk(id);
      if (st.ended) break;
      await tickBombs();
      chk(id);
      st.current = (st.current + 1) % st.players.length;
    }
    await showResult();
  } catch (e) {
    if (!(e instanceof Abort)) console.error(e);
  }
}

async function playTurn(p) {
  const id = gameId;
  await comeBack();
  S.phase = 'busy';
  p.usedCard = 0;
  p.hint = false;
  p.plan = null;
  S.handOpen = false;
  Stage.setCurrent(p.i);
  Stage.setView('follow');
  $('#btn-view').textContent = 'ぜんたい';
  setTurnBanner(p);
  paintPlayers();
  renderHand();
  await wait(450);
  sfx('turn');
  await splash(`${ava(p, 'lg')}<div class="big">${NET && NET.isMe(p) ? 'あなた' : esc(p.name)} の番！</div>${hasBomb(p) && !p.skip ? `<div class="bomb-warn">${BOMB_ICON}ばくだんを もっている！ 正解して つぎの 人へ！</div>` : ''}${p.nextQ.length && !p.skip ? `<div class="bomb-warn ij"><b>難</b>${esc(S.players[p.nextQ[0].by].name)} の いじわる出題が まっている！</div>` : ''}`);

  if (p.skip) {
    p.skip = false;
    paintPlayers();
    await dlg({ title: '1回休み', body: `${ava(p, 'lg')}<p><b>${esc(p.name)}</b> は おやすみ。<br>つぎの人の番に なります。</p>`, buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }], auto: 2400 });
    return;
  }

  // カードを 使う（サイコロの前に 何まいでも。サイコロの カードは 使うと すぐ ふる）か、サイコロをふる
  let mods = { count: 1, six: false, values: null };
  while (true) {
    const act = await waitForAction(p);
    if (act.type === 'roll') break;
    const r = await useCard(p, act.idx);
    chk(id);
    if (S.ended) return;
    if (r && r.roll) { mods = r; break; }
  }

  // もう1回マスに とまったら、もう1回 サイコロ（1回の番で 3回まで）
  for (let extra = 0; extra < 3; extra++) {
    const r = mods.doko && !extra ? await dokoRun(p) : await rollAndGo(p, extra ? { count: 1, six: false, values: null } : mods);
    chk(id);
    if (r !== 'again' || S.ended) return;
    sfx('turn');
    await splash(`${ava(p, 'lg')}<div class="big">もう1回 サイコロ！</div>`);
  }
}

// サイコロ → 漢字の問題 → 正解なら 進む → マスの できごと（もどり値：'again'＝もう1回マス）
async function rollAndGo(p, mods) {
  const id = gameId;
  setRollReady(false);
  renderHand();
  let n = mods.steps;   // 画数ダッシュ：サイコロは ふらない（0マスの ことも ある）
  if (n === undefined) {
    const want = mods.values || Array.from({ length: mods.count }, () => (mods.six ? 6 : 1 + Math.floor(rand() * 6)));
    const vals = await rollDice(want.length, { values: want });
    chk(gameId);
    n = vals.reduce((a, b) => a + b, 0);
  }

  const { q, by } = takeQuestion(p);
  p.stats.asked++;
  const { res, side } = await askQuestion(p, q, { hint: p.hint, tags: by ? [meanTag(by)] : [], cpu: p.cpu ? planAnswer(p, q, S.settings.time, p.hint, !!by) : null });
  const word = `<ruby>${esc(q.kanji)}<rt>${esc(q.yomi)}</rt></ruby>`;

  if (!res.correct) {
    p.stats.missed.push(q);
    sfx('bad');
    Stage.sad(p.i);
    const lead = res.timeout ? '時間ぎれ！' : res.pass ? 'つぎは 読めるかな？' : 'おしい！';
    await dlg(au({
      tone: 'bad', title: 'ざんねん…',
      body: `<p>${lead} 正しい 読みは…</p><div class="r-word">${word}</div>${res.input ? `<p class="r-yours">こたえ：${esc(res.input)}</p>` : ''}<p><b>${esc(p.name)}</b> は 進めません${by ? meanLose(p) : ''}</p>`,
      buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
    }, 2600));
    if (by) await meanBack(p, by);
    await sidePenalty(side, q);
    return;
  }

  p.stats.correct++;
  const pts = pointsFor(q, res.timeLeft, S.settings.time);
  if (by) pts.total += IJIWARU.reward;
  sfx('good');
  await dlg(au({
    tone: 'good', title: 'せいかい！',
    body: `${hanamaru()}<div class="r-word">${word}</div>
      <div class="r-pts">＋${pts.total}<small>ポイント${pts.fast ? '（はやい！＋5）' : ''}</small></div>
      ${by ? `<p><b>${esc(by.name)}</b> の いじわる出題に かった！ <b>＋${IJIWARU.reward}</b></p>` : ''}
      <p class="r-move">${n ? `<b>${n}</b> マス 進む` : '<b>0</b> マスなので その場に いる'}</p>`,
    buttons: [{ label: n ? '進む！' : 'つぎへ', value: true, kind: 'primary big' }],
  }, 2200));
  p.points += pts.total;
  paintPlayers();
  bump(p.i);
  floater(p.i, `＋${pts.total}`);
  Stage.fx('coins', p.i, 6);
  sfx('point');
  await wait(300);
  await sidePenalty(side, q);
  await passBombs(p);
  await growEggs(p);
  if (S.ended) return;
  if (!n) return;   // 0マス：動かないので マスの できごとも なし
  return goAndLand(p, n);
}
// n マス 進む → ゴール／おとしあな／決闘／マスの できごと
async function goAndLand(p, n) {
  if (await move(p, n, { shops: true })) return;   // おとしあなに おちたら ここまで
  if (p.pos >= GOAL) return reachGoal(p);
  if (await maybeDuel(p)) return;   // 決闘に 負けて もどったら マスの できごとは なし
  return tileEvent(p);
}
// つぎの 問題：いじわる出題が まっていれば それ、なければ 山から。by＝えらんだ人（ふつうは null）
function takeQuestion(p) {
  const x = p.nextQ.shift();
  if (!x) return { q: S.bag.next(), by: null };
  paintPlayers();
  return { q: x.q, by: S.players[x.by] };
}
const meanTag = by => `${esc(by.name)} の いじわる出題！ 正解で ＋${IJIWARU.reward}・まちがえると ${IJIWARU.back}マス もどる`;
// いじわる出題を まちがえた：4マス もどる（スタートより うしろへは もどれない）
const meanLose = p => `<br>いじわる出題に まけた… ${p.pos ? `<b>${Math.min(IJIWARU.back, p.pos)}マス</b> もどる` : 'スタートなので もどらない'}`;
async function meanBack(p, by) {
  const back = Math.min(IJIWARU.back, p.pos);
  if (!back) return;
  Stage.fx('gloom', p.i);
  floater(p.i, `${back}マス もどる`, true);
  await wait(400);
  await move(p, -back);
  toast(`${p.name} は ${by.name} の いじわる出題で ${back}マス もどった！`, 'bad');
  await wait(1000);
}

// 動いて 止まったところが おとしあなだったら おちる。もどり値：おちたら true（決闘・マスの できごとは なし）
async function move(p, delta, opt) {
  const was = p.pos;
  await walk(p, delta, opt);
  return p.pos !== was && fallCheck(p);
}
async function fallCheck(p) {
  const id = gameId, k = fallAt(S.holes, p.pos, p.i, laneAt(p));   // 自分で ほった あなには おちない
  if (k < 0) return false;
  const back = Math.min(ANA_BACK, p.pos), owner = S.players[S.holes[k].by];
  sfx('hit');
  floater(p.i, 'あっ！', true);
  await Stage.fall(p.i);
  chk(id);
  S.holes.splice(k, 1);   // 1人 おちたら あなは ふさがる
  paintHoles();
  toast(`${p.name} は ${owner ? `${owner.name} の ` : ''}おとしあなに おちた！ ${back}マス もどる`, 'bad');
  await wait(900);
  // ほった人に 20ポイント わたす（たりなければ ある分）
  const amt = owner ? Math.min(ANA.points, p.points) : 0;
  if (amt) {
    p.points -= amt;
    owner.points += amt;
    paintPlayers();
    bump(p.i); bump(owner.i);
    Stage.fx('coinsTo', p.i, owner.i);
    sfx('minus');
    floater(p.i, `−${amt}`, true);
    toast(`${owner.name} が ${p.name} から ${amt}ポイント もらった！`, 'bad');
    await wait(1100);
  }
  await move(p, -back);
  return true;
}
// shops:true のときは、とちゅうの お店で かならず 止まって 買い物 → のこりを 進む
// 分かれ道の ある コースでは、分かれる マスから 先へ 進む 前に 道を えらぶ（そこで いちど 止まる）
async function walk(p, delta, { shops = false } = {}) {
  const id = gameId;
  const step = async n => {
    await Stage.moveSteps(p.i, n, pos => { p.pos = pos; paintPlayers(); });
    chk(id);
    p.pos = Stage.posOf(p.i);
  };
  if (delta <= 0 || (!shops && !FORK)) return step(delta);
  const stop = x => (shops && Stage.tileType(x, laneAt(p, x)) === 'shop') || (!!FORK && x === FORK.from);
  let left = delta;
  while (left > 0 && p.pos < GOAL) {
    if (FORK && p.pos === FORK.from) await pickLane(p);
    let k = 1;
    while (k < left && p.pos + k < GOAL && !stop(p.pos + k)) k++;
    await step(k);
    left -= k;
    if (shops && left > 0 && p.pos < GOAL && Stage.tileType(p.pos, laneAt(p)) === 'shop') {
      await shop(p, { rest: left });
      toast(`のこり ${left}マス 進む！`, 'good');
      await wait(500);
    }
  }
}

/* ---------- 分かれ道 ---------- */
const setLane = (p, lane) => { p.lane = lane ? 1 : 0; Stage.setLane(p.i, p.lane); };
// どっちの 道を 行くか えらぶ（CPU は 自分で 考える。オンラインでは えらんだ 道を log に 書くので みんな 同じ）
async function pickLane(p) {
  const n = FORK.to - FORK.from - 1;
  const tell = k => `<div class="lane-card" style="--c:#${LANES[k].color.toString(16).padStart(6, '0')}"><b>${LANES[k].name}</b><span>${LANES[k].hint}</span></div>`;
  sfx('card');
  const v = await choose(p, {
    tone: 'card', title: 'わかれ道！',
    body: `${ava(p, 'lg')}<p><b>${esc(p.name)}</b> は どっちの 道を 行く？</p><div class="lane-info">${tell(0)}${tell(1)}</div><p class="note">どちらも ${n}マス。また 1本に なるまで、道は かえられないよ</p>`,
    buttons: [0, 1].map(k => ({ label: LANES[k].name, value: k, kind: `lane-btn lane-b${k}` })),
  }, { kind: 'lane', cpu: () => planLane(S, p), sel: v => `.lane-b${v ? 1 : 0}`, ms: 2200 });
  setLane(p, v);
  toast(`${p.name} は「${LANES[p.lane].name}」へ！`, 'good');
  await wait(600);
}

function waitForAction(p) {
  const id = gameId;
  if (p.cpu) {
    // CPU：少し かんがえてから、カードを使うか サイコロを ふる
    return (async () => {
      setRollReady(false, `${p.name}（CPU）が かんがえ中…`);
      await wait(1200);
      if (p.usedCard < 3) {   // CPU は 1回の番に 3まいまで
        const plan = planCard(S, p);
        if (plan) { p.plan = plan; return { type: 'card', idx: plan.idx }; }
      }
      setRollReady(false, `${p.name}（CPU）が サイコロを ふるよ`);
      await wait(400);
      return { type: 'roll' };
    })();
  }
  if (isRemote(p)) {
    // ほかの iPad の人の 番：えらぶのを 待つ
    return (async () => {
      setRollReady(false, `${p.name} さんの 番です`);
      const e = await NET.next(p);
      chk(id);
      if (e.k === 'leave') { leaveTo(e); return waitForAction(p); }
      return e.v;
    })();
  }
  const ae = document.activeElement;
  if (ae && ae !== document.body) ae.blur();
  const local = new Promise(resolve => {
    S.phase = 'action';
    S.actionResolve = a => { S.actionResolve = null; S.phase = 'busy'; S.handOpen = false; setRollReady(false); renderHand(); resolve(a); };
    const hasUsable = shared() ? p.cards.length > 0 : p.cards.some(canPlay);   // 1台のときは「使える カードが ある」ことも 言わない
    setRollReady(true, hasUsable ? 'カードを 使うなら、先に カードを タップ' : `${NET ? '' : p.name + ' さん、'}サイコロを ふってね`);
    renderHand();
  }).then(a => { chk(id); return a; });
  if (!NET) return local;
  return local.then(async a => {
    const e = await NET.commit('act', a);
    chk(id);
    if (e.k === 'leave') { leaveTo(e); return waitForAction(p); }
    return e.v;
  });
}
export function pressRoll() {
  if (S && S.phase === 'action' && S.actionResolve && !main.isOpen()) { sfx('tap'); S.actionResolve({ type: 'roll' }); }
}

// 手札のカードをタップしたとき
export async function tapHandCard(idx) {
  if (!S || main.isOpen()) return;
  const p = NET ? me() : S.players[S.current];
  const id = p && p.cards[idx];
  if (!id || p.cpu) return;
  const c = CARDS[id];
  let note = '';
  if (c.hold) note = 'このカードは 使わずに、そのまま もっていてね';
  else if (c.kind === 'counter') note = 'このカードは、あいての番に こうげきされたとき 使えます';
  else if (S.phase !== 'action' || p !== S.players[S.current]) note = 'いまは 使えません（自分の番の サイコロの 前に 使えるよ）';
  else if (c.target === 'ahead' && !S.players.some(q => q !== p && q.pos > p.pos)) note = '自分より 前に だれも いないので 使えません';
  else if (id === 'warp') {
    const lead = leader(p);
    if (!lead || lead.pos <= p.pos) note = '自分が いちばん前なので 使えません';
    else if (lead.pos - 1 <= p.pos) note = 'もう いちばん前の 人の すぐ うしろに いるよ';
  } else if (id === 'ana' && !canDig(S.holes, p.pos, x => laneAt(p, x))) note = p.pos ? 'ここと うしろには もう あなが あるよ' : 'スタートには ほれないよ。1マスでも 進んだら 使えるよ';
  else if (id === 'hippari' && !lastBehind(S.players, p)) note = '自分より うしろに だれも いないので 使えません';
  const canUse = !note;
  sfx('tap');
  const gid = gameId;
  const v = await main.dialog({
    tone: 'card', title: c.name,
    body: `<div class="card-big">${cardHTML(id, { cls: 'big' })}</div><p>${c.desc}</p><p><span class="chip">${timingText(id)}</span></p>${note ? `<p class="note">${note}</p>` : ''}`,
    buttons: canUse ? [{ label: 'つかう！', value: 'use', kind: 'primary big' }, { label: 'やめる', value: false }] : [{ label: 'とじる', value: false, kind: 'primary' }],
  });
  if (v === 'use' && gid === gameId && S.actionResolve && p === S.players[S.current] && p.cards[idx] === id) S.actionResolve({ type: 'card', idx });
}

/* ---------- カードの効果 ---------- */
// 自分いがいで いちばん前の人
const leader = p => S.players.filter(q => q !== p && q.pos < GOAL).sort((a, b) => b.pos - a.pos)[0];

// もどり値：{ roll:true, count, six, values }＝すぐサイコロ／null＝そのあとサイコロ／{ cancel:true }＝やめた
async function useCard(p, idx) {
  const id = p.cards[idx], c = CARDS[id];
  let target = null, pip = null;
  if (c.target === 'one') {
    target = await chooseTarget(p, id);
    if (target === null) return { cancel: true };
  }
  if (id === 'pick') {
    pip = await choosePip(p);
    if (pip === null) return { cancel: true };
  }
  p.cards.splice(idx, 1);
  p.usedCard++;
  p.stats.cardsUsed++;
  paintPlayers();
  renderHand();
  sfx('card');
  await splash(`<div class="card-pop">${cardHTML(id, { cls: 'big' })}</div><div class="big small">${esc(p.name)} の「${c.name}」！</div>`);

  switch (id) {
    case 'dice2': Stage.fx('charge', p.i, 0x6FD0FF); return { roll: true, count: 2, six: false };
    case 'dice3': Stage.fx('charge', p.i, 0xE08AFF); return { roll: true, count: 3, six: false };
    case 'lucky6': Stage.fx('charge', p.i, 0xFFC83D); return { roll: true, count: 1, six: true };
    case 'pick': Stage.fx('charge', p.i, 0x8CF0A8); return { roll: true, count: 1, six: false, values: [pip] };
    case 'jump':
      Stage.fx('charge', p.i, 0x9BFFB0);
      await move(p, 3, { shops: true });
      if (p.pos >= GOAL) await reachGoal(p);
      return null;
    case 'warp': {
      const lead = leader(p);
      const to = Math.max(p.pos, lead.pos - 1);
      if (to !== p.pos) setLane(p, lead.lane);   // 分かれ道の 間なら、1位と 同じ 道の うしろへ
      await Stage.teleport(p.i, to);
      await wait(50);
      p.pos = to;
      paintPlayers();
      toast(`${lead.name} の すぐ うしろへ ワープ！`, 'good');
      await wait(1000);
      await fallCheck(p);
      return null;
    }
    case 'attack': case 'stop': case 'thief': case 'swap': case 'snatch': case 'relay': case 'ijiwaru':
      await attackOne(p, target, id);
      return null;
    case 'kakusu': Stage.fx('charge', p.i, 0xFF9A5C); return { roll: true, count: 1, six: false, steps: await chooseKakusu(p) };
    case 'doko': Stage.fx('charge', p.i, 0xFF8FA6); return { roll: true, doko: true };
    case 'ana': {
      const spots = digSpots(S.holes, p.pos, x => laneAt(p, x));   // 分かれ道では 自分が 通ってきた 道に ほる
      spots.forEach(pos => S.holes.push({ pos, by: p.i, lane: laneAt(p, pos) }));
      sfx('land');
      paintHoles();
      Stage.fx('rocks', p.i);
      floater(p.i, 'ほったよ！');
      toast(`おとしあなを ${spots.length}つ しかけた！ 止まった 人は おちて、${p.name} に ${ANA.points}ポイント`, 'good');
      await wait(1900);
      return null;
    }
    case 'present':
      await presentGame(p, target);
      if (p.pos >= GOAL) await reachGoal(p);
      return null;
    case 'hippari':
      await pullUp(p);
      return null;
    case 'hatashi':
      await doDuel(p, target, true);
      if (p.pos >= GOAL) await reachGoal(p);
      return null;
    case 'unique':
      await uniqueGame(p);
      return null;
    case 'hint':
      p.hint = true;
      Stage.fx('charge', p.i, 0xFFF3A0);
      floater(p.i, 'ヒント！');
      toast('この番の 問題で ヒントが 見えるよ', 'good');
      await wait(1100);
      return null;
    case 'draw':
      await drawTwo(p);
      return null;
    case 'bomb': {
      const ahead = S.players.filter(q => q !== p && q.pos > p.pos);
      sfx('boom');
      Stage.setView('overview');
      await wait(900);
      for (const q of ahead) await attackOne(p, q, 'bomb');
      Stage.setView('follow');
      return null;
    }
  }
  return null;
}

// えらべるサイコロ：1〜6の目をえらぶ
async function choosePip(p) {
  // ほかの iPad には、まだ なんの カードか 見せない（「やっぱり やめる」が あるので）
  const v = await choose(p, isRemote(p) ? { tone: 'card', title: 'カードを 使うみたい…', body: `<div class="card-big">${backHTML('big')}</div>`, buttons: [] } : {
    tone: 'card', title: 'どの目に する？',
    body: `<p>出したい 目を タップしてね</p><div class="pick-dice">${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="pick-die" data-v="${n}" aria-label="${n}">${miniDie(n)}</button>`).join('')}</div>`,
    buttons: [{ label: 'やっぱり やめる', value: -1 }],
  }, {
    kind: 'pip',
    cpu: () => p.plan?.pip || 6,
    sel: v => `.pick-die[data-v="${v}"]`,
    mount: (el, finish) => { $$('.pick-die', el).forEach(b => b.addEventListener('click', () => { sfx('tap'); finish(Number(b.dataset.v)); })); },
  });
  return v > 0 ? v : null;
}

async function chooseTarget(p, id) {
  const others = S.players.filter(q => q !== p && q.pos < GOAL);
  if (others.length === 1) return others[0];
  const c = CARDS[id];
  const v = await choose(p, {
    tone: 'card', title: 'だれに 使う？',
    body: `<p>${isRemote(p) ? `<b>${esc(p.name)}</b> が カードを 使うみたい…` : `「${c.name}」：${c.desc}`}</p><div class="pick">${others.map(q => `
      <button type="button" class="pick-btn" data-i="${q.i}">${ava(q, 'lg')}<b>${esc(q.name)}</b><small>${q.points}ポイント・あと${GOAL - q.pos}マス</small><span class="hand-count">${'<i></i>'.repeat(q.cards.length)}</span></button>`).join('')}</div>`,
    buttons: [{ label: 'やっぱり やめる', value: -1 }],
  }, {
    kind: 'target',
    cpu: () => {
      const want = p.plan && others.find(q => q.i === p.plan.target);
      return (want || others[Math.floor(rand() * others.length)]).i;
    },
    sel: v => `.pick-btn[data-i="${v}"]`,
    mount: (el, finish) => { $$('.pick-btn', el).forEach(b => b.addEventListener('click', () => { sfx('tap'); finish(Number(b.dataset.i)); })); },
  });
  return v >= 0 ? S.players[v] : null;
}

// こうげき1回分（反撃のチャンスつき）
async function attackOne(attacker, target, id) {
  const counter = await askCounter(attacker, target, id);
  if (counter === 'guard') {
    sfx('guard');
    await lookAt(target.i, 400);
    Stage.fx('shield', target.i);
    floater(target.i, 'ガード！');
    toast(`${target.name} の おまもりが ふせいだ！`, 'good');
    await wait(1400);
    lookBack();
    return;
  }
  let from = attacker, to = target;
  if (counter === 'reflect' && id === 'swap') {
    // いれかえは はね返しても 同じなので、ふせいだことにする
    sfx('guard');
    await lookAt(target.i, 400);
    Stage.fx('mirror', target.i);
    floater(target.i, 'はねかえし！');
    toast(`${target.name} が はねかえした！ いれかえは なしに なった`, 'good');
    await wait(1500);
    lookBack();
    return;
  }
  if (counter === 'reflect') {
    sfx('guard');
    await lookAt(target.i, 400);
    Stage.fx('mirror', target.i, attacker.i);
    floater(target.i, 'はねかえし！');
    toast(`${target.name} が はねかえした！ ${attacker.name} に もどってきた！`, 'bad');
    await wait(1500);
    from = target; to = attacker;
  }
  await applyAttack(from, to, id);
  lookBack();
}

const HIT_FX = { attack: 'thunder', bomb: 'bomb', stop: 'fence' };   // カメラが むく あいだに はじめて、着いた ときに あたる
async function applyAttack(from, to, id) {
  if (HIT_FX[id]) Stage.fx(HIT_FX[id], to.i);
  await lookAt(to.i, 600);
  switch (id) {
    case 'attack':
      sfx('hit');
      Stage.sad(to.i);
      await wait(400);
      await move(to, -3);
      toast(`${to.name} は 3マス もどった！`, 'bad');
      await wait(900);
      break;
    case 'bomb':
      sfx('hit');
      Stage.sad(to.i);
      await wait(400);
      await move(to, -5);
      toast(`ドカーン！ ${to.name} は 5マス もどった！`, 'bad');
      await wait(900);
      break;
    case 'stop':
      to.skip = true;
      sfx('hit');
      Stage.sad(to.i);
      paintPlayers();
      floater(to.i, '1回休み', true);
      toast(`${to.name} は つぎの番 1回休み！`, 'bad');
      await wait(1500);
      break;
    case 'thief': {
      const amt = Math.min(20, to.points);
      to.points -= amt;
      from.points += amt;
      paintPlayers();
      bump(to.i); bump(from.i);
      if (amt) { Stage.fx('coinsTo', to.i, from.i); sfx('minus'); floater(to.i, `−${amt}`, true); toast(`${from.name} が ${to.name} から ${amt}ポイント うばった！`, 'bad'); }
      else toast(`${to.name} は ポイントを もっていなかった…`);
      await wait(1500);
      break;
    }
    case 'swap': {
      const a = from.pos, b = to.pos, la = from.lane, lb = to.lane;   // 分かれ道では 道も 入れかわる
      sfx('hit');
      Stage.setView('overview');
      await wait(500);
      await Promise.all([Stage.teleport(from.i, b, lb), Stage.teleport(to.i, a, la)]);
      await wait(50);
      from.pos = b; to.pos = a;
      from.lane = lb; to.lane = la;
      paintPlayers();
      toast(`${from.name} と ${to.name} が 入れかわった！`, 'bad');
      await wait(1300);
      await fallCheck(from);
      await fallCheck(to);
      Stage.setView('follow');
      break;
    }
    case 'snatch': {
      if (!to.cards.length) { toast(`${to.name} は カードを もっていなかった…`); await wait(1400); break; }
      const cid = to.cards.splice(Math.floor(rand() * to.cards.length), 1)[0];
      sfx('hit');
      Stage.sad(to.i);
      Stage.fx('cardTo', to.i, from.i);
      floater(to.i, 'カード −1', true);
      paintPlayers(); renderHand(); bump(to.i);
      const vs = `<div class="vs">${ava(from, 'lg')}<span class="vs-arrow">←</span>${ava(to, 'lg')}</div>`;
      await dlg(secret([from, to], au({
        tone: 'card', title: 'カードを うばった！',
        body: `${vs}<div class="card-big">${cardHTML(cid, { cls: 'big' })}</div><p><b>${esc(from.name)}</b> が <b>${esc(to.name)}</b> の「${CARDS[cid].name}」を うばった！</p>`,
        buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
      }, 2300), {
        body: `${vs}<div class="card-big">${backHTML('big')}</div><p><b>${esc(from.name)}</b> が <b>${esc(to.name)}</b> の カードを 1まい うばった！</p>`,
      }));
      await gainCard(from, cid);
      break;
    }
    case 'relay':
      S.relays.push({ holder: to.i, by: from.i, fuse: bombFuse(), fresh: true });
      sfx('hit');
      Stage.fx('bombTo', from.i, to.i);
      Stage.sad(to.i);
      paintPlayers(); bump(to.i);
      Stage.fx('ring', to.i, 0xFF7A3D);
      Stage.fx('gloom', to.i);
      floater(to.i, 'ばくだん！', true);
      toast(`${to.name} に ばくだんが ついた！ 正解すると つぎの 人へ うつるよ${S.players.length > 2 ? `（${from.name} は とばす）` : ''}`, 'bad');
      await wait(1900);
      break;
    case 'ijiwaru':
      await chooseIjiwaru(from, to);
      break;
  }
}

/* ---------- どっかんリレー ---------- */
// 問題に 正解したら、もっている ばくだんを つぎの 順番の 人へ（3人いじょうなら、つけた人は とばす）
async function passBombs(p) {
  const mine = S.relays.filter(b => b.holder === p.i);
  if (!mine.length) return;
  mine.forEach(b => { b.holder = bombNext(S.players.length, p.i, b.by); });
  const to = [...new Set(mine.map(b => b.holder))].map(i => S.players[i]);
  sfx('card');
  to.forEach(q => { if (q !== p) Stage.fx('bombTo', p.i, q.i); });
  to.forEach(q => Stage.fx('ring', q.i, 0xFF7A3D));
  paintPlayers(); to.forEach(q => bump(q.i));
  toast(`正解！ ばくだんは ${to.map(q => q.name).join(' と ')} へ うつった！`, 'good');
  await wait(1500);
}
// 番が 1つ おわるごとに 火が すすむ。0に なったら もっている 人が 5マス もどる
async function tickBombs() {
  const boom = [];
  for (const b of S.relays) {
    if (b.fresh) { b.fresh = false; continue; }   // つけた その番は 数えない
    if (--b.fuse <= 0) boom.push(b);
  }
  for (const b of boom) {
    const q = S.players[b.holder];
    S.relays.splice(S.relays.indexOf(b), 1);
    const back = Math.min(5, q.pos);
    await lookAt(q.i, 700);
    sfx('boom');
    Stage.fx('boom', q.i);
    Stage.sad(q.i);
    paintPlayers(); bump(q.i);
    await splash(`<div class="boom-pop">${BOMB_ICON}</div><div class="big">どっかーん！</div>`);
    if (back) await move(q, -back);
    toast(back ? `${q.name} の ところで ばくはつ！ ${back}マス もどった！` : `${q.name} の ところで ばくはつ！ スタートなので もどらなかった`, 'bad');
    await wait(1300);
    lookBack();
  }
}

/* ---------- いじわる出題 ---------- */
// from が 3つの 漢字から えらぶ → to の つぎの番の 問題に なる（はねかえされたら 立場が ぎゃく）
async function chooseIjiwaru(from, to) {
  const qs = Array.from({ length: IJIWARU.choices }, () => S.bag.next());
  // 読む人に 先に 見えないように かくす（1台で 人が えらぶときは みんなで 見る）
  const hide = !to.cpu && (NET ? !NET.isMe(from) : !!from.cpu);
  const v = await choose(from, {
    tone: 'card', title: `${esc(to.name)} に 読ませる 漢字は？`,
    body: `<p>${ava(from)} <b>${esc(from.name)}</b> が えらぶよ。<br>まちがえたら、${esc(to.name)} は <b>${IJIWARU.back}マス もどる</b>。<br>正解されると、${esc(to.name)} に <b>＋${IJIWARU.reward}ポイント</b></p>
      <div class="kk-row">${qs.map((q, k) => `<button type="button" class="kk-btn ij-btn" data-v="${k}" style="--n:${hide ? 1 : Array.from(q.kanji).length}"><span>${hide ? '？' : esc(q.kanji)}</span></button>`).join('')}</div>`,
    buttons: [],
  }, {
    kind: 'ijiwaru',
    cpu: () => planIjiwaru(from, qs),
    sel: x => `.kk-btn[data-v="${x}"]`,
    ms: 2600,
    mount: (el, finish) => { $$('.kk-btn', el).forEach(b => b.addEventListener('click', () => { sfx('tap'); finish(Number(b.dataset.v)); })); },
  });
  to.nextQ.push({ q: qs[v] || qs[0], by: from.i });
  sfx('hit');
  paintPlayers(); bump(to.i);
  Stage.fx('gloom', to.i);
  floater(to.i, 'いじわる出題！', true);
  toast(`${to.name} の つぎの 問題が きまった…！ 読めるかな？`, 'bad');
  await wait(1700);
}

/* ---------- どこまでいける？ ---------- */
// 1問 正解するたびに ＋2マス。つづけるか やめるか えらぶ。まちがえたら 0マス。オンラインでは ほかの人は 見ているだけ
async function dokoRun(p) {
  const id = gameId;
  setRollReady(false);
  renderHand();
  const stairs = k => `<div class="dk">${Array.from({ length: DOKO.max }, (_, x) => `<i class="${x < k ? 'on' : ''}" style="--k:${x}">${x === k - 1 ? ava(p) : ''}<b>${dokoSteps(x + 1)}</b></i>`).join('')}</div>`;
  let k = 0;
  while (k < DOKO.max) {
    const { q, by } = takeQuestion(p);
    p.stats.asked++;
    const { res } = await askQuestion(p, q, {
      hint: p.hint, solo: true, tags: [`${k + 1}問め：正解で ${dokoSteps(k + 1)}マス`, ...(by ? [meanTag(by)] : [])],
      cpu: p.cpu ? planAnswer(p, q, S.settings.time, p.hint, !!by) : null,
    });
    const word = `<ruby>${esc(q.kanji)}<rt>${esc(q.yomi)}</rt></ruby>`;
    if (!res.correct) {
      p.stats.missed.push(q);
      sfx('bad');
      Stage.sad(p.i);
      await dlg(au({
        tone: 'bad', title: k ? 'あー！ 0マスに…' : 'ざんねん…',
        body: `<p>${res.timeout ? '時間ぎれ！ ' : ''}正しい 読みは…</p><div class="r-word">${word}</div>${res.input ? `<p class="r-yours">こたえ：${esc(res.input)}</p>` : ''}
          <p>${k ? `せっかくの <b>${dokoSteps(k)}マス</b>が きえちゃった！` : `<b>${esc(p.name)}</b> は 進めません`}${by ? meanLose(p) : ''}</p>`,
        buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
      }, 2600));
      if (by) await meanBack(p, by);
      return;
    }
    p.stats.correct++;
    k++;
    sfx('good');
    if (by) {
      p.points += IJIWARU.reward;
      paintPlayers(); bump(p.i);
      Stage.fx('coins', p.i, 6);
      floater(p.i, `＋${IJIWARU.reward}`);
      await wait(600);
    }
    await passBombs(p);
    await growEggs(p);
    chk(id);
    if (S.ended) return;
    const n = dokoSteps(k), goal = p.pos + n >= GOAL;
    if (k >= DOKO.max || goal) {
      await dlg(au({
        tone: 'good', title: goal ? 'ゴールに とどく！' : `${DOKO.max}問 ぜんぶ 正解！`,
        body: `<div class="r-word sm">${word}</div>${stairs(k)}<p class="r-move"><b>${n}</b> マス 進む！</p>`,
        buttons: [{ label: '進む！', value: true, kind: 'primary big' }],
      }, 2400));
      break;
    }
    const go = await choose(p, {
      tone: 'good', title: `せいかい！ ${k}問 れんぞく`,
      body: `<div class="r-word sm">${word}</div>${stairs(k)}<p>いま やめると <b>${n}マス</b>。<br>つぎも 正解なら <b>${dokoSteps(k + 1)}マス</b>、まちがえると <b>0マス</b></p>`,
      buttons: [{ label: 'もう1問 いく！', value: 1, kind: 'primary dk-go' }, { label: `やめて ${n}マス 進む`, value: 0, kind: 'dk-stop' }],
    }, { kind: 'doko', cpu: () => planDoko(p, k, p.hint), sel: v => (v ? '.dk-go' : '.dk-stop'), ms: 2200 });
    if (!go) break;
  }
  return goAndLand(p, dokoSteps(k));
}

/* ---------- びっくりプレゼント ---------- */
async function presentGame(p, to) {
  const goods = `<b>${PRESENT.points}ポイント</b>`, trap = `<b>${PRESENT.back}マス もどる ワナ</b>`;
  // 1台で 遊んでいて ほかにも 人が いるときは、中身を 見られないように する
  if (!NET && !p.cpu && S.players.filter(q => !q.cpu).length > 1) {
    sfx('turn');
    await dlg({
      tone: 'card', title: `${esc(p.name)} さんだけ 見てね`,
      body: `${ava(p, 'lg')}<p>${esc(p.name)} さんが、箱の 中身を きめるよ。<br>ほかの 人は 見ないでね！</p>`,
      buttons: [{ label: 'じゅんび できた', value: true, kind: 'primary big' }],
    });
  }
  const inside = await choose(p, {
    tone: 'card', title: '箱に なにを 入れる？',
    body: `<p>${ava(p)} → ${ava(to)} <b>あけたら</b> ${esc(to.name)} が 中身を うける。<br><b>かえされたら</b> ${esc(p.name)} が うけるよ</p>
      <p class="note">ワナを あけさせるか、${PRESENT.points}ポイントを かえさせたら、${esc(p.name)} は <b>${PRESENT.win}マス 進める</b>！</p>
      <div class="kk-row"><button type="button" class="kk-btn pr-btn" data-v="1">${GIFT_ART.points}<b>${PRESENT.points}ポイント</b></button><button type="button" class="kk-btn pr-btn" data-v="0">${GIFT_ART.trap}<b>${PRESENT.back}マス もどる ワナ</b></button></div>`,
    buttons: [],
  }, {
    kind: 'prbox', cpu: () => planPresent(), sel: () => null, ms: 2000,   // なにを えらんだかは 光らせない
    mount: (el, finish) => { $$('.pr-btn', el).forEach(b => b.addEventListener('click', () => { sfx('tap'); finish(Number(b.dataset.v)); })); },
  });
  sfx('card');
  const open = await choose(to, {
    tone: 'card', title: `${esc(to.name)} に プレゼント！`,
    body: `<div class="gift-art wob">${GIFT_ART.box}</div><p>${ava(p)} <b>${esc(p.name)}</b> から とどいたよ。<br>中身は ${goods}か、${trap}。</p><p class="note">ワナを あけたり、ポイントを かえしたり すると、${esc(p.name)} が ${PRESENT.win}マス 進むよ</p><p>${esc(to.name)} さん、どうする？</p>`,
    buttons: [{ label: 'あける！', value: 1, kind: 'primary pr-open' }, { label: `${esc(p.name)} に かえす`, value: 0, kind: 'pr-back' }],
  }, { kind: 'propen', cpu: () => planOpen(), sel: v => (v ? '.pr-open' : '.pr-back'), ms: 2600 });
  const who = presentTo(p, to, open ? 'open' : 'back');
  const back = Math.min(PRESENT.back, who.pos);
  const won = presentWin(inside, open);   // あいてが ひっかかった（ワナを あけた・ポイントを かえした）
  sfx(inside ? 'good' : 'boom');
  await dlg(au({
    tone: inside ? 'good' : 'bad', title: inside ? `${PRESENT.points}ポイント だった！` : 'ワナ だった！',
    body: `<div class="gift-art">${inside ? GIFT_ART.points : GIFT_ART.trap}</div><p>${open ? `${esc(to.name)} が あけた！` : `${esc(to.name)} が かえしたので、${esc(p.name)} が うけるよ！`}</p>
      <p>${ava(who)} <b>${esc(who.name)}</b> は ${inside ? `${goods} もらった！` : back ? `<b>${back}マス</b> もどる…` : 'スタートなので そのまま'}</p>
      ${won ? `<p>${esc(p.name)} の さくせん せいこう！ <b>${PRESENT.win}マス</b> 進む</p>` : ''}`,
    buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
  }, 2800));
  await lookAt(who.i, 400);
  Stage.fx('gift', who.i, !!inside);
  if (inside) {
    who.points += PRESENT.points;
    sfx('point');
    paintPlayers(); bump(who.i);
    floater(who.i, `＋${PRESENT.points}`);
    await wait(900);
  } else if (back) {
    Stage.sad(who.i);
    await wait(300);
    await move(who, -back);
    await wait(500);
  }
  if (won && !S.ended) {
    await lookAt(p.i, 400);
    Stage.fx('charge', p.i, 0xFFC83D);
    floater(p.i, `＋${PRESENT.win}マス`);
    toast(`${p.name} の さくせん せいこう！ ${PRESENT.win}マス 進む`, 'good');
    await wait(700);
    await move(p, PRESENT.win, { shops: true });
    await wait(300);
  }
  lookBack();
}

/* ---------- ひっぱりあげる ---------- */
async function pullUp(p) {
  const q = lastBehind(S.players, p);
  if (!q) return;
  await lookAt(q.i, 600);
  Stage.fx('pull', p.i, q.i);
  toast(`${p.name} が ${q.name} を ひっぱりあげた！ ${HIPPARI.steps}マス 進む`, 'good');
  await wait(700);
  await move(q, HIPPARI.steps);
  if (q.pos >= GOAL) { lookBack(); return reachGoal(q); }
  await wait(300);
  lookBack();
  p.points += HIPPARI.points;
  sfx('point');
  paintPlayers(); bump(p.i);
  Stage.fx('coinsTo', q.i, p.i);
  floater(p.i, `＋${HIPPARI.points}`);
  toast(`${q.name} から おれい！ ＋${HIPPARI.points}ポイント`, 'good');
  await wait(1300);
}

/* ---------- 画数ダッシュ ---------- */
const KAKUSU_SEC = 10;
// 漢字を 3つから えらぶ → 画数の 一の位が 進む数。時間ぎれは いちばん 小さい目
async function chooseKakusu(p) {
  const items = pickKakusu(S.settings.grade);
  const min = items.reduce((a, b) => (b.steps < a.steps ? b : a));
  const local = !p.cpu && (!NET || NET.isMe(p));
  const v = await choose(p, {
    tone: 'card', title: 'どの漢字に する？', cls: 'kakusu-sheet',
    body: `<div class="kk-top"><p>画数の <b>一の位</b>が 進む数に なるよ<br><small>（9画なら 9マス、12画なら 2マス）</small></p>
      ${local ? `<div class="timer"><svg viewBox="0 0 60 60"><circle class="track" cx="30" cy="30" r="25"/><circle class="bar" cx="30" cy="30" r="25" pathLength="1"/></svg><b>${KAKUSU_SEC}</b></div>` : ''}</div>
      <div class="kk-row">${items.map((x, k) => `<button type="button" class="kk-btn" data-v="${k}"><span>${x.k}</span></button>`).join('')}</div>`,
    buttons: [],
  }, {
    kind: 'kakusu',
    cpu: () => planKakusu(p, items),
    sel: x => `.kk-btn[data-v="${x}"]`,
    ms: 2600,
    mount: (el, finish) => {
      let done = false;
      const end = x => { if (done) return; done = true; finish(x); };
      $$('.kk-btn', el).forEach(b => b.addEventListener('click', () => { sfx('tap'); end(Number(b.dataset.v)); }));
      const stop = countdown($('.timer', el), KAKUSU_SEC, () => end(-1));
      return () => { done = true; stop(); };
    },
  });
  const hit = items[v] || min;
  const best = items.every(x => x.steps <= hit.steps);
  sfx(hit.steps >= 6 ? 'good' : 'rolled');
  await dlg(au({
    tone: hit.steps >= 6 ? 'good' : 'card', title: v < 0 ? '時間ぎれ！' : best ? 'いちばん いいのを えらんだ！' : hit.steps ? '画数は…' : 'ざんねん！ 0マス',
    body: `<div class="kk-row">${items.map(x => `<div class="kk-res ${x === hit ? 'on' : ''}"><span>${x.k}</span><b>${x.strokes}画</b><small>${x.steps}マス</small></div>`).join('')}</div>
      <p>${v < 0 ? 'いちばん 小さい目に なったよ。' : ''}${hit.steps ? `問題に 正解すると <b>${hit.steps}マス</b> 進める！` : '0マスなので、進めないよ。でも 正解すると ポイントは もらえる！'}</p>`,
    buttons: [{ label: '問題へ', value: true, kind: 'primary big' }],
  }, 3000));
  return hit.steps;
}
// 丸い タイマー（画面が かくれて 絵が 止まっても、時間ぎれは 決める）。もどり値：止める 関数
function countdown(tEl, sec, onEnd) {
  const start = performance.now(), bar = $('.bar', tEl), num = $('b', tEl);
  let last = -1, over = false;
  const tick = () => {
    if (over) return;
    const l = Math.max(0, sec - (performance.now() - start) / 1000), c = Math.ceil(l);
    bar.style.strokeDashoffset = String(-(1 - l / sec));
    if (c !== last) {
      last = c;
      num.textContent = c;
      tEl.classList.toggle('danger', c <= 5);
      if (c <= 5 && c) sfx('tick');
    }
    if (l <= 0) { over = true; clearInterval(iv); onEnd(); }
  };
  const iv = setInterval(tick, 100);
  return () => { over = true; clearInterval(iv); };
}

/* ---------- かぶったらダメ！ ---------- */
const UNIQUE_SEC = 15;   // オンラインの しめきり（1台のときは なし）
const numPad = `<div class="uq-row">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="uq-btn" data-v="${n}">${n}</button>`).join('')}</div>`;
async function uniqueGame(p) {
  const id = gameId, n = S.players.length;
  // CPU・ぬけた人・時間ぎれの 数は、どの iPad でも 同じに なるように 先に ぜんぶ きめておく
  const picks = S.players.map(() => 1 + Math.floor(rand() * 5));
  const order = S.players.map((_, k) => S.players[(p.i + k) % n]);
  const rule = `だれとも <b>かぶらなかった</b> 人だけ、その数だけ 進めるよ<br><small>（カードを 使った ${esc(p.name)} は ${UNIQUE_USER}ばい）</small>`;
  if (!NET) {
    const humans = order.filter(q => !q.cpu);
    for (const q of humans) {
      if (humans.length > 1) {
        sfx('turn');
        await dlg({
          tone: 'card', title: `${esc(q.name)} さんだけ 見てね`,
          body: `${ava(q, 'lg')}<p><b>${esc(q.name)}</b> さんに iPad を わたしてね。<br>ほかの 人は 見ないでね！</p>`,
          buttons: [{ label: 'わたしたよ', value: true, kind: 'primary big' }],
        });
      }
      picks[q.i] = await dlg({
        tone: 'card', title: '1つ えらんでね',
        body: `<p>${ava(q)} <b>${esc(q.name)}</b> さんの 番だよ</p><p>${rule}</p>${numPad}`, buttons: [],
        mount: (el, finish) => { $$('.uq-btn', el).forEach(b => b.addEventListener('click', () => { sfx('tap'); finish(Number(b.dataset.v)); })); },
      });
    }
  } else {
    // みんなが 同時に 自分の iPad で えらぶ（書く 場所は 先に とっておく）
    const slots = S.players.map(q => (q.cpu ? null : NET.reserve()));
    const my = me(), mine = my && !my.cpu ? my : null;
    let choosePick;
    const picked = new Promise(res => { choosePick = res; });
    const all = Promise.all(S.players.map(q => (!slots[q.i] ? null : q === mine ? picked.then(v => slots[q.i].write('uniq', v)) : slots[q.i].wait(q))));
    all.catch(() => {});
    const es = await dlg({
      tone: 'card', title: mine ? '1つ えらんでね' : 'みんなが えらんでいます…', buttons: [],
      body: mine ? `<div class="kk-top"><p>${rule}</p><div class="timer"><svg viewBox="0 0 60 60"><circle class="track" cx="30" cy="30" r="25"/><circle class="bar" cx="30" cy="30" r="25" pathLength="1"/></svg><b>${UNIQUE_SEC}</b></div></div>${numPad}<p class="note uq-note">ほかの 人には 見えないよ</p>` : `<p>${rule}</p>`,
      mount: (el, finish) => {
        let done = false, stop = () => {};
        const take = v => {
          if (done) return;
          done = true;
          stop();
          $$('.uq-btn', el).forEach(b => { b.disabled = true; b.classList.toggle('on', Number(b.dataset.v) === v); });
          $('.uq-note', el).textContent = 'みんなを まっています…';
          choosePick(v);
        };
        if (mine) {
          $$('.uq-btn', el).forEach(b => b.addEventListener('click', () => { sfx('tap'); take(Number(b.dataset.v)); }));
          stop = countdown($('.timer', el), UNIQUE_SEC, () => take(picks[mine.i]));
        }
        all.then(v => finish(v), () => {});
        return () => { done = true; stop(); };
      },
    });
    chk(id);
    S.players.forEach((q, k) => {
      if (!slots[k]) return;
      const e = es[k];
      if (!e) throw new Abort();
      if (e.k === 'leave') leaveTo(e);
      else picks[k] = e.v;
    });
  }
  sfx('turn');
  await splash('<div class="big">せーの！</div>');
  const win = uniqueWinners(picks), steps = uniqueSteps(picks, p.i);
  sfx(win.some(Boolean) ? 'good' : 'bad');
  await dlg(au({
    tone: win.some(Boolean) ? 'good' : 'bad', title: win.some(Boolean) ? 'かぶったのは だれ？' : 'みんな かぶった！',
    body: `<div class="side-list">${order.map(q => `<div class="side-row ${win[q.i] ? 'ok' : 'ng'}">${ava(q)}<span class="nm">${esc(q.name)}</span><b class="uq-num">${picks[q.i]}</b><b class="mk">${win[q.i] ? '○' : '×'}</b><span class="tx">${win[q.i] ? `${q === p ? `${UNIQUE_USER}ばいで ` : ''}${steps[q.i]}マス 進む！` : 'かぶった…'}</span></div>`).join('')}</div>`,
    buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
  }, 3600));
  for (const q of order) {
    if (!win[q.i]) continue;
    await lookAt(q.i, 350);
    Stage.fx('charge', q.i, 0x8CF0A8);
    floater(q.i, `＋${steps[q.i]}マス`);
    await move(q, steps[q.i]);
    if (q.pos >= GOAL) { lookBack(); return reachGoal(q); }
    await wait(300);
  }
  lookBack();
}

/* ---------- ふしぎなたまご ---------- */
// 自分の番の 問題に 正解するたびに 1つ そだつ。3回目で かえる
async function growEggs(p) {
  const eggs = p.cards.filter(c => CARDS[c].hold).length;
  if (!eggs) return;
  let hatch = 0;
  p.cards = p.cards.map(c => {
    if (!CARDS[c].hold) return c;
    const next = eggNext(c);
    if (!next) hatch++;
    return next;
  }).filter(Boolean);
  paintPlayers(); renderHand();
  const left = Math.min(...p.cards.filter(c => CARDS[c].hold).map(c => CARDS[c].left));
  if (left < Infinity) {
    // たまごを もっていることは 本人にだけ 知らせる（オンラインは 進む はやさを そろえるため、だまって 同じだけ 待つ）
    if (sees(p)) { sfx('card'); toast(`${p.name} の たまごが そだった！ あと ${left}問 正解で かえるよ`, 'good'); }
    if (NET || sees(p)) await wait(1400);
  }
  for (; hatch > 0 && !S.ended; hatch--) await hatchEgg(p);
}
const HATCH = {
  dash: { title: 'はやあし鳥が 生まれた！', text: 'せなかに のって <b>8マス</b> 進むよ！', btn: 'のる！' },
  points: { title: 'たからものが 出てきた！', text: '<b>50ポイント</b> ゲット！', btn: 'やったね' },
  cards: { title: 'カードが 出てきた！', text: 'カードを <b>2まい</b> もらえるよ！', btn: 'やったね' },
  monster: { title: 'かいじゅうが 生まれた！', text: 'おどろいて、ほかの みんなが <b>3マス</b> もどるよ！', btn: 'いけー！' },
  boiled: { title: 'ゆでたまごだった！', text: 'おいしく 食べて <b>10ポイント</b>', btn: 'もぐもぐ' },
};
async function hatchEgg(p, got = pickHatch()) {
  const h = HATCH[got];
  await lookAt(p.i, 300);
  Stage.fx('egg', p.i, true);
  sfx('roll');
  await splash(`<div class="egg-shake">${cardHTML('egg2', { cls: 'big' })}</div><div class="big small">${esc(p.name)} の たまごが かえる！</div>`);
  sfx(got === 'boiled' ? 'card' : 'win');
  await dlg(au({
    tone: 'good', title: h.title,
    body: `<div class="hatch-art">${HATCH_ART[got]}</div><p>${h.text}</p>`,
    buttons: [{ label: h.btn, value: true, kind: 'primary big' }],
  }, 2800));
  if (got === 'points' || got === 'boiled') {
    const n = got === 'points' ? 50 : 10;
    p.points += n;
    paintPlayers(); bump(p.i);
    Stage.fx('coins', p.i, n > 20 ? 14 : 5);
    floater(p.i, `＋${n}`);
    sfx('point');
    await wait(900);
  } else if (got === 'cards') await drawTwo(p);
  else if (got === 'dash') {
    await move(p, 8, { shops: true });
    if (p.pos >= GOAL) { lookBack(); return reachGoal(p); }
  } else {
    sfx('boom');
    Stage.setView('overview');
    await wait(900);
    const others = S.players.filter(q => q !== p && q.pos > 0);
    others.forEach(q => { Stage.fx('boom', q.i); Stage.sad(q.i); });
    for (const q of others) await move(q, -3);
    toast('ほかの みんなは 3マス もどった！', 'bad');
    await wait(1200);
    Stage.setView('follow');
  }
  lookBack();
}

// こうげきされた人に「反撃カードを使う？」と聞く
async function askCounter(attacker, target, id) {
  const owned = [...new Set(target.cards.filter(c => CARDS[c].kind === 'counter'))];
  const vs = `<div class="vs">${ava(attacker, 'lg')}<span class="vs-arrow">→</span>${ava(target, 'lg')}</div>`;
  const came = `<b>${esc(attacker.name)}</b> の「${CARDS[id].name}」が きた！`;
  const thinking = target.cpu ? `<p class="note">${esc(target.name)}（CPU）が かんがえ中…</p>` : '';
  const hidden = { title: 'こうげき！', body: `${vs}<p>${came}</p>${thinking}`, buttons: [] };   // ほかの人の 画面
  if (!owned.length) {
    // オンライン：反撃カードを もっていないことも わからないように、もっているときと 同じ 画面を 少し 出す
    // （カードが 0まいなら、もっていないのは まい数で わかるので そのまま 進む）
    if (!NET || !target.cards.length) return null;
    const ms = target.cpu ? 1900 : 1500 + Math.floor(rand() * 1000);
    await lookAt(target.i, 300);
    sfx('turn');
    await dlg({
      tone: 'alert', cls: 'cpu', auto: ms, autoValue: true,
      ...(sees(target)
        ? { title: `${esc(target.name)} さん！`, body: `${vs}<p>${came}<br>反撃カードは もっていないよ</p>`, buttons: [] }
        : { ...hidden, body: hidden.body + (target.cpu ? '' : `<p class="note watch-note">${esc(target.name)} さんが えらんでいます…</p>`) }),
    });
    if (!sees(target)) toast(`${target.name} は 反撃しなかった`);
    await wait(700);
    return null;
  }
  await lookAt(target.i, 300);
  sfx('turn');
  const wasCpu = !!target.cpu;
  const v = await choose(target, secret([target], {
    tone: 'alert', title: `${esc(target.name)} さん！`,
    body: `${vs}
      <p>${came}<br>反撃カードを 使う？</p>
      <div class="card-row">${owned.map(c => cardHTML(c)).join('')}</div>`,
    buttons: [
      ...owned.map(c => ({ label: `${CARDS[c].name}を 使う`, value: c, kind: 'primary' })),
      { label: '使わない', value: 'none' },
    ],
  }, hidden, `<p>${came}<br><small>${esc(target.name)} さんに iPad を わたしてね</small></p>`), {
    kind: 'counter',
    cpu: () => planCounter(target, attacker, id, owned),
    ms: 1900,
  });
  if ((wasCpu || isRemote(target)) && v === 'none') { toast(`${target.name} は 反撃しなかった`); await wait(700); }
  if (v === 'none') return null;
  target.cards.splice(target.cards.indexOf(v), 1);
  target.stats.cardsUsed++;
  paintPlayers();
  return v;
}

/* ---------- カードを手に入れる ---------- */
async function gainCard(p, id) {
  if (p.cards.length < HAND_MAX) {
    p.cards.push(id);
    Stage.fx('cardGet', p.i, 1);
    paintPlayers(); renderHand(); bump(p.i);
    return;
  }
  // 手札がいっぱい → 1まい すてる（新しいカードをすててもよい）
  const all = [...p.cards, id];
  const v = await choose(p, secret([p], {
    tone: 'card', title: '手札が いっぱい！',
    body: `<p>カードは ${HAND_MAX}まいまで。<b>すてる カードを 1まい</b> えらんでね。</p>
      <div class="card-row pickable">${all.map((c, k) => `<div class="pick-card" data-k="${k}">${cardHTML(c)}${k === all.length - 1 ? '<span class="new-tag">NEW</span>' : ''}</div>`).join('')}</div>`,
    buttons: [],
  }, {
    body: `<p><b>${esc(p.name)}</b> が すてる カードを えらぶよ</p><div class="card-row">${backHTML().repeat(all.length)}</div>`,
  }), {
    kind: 'discard',
    cpu: () => planDiscard(p, all),
    sel: v => `.pick-card[data-k="${v}"]`,
    mount: (el, finish) => { $$('.pick-card', el).forEach(b => b.addEventListener('click', () => { sfx('tap'); finish(Number(b.dataset.k)); })); },
  });
  all.splice(v, 1);
  p.cards = all;
  paintPlayers(); renderHand();
}

async function cardTile(p) {
  const id = drawCard();
  sfx('card');
  await dlg(secret([p], au({
    tone: 'card', title: 'カードを ゲット！',
    body: `<div class="card-big"><div class="flip">${cardHTML(id, { cls: 'big front' })}${backHTML('big flip-back')}</div></div><p><b>${CARDS[id].name}</b>：${CARDS[id].desc}</p><p><span class="chip">${timingText(id)}</span></p>`,
    buttons: [{ label: 'やったね', value: true, kind: 'primary' }],
  }), {
    body: `<div class="card-big">${backHTML('big')}</div><p><b>${esc(p.name)}</b> が カードを 1まい もらった！</p>`,
    buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
  }));
  await gainCard(p, id);
}

// くじびき：2まい ひく
async function drawTwo(p) {
  const ids = [drawCard(), drawCard()];
  sfx('card');
  await dlg(secret([p], au({
    tone: 'card', title: 'くじびき！',
    body: `<div class="card-row">${ids.map(id => `<div class="flip">${cardHTML(id, { cls: 'big front' })}${backHTML('big flip-back')}</div>`).join('')}</div><p>${ids.map(id => `<b>${CARDS[id].name}</b>`).join(' と ')} が 出た！</p>`,
    buttons: [{ label: 'やったね', value: true, kind: 'primary' }],
  }, 2300), {
    body: `<div class="card-row">${backHTML('big').repeat(2)}</div><p><b>${esc(p.name)}</b> が カードを 2まい もらった！</p>`,
    buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
  }));
  for (const id of ids) await gainCard(p, id);
}

// rest があるときは「とちゅうで よった お店」（買い物のあと のこりを 進む）
async function shop(p, { rest = 0 } = {}) {
  const items = shopItems(3);
  sfx('turn');
  const v = await choose(p, secret([p], {
    tone: 'shop', cls: 'wide', title: rest ? 'お店に よった！' : 'いらっしゃいませ！',
    body: `<p>${ava(p)}<span class="wallet"><b>${p.points}</b> ポイント もっている</span></p>
      <div class="card-row shop-row">${items.map((id, k) => {
        const ok = p.points >= CARDS[id].price;
        return `<button type="button" class="buy ${ok ? '' : 'cant'}" data-k="${k}" ${ok ? '' : 'disabled'}>${cardHTML(id)}<span class="price-tag">${CARDS[id].price}<small>ポイント</small></span><small>${CARDS[id].desc}</small>${ok ? '' : '<em>ポイントが たりない</em>'}</button>`;
      }).join('')}</div>
      <p class="note">1まい 買えます${p.cards.length >= HAND_MAX ? '（手札が いっぱいなので、買うと 1まい すてます）' : ''}${rest ? `<br>買い物の あと、のこり <b>${rest}マス</b> 進むよ` : ''}</p>`,
    buttons: [{ label: rest ? '買わずに 進む' : '買わない', value: -1 }],
  }, {
    title: 'お買い物中…',
    body: `<p>${ava(p)}<b>${esc(p.name)}</b> が お店で えらんでいるよ</p><div class="card-row">${backHTML().repeat(items.length)}</div>`,
    buttons: [],
  }), {
    kind: 'shop',
    cpu: () => planShop(p, items),
    sel: v => (v >= 0 ? `.buy[data-k="${v}"]` : null),
    ms: 2200,
    mount: (el, finish) => { $$('.buy:not(.cant)', el).forEach(b => b.addEventListener('click', () => { sfx('tap'); finish(Number(b.dataset.k)); })); },
  });
  if (v < 0) { if (!rest) { toast('またきてね！'); await wait(900); } return; }
  const id = items[v];
  p.points -= CARDS[id].price;
  sfx('point');
  floater(p.i, `−${CARDS[id].price}`, true);
  paintPlayers();
  toast(sees(p) ? `「${CARDS[id].name}」を 買った！` : `${p.name} は カードを 1まい 買った！`, 'good');
  await gainCard(p, id);
  await wait(500);
}


/* ---------- 決闘（ミニゲーム6つから ランダム） ---------- */
// 同じマスに 止まったら 50%で 決闘。勝った人が ポイントを うばい、負けた人は 2マス もどる
const DUEL_GAMES = [
  { id: 'memory', name: '部首しんけいすいじゃく', run: (a, b) => duelMemory(a, b) },
  { id: 'speed', name: '読み早押し対決', run: (a, b) => duelSpeed(a, b) },
  { id: 'jukugo', name: '熟語つなぎ', run: (a, b) => duelSpeed(a, b, 'juku') },
  // 2026-12-25 ゆぐが えらんだ 3つ
  { id: 'tug', name: '漢字つなひき', run: (a, b) => duelTug(a, b) },
  { id: 'kaku', name: '画数じゅんばんタッチ', run: (a, b) => duelTiles(a, b, 'kaku') },
  { id: 'nakama', name: '部首なかまさがし', run: (a, b) => duelTiles(a, b, 'nakama') },
];
const DUEL_PTS = 20;
let devDuel = null;      // 確認用（__dev.forceDuel）：決闘を かならず 起こして、この ミニゲームに する
const DUEL_RATE = 0.5;   // 同じマスに 止まったとき 決闘に なる かくりつ
// もどり値：true＝番の人が 負けて もどった（このあとの マスの できごとは なし）
async function maybeDuel(p) {
  if (S.ended || p.pos <= 0 || p.pos >= GOAL) return false;
  const there = S.players.filter(q => q !== p && q.pos === p.pos && laneAt(q) === laneAt(p));   // 分かれ道で 道が ちがえば べつの マス
  if (!there.length) return false;
  const foe = there.sort((a, b) => b.points - a.points || a.i - b.i)[0];
  // 決闘に なるのは 50%（運のたね から 決めるので オンラインでも みんな 同じ）
  const happen = rand() < DUEL_RATE || !!devDuel;
  await lookAt(foe.i, 200);
  sfx('turn');
  await splash(`<div class="vs">${ava(p, 'lg')}<span class="vs-arrow">？</span>${ava(foe, 'lg')}</div><div class="big small">${esc(foe.name)} と 同じマス！ 決闘…？</div>`);
  if (!happen) {
    lookBack();
    toast('今回は 決闘なし！', 'good');
    await wait(1000);
    return false;
  }
  return doDuel(p, foe);
}
// 決闘の 本体（同じマスに 止まったとき・はたしじょうを 使ったとき）。もどり値：true＝p が 負けた
// card＝はたしじょうで いどんだ：p は 負けても もどらない・勝ったら さらに 3マス 進む
async function doDuel(p, foe, card = false) {
  const drawn = DUEL_GAMES[Math.floor(rand() * DUEL_GAMES.length)];
  const game = DUEL_GAMES.find(x => x.id === devDuel) || drawn;
  await lookAt(foe.i, 300);
  Stage.fx('clash', p.i, foe.i);
  await duelIntro(p, foe, game.name);
  lookBack();
  const { winner, got, recap } = await game.run(p, foe);
  const loser = winner === p ? foe : p;
  const amt = Math.min(DUEL_PTS, loser.points);
  const safe = card && loser === p;   // はたしじょうを 使った人は 負けても もどらない
  const back = safe ? 0 : Math.min(2, loser.pos);   // スタートより うしろへは もどれない
  const bonus = card && winner === p ? HATASHI.win : 0;
  const list = recap;
  sfx('win');
  await dlg(au({
    tone: 'good', title: `${esc(winner.name)} の かち！`,
    body: `<div class="vs">${ava(winner, 'lg')}<span class="vs-arrow">${got[winner.i]} − ${got[loser.i]}</span>${ava(loser, 'lg')}</div>
      <p><b>${esc(winner.name)}</b> は ${amt ? `<b>${esc(loser.name)}</b> から ${amt}ポイント ゲット！` : `${esc(loser.name)} が ポイントを もっていなかった…`}<br><b>${esc(loser.name)}</b> は ${back ? `${back}マス もどる` : safe ? 'はたしじょうなので もどらない' : 'スタートなので もどらない'}${bonus ? `<br><b>${esc(winner.name)}</b> は はたしじょうの ごほうびで <b>${bonus}マス</b> 進む！` : ''}</p>
      <div class="dl-list">${list}</div>`,
    buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
  }, 3200));
  loser.points -= amt;
  winner.points += amt;
  paintPlayers();
  bump(winner.i); bump(loser.i);
  if (amt) { Stage.fx('coinsTo', loser.i, winner.i); floater(winner.i, `＋${amt}`); floater(loser.i, `−${amt}`, true); sfx('point'); }
  if (back) {
    await lookAt(loser.i, 500);
    sfx('hit');
    Stage.sad(loser.i);
    await wait(300);
    await move(loser, -back);
    toast(`${loser.name} は ${back}マス もどった`, 'bad');
    await wait(900);
  }
  if (bonus && !S.ended) {
    await lookAt(p.i, 400);
    Stage.fx('charge', p.i, 0xFFC83D);
    floater(p.i, `＋${bonus}マス`);
    toast(`はたしじょうの ごほうび！ ${p.name} は ${bonus}マス 進む`, 'good');
    await wait(700);
    await move(p, bonus, { shops: true });
    await wait(300);
  }
  lookBack();
  return loser === p;
}

// 決闘の はじまり：画面いっぱいの 演出（光の すじ・左右から 登場・VSで ぶつかる・決闘！！が ドーン）
async function duelIntro(a, b, sub = '部首しんけいすいじゃく') {
  let el = $('#duel-intro');
  if (!el) { el = document.createElement('div'); el.id = 'duel-intro'; document.body.append(el); }
  const side = (p, cls) => `
    <div class="di-side ${cls}" style="--c:${charDef(p.char).ui}">
      <div class="di-ava">${ava(p)}</div>
      <div class="di-name">${esc(p.name)}</div>
    </div>`;
  const sparks = Array.from({ length: 14 }, (_, k) => `<i style="--a:${k * (360 / 14) + 8}deg;--d:${110 + (k % 3) * 45}px"></i>`).join('');
  el.innerHTML = `
    <div class="di-shake">
      <div class="di-bg"></div>
      <div class="di-rays"></div>
      <div class="di-panel left" style="--c:${charDef(a.char).ui}"></div>
      <div class="di-panel right" style="--c:${charDef(b.char).ui}"></div>
      <div class="di-slash"></div>
      <div class="di-vignette"></div>
      ${side(a, 'left')}${side(b, 'right')}
      <div class="di-vs">VS</div>
      <div class="di-sparks">${sparks}</div>
      <div class="di-flash"></div>
      <div class="di-title">決闘!!</div>
      <div class="di-sub">${sub}</div>
    </div>`;
  el.className = 'show';
  void el.offsetWidth;
  el.classList.add('go');
  sfx('duel');
  await wait(REDUCED ? 1400 : 2900);
  el.classList.add('out');
  await wait(320);
  el.className = '';
  el.innerHTML = '';
}

// 部首しんけいすいじゃく
async function duelMemory(a, b) {
  const id = gameId;
  const pairs = pickPairs(S.settings.grade);
  const cards = makeBoard(pairs);
  const taken = Array(cards.length).fill(-1);   // とった人の 番号
  const seen = new Set();                        // いちど めくられた カード（CPU が 覚える）
  const got = { [a.i]: 0, [b.i]: 0 };
  let up = [];                                   // いま 表の カード
  let tapResolve = null;
  const face = (c, i) => {
    const x = pairs[c.pair];
    const inner = c.side === 'bushu'
      ? `<b>${x.bushu}</b><small>${x.name}</small><em>部首</em>`
      : `<b>${x.rest}</b>`;
    const who = taken[i] >= 0 ? S.players[taken[i]] : null;
    return `<button type="button" class="mc ${up.includes(i) || who ? 'up' : ''} ${who ? 'got' : ''} ${c.side}" data-i="${i}" ${who ? `style="--c:${charDef(who.char).ui}"` : ''}>
      <span class="mc-in"><span class="mc-back">？</span><span class="mc-face">${inner}</span></span></button>`;
  };
  const head = (turn, text) => `
    <div class="dl-head">
      <span class="dl-p ${turn === a ? 'now' : ''}">${ava(a)}<b>${esc(a.name)}</b><i>${got[a.i]}</i></span>
      <span class="dl-vs">VS</span>
      <span class="dl-p ${turn === b ? 'now' : ''}">${ava(b)}<b>${esc(b.name)}</b><i>${got[b.i]}</i></span>
    </div>
    <p class="dl-msg">${text}</p>`;
  let ctrl = null;
  const done = dlg({
    tone: 'card', cls: 'wide duel-sheet', title: '決闘！ 部首しんけいすいじゃく',
    body: `<div class="dl-top"></div><div class="dl-board">${cards.map(face).join('')}</div><p class="dl-rule">「部首」と もう1まいで 1つの 漢字が できたら ゲット！ ゲットしたら もう1回</p>`,
    buttons: [],
    mount: (el, finish) => {
      ctrl = { el, finish };
      el.addEventListener('click', e => {
        const c = e.target.closest('.mc');
        if (!c || !tapResolve) return;
        const i = Number(c.dataset.i);
        if (taken[i] >= 0 || up.includes(i)) return;
        const r = tapResolve;
        tapResolve = null;
        r(i);
      });
    },
  });
  done.catch(() => {});
  const guard = pr => Promise.race([pr, done.then(() => { throw new Abort(); })]);
  const draw = (turn, text) => {
    ctrl.el.querySelector('.dl-top').innerHTML = head(turn, text);
    const bd = ctrl.el.querySelector('.dl-board');
    bd.innerHTML = cards.map(face).join('');
    bd.classList.toggle('can', !!tapResolve);
  };
  const local = p => !p.cpu && (!NET || NET.isMe(p));
  // 1まい えらぶ（CPU・この iPad の人・ほかの iPad の人）
  async function pick(p) {
    for (;;) {
      if (p.cpu) {
        await wait(750);
        return cpuFlip(p.cpu, cards, taken.map(t => t >= 0), seen, up.length ? up[0] : null);
      }
      if (local(p)) {
        const pr = new Promise(r => { tapResolve = r; });
        draw(p, `${NET ? 'あなた' : esc(p.name) + ' さん'}の 番：カードを ${up.length ? 'もう1まい' : '2まい'} めくろう`);
        const i = await guard(pr);
        tapResolve = null;
        chk(id);
        if (!NET) return i;
        const e = await NET.commit('flip', i);
        chk(id);
        if (e.k === 'leave') { leaveTo(e); continue; }
        return e.v;
      }
      const e = await guard(NET.next(p));
      chk(id);
      if (e.k === 'leave') { leaveTo(e); continue; }
      return e.v;
    }
  }
  let turn = a;
  while (got[a.i] + got[b.i] < pairs.length) {
    draw(turn, local(turn) ? '' : `${esc(turn.name)}${turn.cpu ? '（CPU）' : ' さん'}が めくっています…`);
    up = [];
    const i1 = await pick(turn);
    up = [i1]; seen.add(i1); sfx('card');
    draw(turn, '');
    const i2 = await pick(turn);
    up = [i1, i2]; seen.add(i2); sfx('card');
    draw(turn, '');
    await wait(700);
    const c1 = cards[i1], c2 = cards[i2];
    if (c1.pair === c2.pair) {
      const x = pairs[c1.pair];
      taken[i1] = taken[i2] = turn.i;
      got[turn.i]++;
      up = [];
      sfx('good');
      draw(turn, `<span class="dl-hit"><b>${x.bushu}</b>（${x.name}）＋ <b>${x.rest}</b> ＝ <em>${x.kanji}</em></span><br>${esc(turn.name)} が ゲット！`);
      await wait(1600);
    } else {
      sfx('bad');
      draw(turn, 'ざんねん… 漢字に ならない');
      await wait(1100);
      up = [];
      turn = turn === a ? b : a;
    }
  }
  const winner = got[a.i] > got[b.i] ? a : b;
  ctrl.finish(true);
  await done;
  const recap = pairs.map(x => `<span class="dl-made"><b>${x.bushu}</b><small>${x.name}</small>＋<b>${x.rest}</b>＝<em>${x.kanji}</em></span>`).join('');
  return { winner, got, recap };
}

/* ---------- 決闘のミニゲーム：読み早押し対決／熟語つなぎ（どちらも 早押し） ---------- */
// 同じ 問題を 2人で 見て、4つから 先に 正しい ものを おした人が 1点。3点 先取（さいだい 9問）
// kind='yomi'：ことばの 読みを えらぶ／kind='juku'：読みを ヒントに ？に 入る 漢字を えらぶ
const SPEED_WIN = 3, SPEED_MAX = 9, SPEED_LIMIT = 10000;
function readingChoices(q) {
  const ok = normalize(q.yomi), len = Array.from(q.yomi).length;
  const pool = Object.values(QUESTIONS).flat().map(x => x.yomi)
    .filter(y => Math.abs(Array.from(y).length - len) <= 1 && normalize(y) !== ok);
  const out = [];
  for (let t = 0; out.length < 3 && t < 200; t++) {
    const y = pool[Math.floor(rand() * pool.length)];
    if (!out.some(z => normalize(z) === normalize(y))) out.push(y);
  }
  const all = [q.yomi, ...out];
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return { list: all, ans: all.indexOf(q.yomi) };
}
async function duelSpeed(a, b, kind = 'yomi') {
  const id = gameId;
  const J = kind === 'juku';
  let jq = null;
  const pool = QUESTIONS[S.settings.grade];
  const used = new Set();
  const got = { [a.i]: 0, [b.i]: 0 };
  const recap = [];
  let ctrl = null, tap = null, q = null, ch = null, locked = new Set(), mark = {}, reveal = false, msg = '';
  let ready = false, popNow = false;   // よーい の あいだは 問題も 選択肢も かくす（出たら すぐ おせる）
  const local = p => !p.cpu && (!NET || NET.isMe(p));
  const sideHTML = (p, cls) => `
    <div class="sp-side ${cls} ${locked.has(p.i) ? 'locked' : ''} ${local(p) ? 'mine' : ''}" style="--c:${charDef(p.char).ui}">
      <div class="sp-who">${ava(p)}<b>${esc(p.name)}</b><i>${got[p.i]}</i></div>
      <div class="sp-btns">${ch ? ch.list.map((y, k) => `<button type="button" class="sp-btn ${J ? 'kj' : ''} ${!ready ? 'wait' : popNow ? 'pop' : ''} ${reveal && k === ch.ans ? 'ans' : ''} ${mark[p.i] === k ? (k === ch.ans ? 'hit' : 'miss') : ''}" data-p="${p.i}" data-k="${k}">${ready ? esc(y) : '？'}</button>`).join('') : ''}</div>
      <div class="sp-note">${locked.has(p.i) ? 'おてつき！ この問題は おしまい' : p.cpu ? 'CPU' : local(p) ? (NET ? 'あなた' : '') : ''}</div>
    </div>`;
  const jukuMid = () => {
    if (!jq) return '';
    if (!ready) return `<div class="jk-word"><span class="jk-blank">？</span><span class="jk-blank">？</span></div><p class="jk-yomi">読み：<b>……</b></p>`;
    const blank = `<span class="jk-blank ${reveal ? 'open' : ''}">${reveal ? esc(jq.list[jq.ans]) : '？'}</span>`;
    const baseC = `<span class="jk-base">${esc(jq.base)}</span>`;
    return `<div class="jk-word ${popNow ? 'pop' : ''}">${jq.hide ? baseC + blank : blank + baseC}</div><p class="jk-yomi">読み：<b>${esc(jq.q.yomi)}</b></p>`;
  };
  const draw = () => {
    ctrl.el.querySelector('.sp-body').innerHTML = `
      ${sideHTML(a, 'left')}
      <div class="sp-mid">${J ? jukuMid() : `<div class="sp-word ${popNow ? 'pop' : ''}">${q && ready ? esc(q.kanji) : '？'}</div>`}<p class="sp-msg">${msg}</p></div>
      ${sideHTML(b, 'right')}`;
    popNow = false;   // 飛び出す 動きは 出た ときの 1回だけ
  };
  const done = dlg({
    tone: 'card', cls: 'wide duel-sheet speed-sheet', title: J ? '決闘！ 熟語つなぎ' : '決闘！ 読み早押し対決',
    body: `<div class="sp-body"></div><p class="dl-rule">${J ? '読みを ヒントに、？に 入る 漢字を 先に おした人が 1点！' : '正しい 読みを 先に おした人が 1点！'} まちがえると その問題は おしまい。${SPEED_WIN}点 とったら かち</p>`,
    buttons: [],
    mount: (el, finish) => {
      ctrl = { el, finish };
      // pointerdown で 受ける（click は、2人が 同時に さわると iPad で 出ない ことが ある。2026-12-25）
      const onDown = e => {
        const btn = e.target.closest('.sp-btn');
        if (!btn || !tap) return;
        const pi = Number(btn.dataset.p);
        const pl = S.players[pi];
        if (!pl || !local(pl) || locked.has(pi)) return;
        tap(pi, Number(btn.dataset.k));
      };
      el.addEventListener('pointerdown', onDown);
      return () => el.removeEventListener('pointerdown', onDown);
    },
  });
  done.catch(() => {});
  const guard = pr => Promise.race([pr, done.then(() => { throw new Abort(); })]);
  for (let round = 0; round < SPEED_MAX && Math.max(got[a.i], got[b.i]) < SPEED_WIN; round++) {
    if (J) {
      jq = jukugoQuestion(used);
      if (!jq) break;
      q = jq.q;
      ch = { list: jq.list, ans: jq.ans };
    } else {
      do { q = pool[Math.floor(rand() * pool.length)]; } while (used.has(q.kanji) && used.size < pool.length);
      ch = readingChoices(q);
    }
    used.add(q.kanji);
    locked = new Set(); mark = {}; reveal = false; ready = false; msg = 'よーい…';
    // CPU が おす 時間と おす 読み（運のたね から 決めるので オンラインでも 同じ）
    const plan = {};
    for (const p of [a, b]) if (p.cpu) {
      const t = [0, 3800 + rand() * 2500, 2600 + rand() * 2000, 1500 + rand() * 1400][p.cpu];
      const right = rand() < [0, 0.6, 0.8, 0.93][p.cpu];
      const wrong = [0, 1, 2, 3].filter(k => k !== ch.ans);
      plan[p.i] = { t, k: right ? ch.ans : wrong[Math.floor(rand() * wrong.length)] };
    }
    draw();
    sfx('turn');
    await wait(1000);
    ready = true; popNow = true;
    msg = 'どっちが はやい？';
    sfx('turn');
    const t0 = performance.now();
    let result = null;
    while (result === null) {
      const timers = [];
      const mine = new Promise(res => {
        tap = (pi, k) => res({ k: 'buzz', v: { who: pi, c: k } });
        for (const p of [a, b]) if (p.cpu && !locked.has(p.i)) {
          timers.push(setTimeout(() => res({ k: 'buzz', v: { who: p.i, c: plan[p.i].k } }), Math.max(0, plan[p.i].t - (performance.now() - t0))));
        }
        timers.push(setTimeout(() => res({ k: 'buzz', v: { who: -1 } }), Math.max(0, SPEED_LIMIT - (performance.now() - t0))));
      });
      draw();
      const e = NET ? await guard(NET.race(mine)) : await guard(mine);
      tap = null;
      timers.forEach(clearTimeout);
      chk(id);
      if (!e) throw new Abort();
      const { who, c } = e.v;
      if (who < 0) { result = 'timeout'; break; }
      if (locked.has(who) || got[who] === undefined) continue;
      mark[who] = c;
      if (c === ch.ans) {
        got[who]++;
        result = who;
        sfx('good');
        msg = `${esc(S.players[who].name)} が 1点！`;
      } else {
        locked.add(who);
        sfx('bad');
        msg = `${esc(S.players[who].name)} は おてつき…`;
        if (locked.size === 2) result = 'none';
      }
      draw();
    }
    reveal = true;
    if (result === 'timeout' || result === 'none') msg = `${result === 'timeout' ? '時間ぎれ！' : 'ふたりとも おてつき…'}`;
    msg += `<br><span class="sp-ans"><ruby>${esc(q.kanji)}<rt>${esc(q.yomi)}</rt></ruby></span>`;
    draw();
    recap.push(`<span class="dl-made"><em>${esc(q.kanji)}</em>（${esc(q.yomi)}）</span>`);
    await wait(1900);
  }
  const winner = got[a.i] > got[b.i] ? a : got[b.i] > got[a.i] ? b : (rand() < 0.5 ? a : b);
  ctrl.finish(true);
  await done;
  return { winner, got, recap: recap.join('') };
}

/* ---------- 決闘のミニゲーム：熟語つなぎ ---------- */
// 2字の ことばの 1字を かくして、4つの 漢字から えらばせる 問題を 作る（あそびかたは 早押し＝duelSpeed）
// 読みを ヒントに 出す（まちがいの 漢字が たまたま べつの ことばに なっても、読みで 答えは 1つに きまる）
function jukugoQuestion(used) {
  const isK = c => c >= '一' && c <= '鿿';
  const pool = QUESTIONS[S.settings.grade].filter(x => Array.from(x.kanji).length === 2 && Array.from(x.kanji).every(isK) && !used.has(x.kanji));
  const allWords = new Set(Object.values(QUESTIONS).flat().map(x => x.kanji));
  const chars = [...new Set(QUESTIONS[S.settings.grade].flatMap(x => Array.from(x.kanji).filter(isK)))];
  for (let t = 0; t < 100; t++) {
    const q = pool[Math.floor(rand() * pool.length)];
    const [k0, k1] = Array.from(q.kanji);
    const hide = rand() < 0.5 ? 0 : 1;
    const base = hide ? k0 : k1, ans = hide ? k1 : k0;
    const make = c => (hide ? base + c : c + base);
    const wrong = [];
    for (let u = 0; wrong.length < 3 && u < 300; u++) {
      const c = chars[Math.floor(rand() * chars.length)];
      if (c === ans || c === base || wrong.includes(c) || allWords.has(make(c))) continue;
      wrong.push(c);
    }
    if (wrong.length < 3) continue;
    const list = [ans, ...wrong];
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return { q, base, hide, list, ans: list.indexOf(ans) };
  }
  return null;
}

/* ---------- 決闘のミニゲーム：漢字つなひき／画数じゅんばんタッチ／部首なかまさがし（2026-12-25） ---------- */
// 3つとも、自分の がわの ボタンを おす あそび。おした こと・CPU の うごき・時間ぎれを「できごと」に して、
// 1つずつ 早い者勝ちで ならべる（1台なら そのまま。オンラインは log に 書いて、みんな 同じ じゅんに 受けとる）。
// ほかの iPad に 先を こされて log に 入らなかった できごとは、つぎの 番号に もう一度 出す。
// ボタンは pointerdown で 受ける（click は、2人が 同時に さわると iPad で 出ない ことが ある）
function duelPump(guard) {
  const queue = [];   // この iPad で 起きた できごと（まだ ならんで いない もの）
  let wake = null, closed = false;
  const same = (x, y) => x.who === y.who && x.r === y.r && x.s === y.s && x.c === y.c;
  return {
    push(v) { if (closed) return; queue.push(v); if (wake) { const w = wake; wake = null; w(); } },
    // つぎの できごとを 1つ 受けとる
    async next() {
      const mine = new Promise(res => {
        const go = () => res({ k: 'buzz', v: queue[0] });
        if (queue.length) go(); else wake = go;
      });
      const e = NET ? await guard(NET.race(mine)) : await guard(mine);
      wake = null;
      if (!e) throw new Abort();
      const i = queue.findIndex(x => same(x, e.v));
      if (i >= 0) queue.splice(i, 1);
      return e.v;
    },
    clear() { queue.length = 0; },
    close() { closed = true; queue.length = 0; wake = null; },
  };
}
function duelTimers() {
  const set = new Set();
  return {
    later(fn, ms) { const t = setTimeout(() => { set.delete(t); fn(); }, Math.max(0, ms)); set.add(t); },
    stop() { set.forEach(clearTimeout); set.clear(); },
  };
}

// 漢字つなひき：ことばと 読みを 見て「あってる／ちがう」。正解で つなを 1回 引く。まちがえると しりもちで 少し うごけない。
// はたが 自分の がわの 線を こえたら かち（TUG.win 回ぶん）。時間ぎれなら 多く 引いていた人。同点なら つぎに 引いた人
const TUG = { win: 4, limit: 30000, extra: 15000, freeze: 1500, gap: 400, n: 24 };
async function duelTug(a, b) {
  const id = gameId;
  const [qa, qb] = tugQuestions(S.settings.grade, TUG.n);
  const Q = { [a.i]: qa, [b.i]: qb };
  // CPU の 1問ごとの 考える 時間と、合っているか（運のたね から 決めるので オンラインでも 同じ）
  const plan = {};
  for (const p of [a, b]) {
    const L = p.cpu || 2;
    plan[p.i] = Q[p.i].map(() => ({ t: [0, 2900, 2100, 1500][L] + rand() * [0, 1300, 1000, 800][L], right: rand() < [0, 0.65, 0.82, 0.93][L] }));
  }
  const got = { [a.i]: 0, [b.i]: 0 };      // 引いた 回数
  const at = { [a.i]: 0, [b.i]: 0 };       // いま 何問め
  const until = { [a.i]: 0, [b.i]: 0 };    // この 時間までは おせない（つぎの 問題まち・しりもち）
  const last = {}, busy = {}, missed = [];
  let ctrl = null, phase = 'ready', msg = 'よーい…', tcount = 0, sudden = false;
  const local = p => !p.cpu && (!NET || NET.isMe(p));
  const pos = () => got[a.i] - got[b.i];   // ＋なら a（左）が 引いている
  const now = () => performance.now();
  const sideHTML = (p, cls) => {
    // さっきの 答えを 見せている あいだは、その 問題の まま
    const rest = phase !== 'ready' && last[p.i] && (phase === 'over' || now() < until[p.i]) ? last[p.i] : null;
    const q = Q[p.i][(rest ? rest.s : at[p.i]) % TUG.n];
    const btn = (c, cl, label) => `<button type="button" class="tg-btn ${cl} ${rest && rest.c === c ? (rest.ok ? 'hit' : 'miss') : ''}" data-p="${p.i}" data-c="${c}"><i></i><small>${label}</small></button>`;
    const note = rest ? (rest.ok ? 'せいかい！ ぐいっ' : `しりもち…「${esc(q.kanji)}」は「${esc(q.yomi)}」`) : p.cpu ? 'CPU' : local(p) ? (NET ? 'あなた' : '') : '';
    return `
    <div class="sp-side tg-side ${cls} ${local(p) ? 'mine' : ''} ${rest ? (rest.ok ? 'pulled' : 'fell') : ''}" style="--c:${charDef(p.char).ui}">
      <div class="sp-who">${ava(p)}<b>${esc(p.name)}</b><i>${got[p.i]}</i></div>
      <div class="tg-q"><b>${phase === 'ready' ? '？' : esc(q.kanji)}</b><span>${phase === 'ready' ? '……' : esc(q.show)}</span></div>
      <div class="tg-btns">${btn(1, 'maru', 'あってる')}${btn(0, 'batsu', 'ちがう')}</div>
      <div class="sp-note">${note}</div>
    </div>`;
  };
  const onDown = e => {
    const btn = e.target.closest('.tg-btn');
    if (!btn || phase !== 'go') return;
    const pi = Number(btn.dataset.p), pl = S.players[pi];
    if (!pl || !local(pl) || busy[pi] || now() < until[pi]) return;
    busy[pi] = true;
    btn.classList.add('press');
    pump.push({ who: pi, s: at[pi], c: Number(btn.dataset.c) });
  };
  const done = dlg({
    tone: 'card', cls: 'wide duel-sheet speed-sheet tug-sheet', title: '決闘！ 漢字つなひき',
    body: `
      <div class="tg-field">
        <i class="tg-line goal left"></i><i class="tg-line mid"></i><i class="tg-line goal right"></i>
        <div class="tg-rope"><span class="tg-pl left">${ava(a)}</span><i class="tg-cord"></i><i class="tg-flag"></i><span class="tg-pl right">${ava(b)}</span></div>
      </div>
      <div class="tg-time" style="--t:${TUG.limit}ms"><i></i></div>
      <p class="sp-msg tg-msg"></p>
      <div class="tg-sides"></div>
      <p class="dl-rule">読みが 合っていたら「あってる」、ちがっていたら「ちがう」。正解で つなを 引く！ まちがえると しりもち。<br>はたが 自分の がわの 赤い 線を こえたら かち（時間ぎれなら 多く 引いた人）</p>`,
    buttons: [],
    mount: (el, finish) => {
      ctrl = { el, finish };
      el.addEventListener('pointerdown', onDown);
      return () => el.removeEventListener('pointerdown', onDown);
    },
  });
  done.catch(() => {});
  const guard = pr => Promise.race([pr, done.then(() => { throw new Abort(); })]);
  const pump = duelPump(guard);
  const T = duelTimers();
  const drawSides = () => {
    ctrl.el.querySelector('.tg-sides').innerHTML = sideHTML(a, 'left') + sideHTML(b, 'right');
    ctrl.el.querySelector('.tg-msg').innerHTML = msg;
  };
  // つなを 動かす（who＝いま 引いた人。引く しぐさを 1回）
  const drawRope = who => {
    const rope = ctrl.el.querySelector('.tg-rope');
    rope.style.setProperty('--x', pos());
    if (who == null) return;
    rope.classList.remove('tug-l', 'tug-r');
    void rope.offsetWidth;
    rope.classList.add(who === a.i ? 'tug-l' : 'tug-r');
  };
  // CPU の つぎの 答えを 予約する
  const cpuNext = p => {
    if (!p.cpu) return;
    const s = at[p.i], pl = plan[p.i][s % TUG.n], q = Q[p.i][s % TUG.n];
    T.later(() => { if (at[p.i] === s) pump.push({ who: p.i, s, c: (pl.right ? q.ok : !q.ok) ? 1 : 0 }); }, Math.max(0, until[p.i] - now()) + pl.t);
  };
  try {
    drawSides(); drawRope();
    sfx('turn');
    await wait(1200);
    phase = 'go'; msg = 'この 読み、あってる？';
    sfx('turn');
    ctrl.el.querySelector('.tg-time').classList.add('run');
    drawSides();
    T.later(() => { if (!tcount) pump.push({ who: -1, s: 0 }); }, TUG.limit);
    for (const p of [a, b]) cpuNext(p);
    for (;;) {
      const v = await pump.next();
      chk(id);
      if (v.who < 0) {   // 時間ぎれ（1回め＝同点なら えんちょう・2回め＝おしまい）
        if (v.s !== tcount) continue;
        tcount++;
        if (tcount >= 2 || pos() !== 0) break;
        sudden = true;
        msg = '時間ぎれ！ 同点なので、つぎに 引いた人の かち！';
        sfx('turn');
        ctrl.el.querySelector('.tg-time').classList.add('end');
        T.later(() => { if (tcount < 2) pump.push({ who: -1, s: 1 }); }, TUG.extra);
        drawSides();
        continue;
      }
      if (got[v.who] === undefined || v.s !== at[v.who]) continue;   // 二重に とどいた ものは すてる
      const q = Q[v.who][v.s % TUG.n];
      const ok = (v.c === 1) === q.ok;
      busy[v.who] = false;
      at[v.who]++;
      last[v.who] = { s: v.s, ok, c: v.c };
      until[v.who] = now() + (ok ? TUG.gap : TUG.freeze);
      if (ok) { got[v.who]++; sfx('hop', got[v.who]); }
      else { sfx('minus'); if (!missed.includes(q)) missed.push(q); }
      drawRope(ok ? v.who : null);
      drawSides();
      if (Math.abs(pos()) >= TUG.win || (sudden && pos() !== 0)) break;
      T.later(drawSides, until[v.who] - now() + 30);
      cpuNext(S.players[v.who]);
    }
  } finally {
    T.stop();
    pump.close();
  }
  const p0 = pos();
  const winner = p0 > 0 ? a : p0 < 0 ? b : (rand() < 0.5 ? a : b);
  phase = 'over';
  msg = Math.abs(p0) >= TUG.win ? `${esc(winner.name)} が 引ききった！`
    : sudden && p0 ? `${esc(winner.name)} が 引いた！`
      : p0 ? `時間ぎれ！ 多く 引いた ${esc(winner.name)} の かち`
        : '引き分け… さいごは 運で きめる';
  sfx('good');
  ctrl.el.querySelector('.tg-time').classList.add('end');
  drawRope(); drawSides();
  await wait(1700);
  ctrl.finish(true);
  await done;
  const recap = missed.length
    ? `<span class="dl-made"><small>まちがえた ことば</small></span>` + missed.slice(0, 4).map(q => `<span class="dl-made"><em>${esc(q.kanji)}</em>（${esc(q.yomi)}）</span>`).join('')
    : '<span class="dl-made"><small>ふたりとも まちがい なし！</small></span>';
  return { winner, got, recap };
}

// 画数じゅんばんタッチ（kind='kaku'）：4つの 漢字を 画数の 少ない じゅんに タッチ
// 部首なかまさがし（kind='nakama'）：8まいから その 部首の 漢字を 3つ タッチ（部首の 字は 少し たつと ヒントで 出る）
// どちらも 先に できた人が 1点・まちがえたら その回は おしまい・TILE.win 点 先取（さいだい TILE.max 回）
const TILE = { win: 2, max: 5, limit: { kaku: 25000, nakama: 20000 }, hint: 8000 };
async function duelTiles(a, b, kind) {
  const id = gameId;
  const K = kind === 'kaku';
  const got = { [a.i]: 0, [b.i]: 0 };
  const recap = [];
  const used = new Set();   // もう 出た 漢字（画数）／部首（なかま）
  let ctrl = null, R = null, round = -1, live = false, ready = false, popNow = false, reveal = false, hint = false, msg = '';
  let prog = {}, taps = {}, miss = {}, busy = {}, locked = new Set();
  const local = p => !p.cpu && (!NET || NET.isMe(p));
  const sideHTML = (p, cls) => {
    const mine = prog[p.i] || [];
    const tiles = R ? R.tiles.map((t, k) => {
      const n = K && reveal ? R.need.indexOf(k) : mine.indexOf(k);   // 答えあわせでは 正しい じゅんばんを 見せる
      const cl = [!ready ? 'wait' : popNow ? 'pop' : '', mine.includes(k) ? 'on' : '', miss[p.i] === k ? 'miss' : '', reveal && !K && t.hit ? 'ans' : ''].join(' ');
      return `<button type="button" class="tl-btn ${cl}" data-p="${p.i}" data-c="${k}"><b>${ready ? esc(t.k) : '？'}</b>${K && n >= 0 ? `<em>${n + 1}</em>` : ''}${K && reveal ? `<small>${t.n}画</small>` : ''}</button>`;
    }).join('') : '';
    return `
    <div class="sp-side tl-side ${cls} ${locked.has(p.i) ? 'locked' : ''} ${local(p) ? 'mine' : ''}" style="--c:${charDef(p.char).ui}">
      <div class="sp-who">${ava(p)}<b>${esc(p.name)}</b><i>${got[p.i]}</i></div>
      <div class="tl-grid ${K ? 'kaku' : 'nakama'}">${tiles}</div>
      <div class="sp-note">${locked.has(p.i) ? 'おてつき！ この回は おしまい' : p.cpu ? 'CPU' : local(p) ? (NET ? 'あなた' : '') : ''}</div>
    </div>`;
  };
  const midHTML = () => (K
    ? `<div class="tl-card"><span>画数が</span><b>少ない じゅん</b><span>に タッチ！</span><div class="tl-steps"><i></i><i></i><i></i><i></i></div></div>`
    : `<div class="tl-card"><span>部首</span><b class="${popNow ? 'pop' : ''}">${R && ready ? esc(R.name) : '？'}</b><span>の 漢字を ${NAKAMA_NEED}つ！</span><div class="tl-hint ${hint || reveal ? 'open' : ''}">${R && (hint || reveal) ? `<b>${esc(R.glyph)}</b>` : 'ヒントは<br>あとで'}</div></div>`);
  const draw = () => {
    ctrl.el.querySelector('.sp-body').innerHTML = `${sideHTML(a, 'left')}<div class="sp-mid">${midHTML()}<p class="sp-msg">${msg}</p></div>${sideHTML(b, 'right')}`;
    popNow = false;   // 飛び出す 動きは 出た ときの 1回だけ
  };
  const onDown = e => {
    const btn = e.target.closest('.tl-btn');
    if (!btn || !live) return;
    const pi = Number(btn.dataset.p), c = Number(btn.dataset.c), pl = S.players[pi];
    if (!pl || !local(pl) || locked.has(pi) || busy[pi] || prog[pi].includes(c)) return;
    busy[pi] = true;
    btn.classList.add('press');
    pump.push({ who: pi, r: round, s: taps[pi], c });
  };
  const done = dlg({
    tone: 'card', cls: 'wide duel-sheet speed-sheet tile-sheet', title: K ? '決闘！ 画数じゅんばんタッチ' : '決闘！ 部首なかまさがし',
    body: `<div class="sp-body"></div><p class="dl-rule">${K ? '4つの 漢字を、画数の 少ない じゅんに タッチ！ 先に ならべた人が 1点。' : `その 部首の 漢字を ${NAKAMA_NEED}つ 見つけて タッチ！ 先に 見つけた人が 1点。`}<br>まちがえると その回は おしまい。${TILE.win}点 とったら かち</p>`,
    buttons: [],
    mount: (el, finish) => {
      ctrl = { el, finish };
      el.addEventListener('pointerdown', onDown);
      return () => el.removeEventListener('pointerdown', onDown);
    },
  });
  done.catch(() => {});
  const guard = pr => Promise.race([pr, done.then(() => { throw new Abort(); })]);
  const pump = duelPump(guard);
  const T = duelTimers();
  try {
    for (round = 0; round < TILE.max && Math.max(got[a.i], got[b.i]) < TILE.win; round++) {
      R = K ? strokeRound(S.settings.grade, used) : nakamaRound(S.settings.grade, used);
      if (K) R.tiles.forEach(t => used.add(t.k)); else used.add(R.key);
      prog = { [a.i]: [], [b.i]: [] }; taps = { [a.i]: 0, [b.i]: 0 }; miss = {}; busy = {}; locked = new Set();
      ready = false; reveal = false; hint = false; msg = 'よーい…';
      // CPU が おす じゅんと 時間（運のたね から 決めるので オンラインでも 同じ）。まちがえる 回は とちゅうで ちがう 1まいを おす
      const cpuPlan = {};
      for (const p of [a, b]) {
        const L = p.cpu || 2;
        const right = rand() < (K ? [0, 0.55, 0.78, 0.93] : [0, 0.6, 0.8, 0.93])[L];
        const seq = R.need.slice();
        if (!K) for (let i = seq.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [seq[i], seq[j]] = [seq[j], seq[i]]; }
        const missAt = right ? -1 : Math.floor(rand() * (K ? seq.length - 1 : seq.length));
        let t = (K ? [0, 4400, 3200, 2200] : [0, 4500, 3200, 2200])[L] + rand() * (K ? [0, 2200, 1700, 1200] : [0, 2500, 1800, 1200])[L];
        const steps = [];
        for (let k = 0; k < seq.length; k++) {
          if (k) t += (K ? [0, 1600, 1150, 800] : [0, 1500, 1100, 700])[L] + rand() * (K ? [0, 1000, 800, 500] : [0, 1000, 700, 500])[L];
          if (k === missAt) {
            const wrong = R.tiles.map((_, i) => i).filter(i => (K ? !seq.slice(0, k + 1).includes(i) : !R.need.includes(i)));
            steps.push({ t, c: wrong[Math.floor(rand() * wrong.length)] });
            break;
          }
          steps.push({ t, c: seq[k] });
        }
        cpuPlan[p.i] = steps;
      }
      pump.clear();
      draw();
      sfx('turn');
      await wait(1000);
      ready = true; popNow = true; live = true;
      msg = K ? 'どっちが はやい？' : 'さがせ！';
      sfx('turn');
      const r0 = round;
      for (const p of [a, b]) if (p.cpu) cpuPlan[p.i].forEach((st, s) => T.later(() => { if (live && round === r0 && !locked.has(p.i) && taps[p.i] <= s) pump.push({ who: p.i, r: r0, s, c: st.c }); }, st.t));
      T.later(() => { if (live && round === r0) pump.push({ who: -1, r: r0 }); }, TILE.limit[kind]);
      if (!K) T.later(() => { hint = true; if (live) draw(); }, TILE.hint);
      let result = null;
      while (result === null) {
        draw();
        const v = await pump.next();
        chk(id);
        if (v.r !== round) continue;                 // 前の 回の のこり
        if (v.who < 0) { result = 'timeout'; break; }
        if (got[v.who] === undefined || locked.has(v.who) || v.s !== taps[v.who]) continue;   // 二重に とどいた ものは すてる
        taps[v.who]++;
        busy[v.who] = false;
        const mine = prog[v.who];
        const hit = K ? R.need[mine.length] === v.c : R.need.includes(v.c) && !mine.includes(v.c);
        if (hit) {
          mine.push(v.c);
          if (mine.length === R.need.length) {
            got[v.who]++;
            result = v.who;
            sfx('good');
            msg = `${esc(S.players[v.who].name)} が 1点！`;
          } else sfx('hop', mine.length);
        } else {
          locked.add(v.who);
          miss[v.who] = v.c;
          sfx('bad');
          msg = `${esc(S.players[v.who].name)} は おてつき…`;
          if (locked.size === 2) result = 'none';
        }
      }
      live = false;
      T.stop();
      pump.clear();
      reveal = true;
      if (result === 'timeout') msg = '時間ぎれ！';
      else if (result === 'none') msg = 'ふたりとも おてつき…';
      draw();
      recap.push(K
        ? `<span class="dl-made">${R.need.map(i => `<em>${esc(R.tiles[i].k)}</em><small>${R.tiles[i].n}画</small>`).join('→')}</span>`
        : `<span class="dl-made"><small>${esc(R.name)}</small><b>${esc(R.glyph)}</b>：${R.need.map(i => `<em>${esc(R.tiles[i].k)}</em>`).join('')}</span>`);
      await wait(2600);
    }
  } finally {
    live = false;
    T.stop();
    pump.close();
  }
  const winner = got[a.i] > got[b.i] ? a : got[b.i] > got[a.i] ? b : (rand() < 0.5 ? a : b);
  ctrl.finish(true);
  await done;
  return { winner, got, recap: recap.join('') };
}
/* ---------- マスのできごと ---------- */
async function tileEvent(p) {
  const type = Stage.tileType(p.pos, laneAt(p));
  switch (type) {
    case 'point':
      p.points += 10;
      sfx('point');
      Stage.fx('coins', p.i, 6);
      floater(p.i, '＋10');
      toast('ポイントマス！ ＋10ポイント', 'good');
      paintPlayers(); bump(p.i);
      await wait(1200);
      break;
    case 'minus': {
      const lost = Math.min(10, p.points);
      p.points -= lost;
      sfx('minus');
      Stage.fx('gloom', p.i);
      floater(p.i, `−${lost}`, true);
      toast(lost ? 'ざんねんマス… −10ポイント' : 'ざんねんマス…（ポイントは 0 のまま）', 'bad');
      paintPlayers(); bump(p.i);
      await wait(1200);
      break;
    }
    case 'fwd':
      toast('すすむマス！ さらに 2マス 進む', 'good');
      await wait(800);
      if (await move(p, 2, { shops: true })) break;
      if (p.pos >= GOAL) return reachGoal(p);
      await maybeDuel(p);
      break;
    case 'back':
      toast('もどるマス… 2マス もどる', 'bad');
      await wait(800);
      await move(p, -2);
      break;
    case 'card':
      await cardTile(p);
      break;
    case 'shop':
      await shop(p);
      break;
    case 'chance':
      return chance(p);
    case 'again':
      Stage.fx('charge', p.i, 0xFFC83D);
      floater(p.i, 'もう1回！');
      toast('もう1回マス！ もう1回 サイコロを ふれる', 'good');
      await wait(1100);
      return 'again';
  }
}

// チャンスマス：なにが おきるかは 運しだい（運のたね から えらぶので オンラインでも 同じ）
const CHANCES = [
  { id: 'pts20', w: 3, icon: '💰', text: '＋20ポイント！' },
  { id: 'card', w: 3, icon: '🃏', text: 'カードを 1まい もらえる！' },
  { id: 'go3', w: 2, icon: '👟', text: '3マス 進む！' },
  { id: 'gift', w: 2, icon: '🎁', text: 'みんなから 5ポイントずつ もらえる！' },
  { id: 'back3', w: 1, icon: '🌀', text: '3マス もどる…' },
  { id: 'rest', w: 1, icon: '💤', text: 'つぎの番は 1回休み…' },
];
async function chance(p) {
  const total = CHANCES.reduce((a, c) => a + c.w, 0);
  let r = rand() * total, pick = CHANCES[0];
  for (const c of CHANCES) { r -= c.w; if (r <= 0) { pick = c; break; } }
  sfx('card');
  await dlg(au({
    tone: 'card', title: 'チャンス！',
    body: `<div class="chance-reel"><span class="chance-icon">❔</span></div><p class="chance-text">なにが おきるかな…？</p>`,
    buttons: [{ label: 'OK', value: true, kind: 'primary' }],
    mount: el => {
      // くるくる 回って 止まる
      const ic = el.querySelector('.chance-icon'), tx = el.querySelector('.chance-text');
      const btn = el.querySelector('.s-actions .btn');
      if (btn) btn.disabled = true;
      let k = 0;
      const iv = setInterval(() => { ic.textContent = CHANCES[k++ % CHANCES.length].icon; sfx('tick'); }, 90);
      const t = setTimeout(() => {
        clearInterval(iv);
        ic.textContent = pick.icon;
        ic.classList.add('hit');
        tx.textContent = pick.text;
        sfx(pick.id === 'back3' || pick.id === 'rest' ? 'bad' : 'good');
        if (btn) btn.disabled = false;
      }, 1300);
      return () => { clearInterval(iv); clearTimeout(t); };
    },
  }, 3000));
  switch (pick.id) {
    case 'pts20':
      p.points += 20;
      Stage.fx('coins', p.i, 10);
      floater(p.i, '＋20');
      sfx('point');
      paintPlayers(); bump(p.i);
      await wait(900);
      break;
    case 'card':
      await gainCard(p, drawCard());
      break;
    case 'go3':
      if (await move(p, 3, { shops: true })) break;
      if (p.pos >= GOAL) return reachGoal(p);
      await maybeDuel(p);
      break;
    case 'gift': {
      let got = 0;
      for (const q of S.players) if (q !== p) { const a = Math.min(5, q.points); q.points -= a; got += a; }
      p.points += got;
      for (const q of S.players) if (q !== p) Stage.fx('coinsTo', q.i, p.i, 4);
      floater(p.i, `＋${got}`);
      sfx('point');
      paintPlayers(); bump(p.i);
      await wait(900);
      break;
    }
    case 'back3':
      Stage.sad(p.i);
      await move(p, -3);
      break;
    case 'rest':
      p.skip = true;
      paintPlayers();
      Stage.fx('fence', p.i);
      floater(p.i, '1回休み', true);
      await wait(900);
      break;
  }
}

async function reachGoal(p) {
  S.ended = true;
  S.winner = p.i;
  setRollReady(false);
  paintPlayers();
  renderHand();
  sfx('win');
  confetti();
  toast(`${p.name} が ゴール！`, 'good');
  await Stage.happy(p.i, 3);
}

/* ---------- 問題 ---------- */
// CPU の 答え（考えた 時間から 決めるので、どの iPad でも 同じ）
const cpuAnswer = (plan, q) => (plan.pass ? { correct: false, pass: true }
  : { correct: isCorrect(plan.text, q), input: plan.text, timeLeft: S.settings.time ? Math.max(0, S.settings.time - plan.think) : 0 });

// もどり値：{ res＝番の人の 答え, side＝[{ w, ok }] 待っていた人の 答え（オンラインだけ） }
// オンラインでは、待っている人も 同じ 問題を 自分の iPad で 答える（opts.solo なら 見ているだけ）
async function askQuestion(p, q, opts) {
  const id = gameId;
  if (!NET) return { res: await questionDlg(p, q, opts), side: [] };
  // 書く 場所と CPU の 答えは、どの iPad でも 同じ 順番で 決める
  const aSlot = p.cpu ? null : NET.reserve();
  const slots = (opts.solo ? [] : S.players.filter(w => w !== p)).map(w => (w.cpu ? { w, plan: planAnswer(w, q, S.settings.time, false) } : { w, slot: NET.reserve() }));
  const mine = me();

  let aP;   // 番の人の 答え（{ k, v }）
  if (p.cpu) {
    aP = mine && !opts.solo ? sleep(opts.cpu.think * 1000).then(() => ({ k: 'ans', v: cpuAnswer(opts.cpu, q) }))
      : questionDlg(p, q, opts).then(v => ({ k: 'ans', v }));
  } else if (NET.isMe(p)) aP = questionDlg(p, q, opts).then(v => aSlot.write('ans', v));
  else if (mine && !opts.solo) aP = aSlot.wait(p);
  else aP = questionDlg(p, q, { ...opts, watch: aSlot.wait(p) });

  const sideP = slots.map(s => {
    if (s.plan) return { k: 'wans', v: cpuAnswer(s.plan, q).correct ? 1 : 0 };
    if (s.w === mine) return questionDlg(p, q, { side: aP, tags: opts.tags }).then(r => s.slot.write('wans', r.correct ? 1 : 0));
    return s.slot.wait(s.w);
  });
  const all = Promise.all([aP, ...sideP]);
  // 自分が 答えおわっても まだの人が いたら、ひとこと 出す
  let ready = false;
  all.then(() => { ready = true; }, () => {});
  const mineP = mine === p ? aP : sideP[slots.findIndex(s => s.w === mine)];
  if (mineP) Promise.resolve(mineP).then(() => setTimeout(() => { if (!ready && id === gameId) toast('みんなの こたえを まっているよ…'); }, 500), () => {});

  const [a, ...ws] = await all;
  chk(id);
  if (!a || ws.some(e => !e)) throw new Abort();
  let res = a.v;
  if (a.k === 'leave') { leaveTo(a); res = { correct: false, pass: true }; }
  const side = [];
  ws.forEach((e, k) => {
    if (e.k === 'leave') { leaveTo(e); return; }   // ぬけた人は もどらない
    side.push({ w: slots[k].w, ok: !!e.v });
  });
  return { res, side };
}

// 待っている あいだの 問題：まちがえたら 1マス、つづけて まちがえたら 2マス もどる
async function sidePenalty(side, q) {
  if (!side.length) return;
  const rows = side.map(s => {
    const w = s.w;
    w.sideMiss = s.ok ? 0 : (w.sideMiss || 0) + 1;
    const want = s.ok ? 0 : w.sideMiss >= 2 ? 2 : 1;
    s.back = Math.min(want, w.pos);
    if (!s.ok && !w.stats.missed.includes(q)) w.stats.missed.push(q);
    const text = s.ok ? 'せいかい！' : !s.back ? 'スタートなので そのまま' : `${want === 2 ? 'つづけて まちがい！ ' : ''}${s.back}マス もどる`;
    return `<div class="side-row ${s.ok ? 'ok' : 'ng'}">${ava(w)}<span class="nm">${esc(w.name)}</span><b class="mk">${s.ok ? '○' : '×'}</b><span class="tx">${text}</span></div>`;
  }).join('');
  const bad = side.some(s => !s.ok);
  await dlg({
    tone: bad ? 'bad' : 'good', title: 'まっていた人の こたえ',
    body: `<div class="side-list">${rows}</div>`,
    buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }], auto: bad ? 2800 : 1700,
  });
  for (const s of side) {
    if (!s.back) continue;
    await lookAt(s.w.i, 450);
    sfx('hit');
    Stage.sad(s.w.i);
    await wait(250);
    await move(s.w, -s.back);
    toast(`${s.w.name} は ${s.back}マス もどった`, 'bad');
    await wait(700);
  }
  lookBack();
}

// watch＝ほかの iPad の人の 答えを 待つ（届いたら その { k, v } で とじる）
// side＝待っている人が 自分も 答える（side は 番の人の 答えの Promise。番の人が 答えおわるまで とじない）
function questionDlg(p, q, { hint = false, cpu = null, watch = null, side = null, tags = [] } = {}) {
  const limit = S.settings.time;
  const owner = !cpu && !watch;   // この iPad で 答える
  const timer = limit ? `<div class="timer"><svg viewBox="0 0 60 60"><circle class="track" cx="30" cy="30" r="25"/><circle class="bar" cx="30" cy="30" r="25" pathLength="1"/></svg><b>${limit}</b></div>` : '';
  const body = `
    <div class="q-head">
      <div class="q-who">${ava(p)}<span><b>${esc(p.name)}</b> の 問題<br><span class="chip">${S.settings.grade}年の漢字</span>${tags.map(t => `<span class="chip tag">${t}</span>`).join('')}</span></div>
      ${timer}
    </div>
    <div class="q-card"><div class="q-kanji ${Array.from(q.kanji).length >= 3 ? 'len3' : ''}">${esc(q.kanji)}</div></div>
    <p class="q-lead">${side ? 'あなたも こたえよう！<small class="q-side">まちがえると 1マス もどるよ</small>' : 'この 漢字の 読みかたは？'}</p>
    ${hint ? `<p class="q-hint">ヒント：さいしょの 文字は「<b>${esc(Array.from(q.yomi)[0])}</b>」</p>` : ''}
    <form class="q-form" autocomplete="off">
      <input class="q-input" type="text" lang="ja" placeholder="ひらがなで こたえよう" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <button class="btn primary" type="submit">こたえる</button>
    </form>
    <div class="q-sub"><p class="q-warn"></p><button type="button" class="btn small q-pass">わからない</button></div>`;
  return dlg({
    tone: 'q', cls: `q-sheet ${cpu || watch ? 'cpu' : ''}`, top: true, buttons: [], body,
    mount: (el, finish) => {
      const input = $('.q-input', el), warn = $('.q-warn', el);
      const start = performance.now();
      let raf = 0, done = false, lastSec = -1;
      const left = () => limit ? Math.max(0, limit - (performance.now() - start) / 1000) : 0;
      let iv = 0;
      const close = r => { if (done) return; done = true; cancelAnimationFrame(raf); clearInterval(iv); finish(r); };
      // 待っている人（side）は、答えても 番の人が おわるまで 画面を とじない
      let held = null, turnEnd = false, grace = 0;
      const end = r => {
        if (done || held) return;
        if (!side) { close(r); return; }
        held = r;
        cancelAnimationFrame(raf); clearInterval(iv); clearTimeout(grace);
        input.readOnly = true;
        el.querySelectorAll('button').forEach(b => { b.disabled = true; });
        warn.classList.add('ok');
        warn.textContent = r.timeout ? '時間ぎれ…' : `こたえたよ！ ${p.name} さんを まっています…`;
        if (turnEnd) setTimeout(() => close(r), 400);
      };
      if (side) side.then(() => {
        turnEnd = true;
        if (held) close(held);
        // 時間が「なし」のときは、番の人が 答えたら あと10秒
        else if (!limit && !done) { warn.textContent = 'あと 10秒で しめきり！'; grace = setTimeout(() => end({ correct: false, timeout: true }), 10000); }
      }, () => {});
      const shake = node => { node.animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], { duration: 350 }); };
      $('.q-form', el).addEventListener('submit', e => {
        e.preventDefault();
        const raw = input.value;
        if (!raw.trim()) { shake(input); input.focus(); return; }
        if (hasKanji(raw)) { warn.textContent = '漢字に しないで、ひらがなで 入れてね'; shake(warn); input.focus(); return; }
        end({ correct: isCorrect(raw, q), input: raw.trim(), timeLeft: left() });
      });
      $('.q-pass', el).addEventListener('click', () => end({ correct: false, pass: true }));
      if (limit) {
        const tEl = $('.timer', el), bar = $('.timer .bar', el), num = $('.timer b', el);
        const tick = () => {
          const l = left();
          // 時間ぎれを 決めるのは 答える人の iPad だけ（CPU・ほかの人のは 見せるだけ）
          if (l <= 0) { num.textContent = '0'; bar.style.strokeDashoffset = '-1'; if (owner) end({ correct: false, timeout: true, input: input.value.trim() }); return; }
          const sec = Math.ceil(l);
          if (sec !== lastSec) {
            lastSec = sec;
            num.textContent = sec;
            tEl.classList.toggle('warn', sec <= 10 && sec > 5);
            tEl.classList.toggle('danger', sec <= 5);
            if (sec <= 5) sfx('tick');
          }
          bar.style.strokeDashoffset = String(-(1 - l / limit));
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        // 画面が かくれて 絵が 止まっても、時間ぎれは 決める
        if (owner) iv = setInterval(() => { if (left() <= 0) end({ correct: false, timeout: true, input: input.value.trim() }); }, 300);
      }
      if (cpu) {
        // CPU：かんがえて、1文字ずつ 入れて こたえる
        input.readOnly = true;
        input.placeholder = `${p.name}（CPU）が かんがえ中…`;
        const chars = cpu.text ? Array.from(cpu.text) : [];
        const start2 = Math.max(600, cpu.think * 1000 - chars.length * 170);
        setTimeout(() => {
          if (done) return;
          if (cpu.pass) { end({ correct: false, pass: true }); return; }
          chars.forEach((ch, k) => setTimeout(() => { if (!done) { input.value += ch; sfx('tap'); } }, k * 170));
          // のこり時間は 考えた 時間から 決める（オンラインで みんな 同じ ポイントに なるように）
          setTimeout(() => { if (!done) end({ correct: isCorrect(cpu.text, q), input: cpu.text, timeLeft: limit ? Math.max(0, limit - cpu.think) : 0 }); }, chars.length * 170 + 350);
        }, start2);
      } else if (watch) {
        input.readOnly = true;
        input.placeholder = `${p.name} さんが こたえ中…`;
        watch.then(e => {
          if (done || !e) return;
          if (e.k !== 'leave' && e.v && e.v.input) input.value = e.v.input;
          done = true;
          cancelAnimationFrame(raf);
          setTimeout(() => finish(e), 500);
        });
      } else setTimeout(() => { if (!done) input.focus(); }, 90);
      return () => { done = true; cancelAnimationFrame(raf); clearInterval(iv); clearTimeout(grace); };
    },
  });
}

function hanamaru() {
  const pts = [];
  for (let t = 0; t <= 1; t += 0.01) {
    const th = -Math.PI / 2 + t * Math.PI * 2 * 2.1, r = 3 + t * 22;
    pts.push([60 + r * Math.cos(th), 60 + r * Math.sin(th)]);
  }
  const th0 = -Math.PI / 2 + Math.PI * 2 * 2.1;
  for (let t = 0; t <= 1.04; t += 0.004) {
    const th = th0 + t * Math.PI * 2;
    const petal = 40 + 15 * Math.abs(Math.sin(3 * (th - th0)));
    const r = 25 + (petal - 25) * Math.min(1, t / 0.12);
    pts.push([60 + r * Math.cos(th), 60 + r * Math.sin(th)]);
  }
  return `<svg class="hanamaru" viewBox="0 0 120 120" aria-hidden="true"><path pathLength="1" d="M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')}"/></svg>`;
}

/* ---------- 結果 ---------- */
async function showResult() {
  const order = [...S.players].sort((a, b) => (b.pos >= GOAL) - (a.pos >= GOAL) || b.pos - a.pos || b.points - a.points);
  const rows = order.map((p, k) => `
    <div class="rk ${k === 0 ? 'first' : ''}">
      <span class="place">${k + 1}位</span>${ava(p, k === 0 ? 'lg' : '')}
      <span class="nm">${esc(p.name)}${p.cpu ? ' <small class="cpu-tag in">CPU</small>' : ''}</span>
      <span class="st"><b>${p.points}</b> ポイント・カード ${p.stats.cardsUsed}回<br>せいかい ${p.stats.correct} / ${p.stats.asked}　${p.pos >= GOAL ? 'ゴール' : `あと${GOAL - p.pos}マス`}</span>
    </div>`).join('');
  const seen = new Set(), missed = [];
  for (const p of S.players) for (const q of p.stats.missed) if (!seen.has(q.kanji)) { seen.add(q.kanji); missed.push(q); }
  const review = missed.length
    ? `<h3 class="rv-title">もういちど 読んでみよう</h3><div class="rv-list">${missed.map(q => `<span class="rv"><ruby>${esc(q.kanji)}<rt>${esc(q.yomi)}</rt></ruby></span>`).join('')}</div>`
    : '<p class="rv-perfect">まちがえた 漢字は ありません。すごい！</p>';
  const winner = S.players[S.winner];
  Stage.setView('follow');
  const v = await dlg({
    cls: 'wide', title: `${esc(winner.name)} の かち！`,
    body: `<div class="rank">${rows}</div>${review}`,
    buttons: NET
      ? [{ label: '部屋に もどる', value: 'lobby', kind: 'primary big' }, { label: 'はじめの画面へ', value: 'title' }]
      : [{ label: 'もういちど あそぶ', value: 'again', kind: 'primary big' }, { label: 'はじめの画面へ', value: 'title' }],
  });
  const settings = S.settings;
  if (v === 'again') startGame(settings, onExit);
  else { const exit = onExit; stopGame(); exit(v); }
}

/* ---------- 紙ふぶき ---------- */
function confetti() {
  if (REDUCED) return;
  const cv = $('#confetti'), ctx = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cv.hidden = false;
  const colors = ['#FF5C7A', '#FFD45C', '#4FA8FF', '#4CC07A', '#B57BFF', '#FF8A5B'];
  const parts = Array.from({ length: 160 }, () => ({
    x: Math.random() * W, y: -20 - Math.random() * H * 0.7, vx: -1 + Math.random() * 2, vy: 1.8 + Math.random() * 2.6,
    r: Math.random() * 6.28, vr: -0.15 + Math.random() * 0.3, w: 8 + Math.random() * 8, h: 10 + Math.random() * 8,
    c: colors[Math.floor(Math.random() * colors.length)], star: Math.random() < 0.3, sway: Math.random() * 6.28,
  }));
  const t0 = performance.now();
  const frame = t => {
    ctx.clearRect(0, 0, W, H);
    for (const q of parts) {
      q.sway += 0.05; q.x += q.vx + Math.sin(q.sway) * 0.9; q.y += q.vy; q.r += q.vr;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.r); ctx.fillStyle = q.c;
      if (q.star) { ctx.beginPath(); for (let k = 0; k < 10; k++) { const rr = k % 2 ? q.w * 0.3 : q.w * 0.7, a = k * Math.PI / 5; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.fill(); }
      else ctx.fillRect(-q.w / 2, -q.h / 4, q.w, q.h / 2);
      ctx.restore();
    }
    if (t - t0 < 6000) requestAnimationFrame(frame);
    else { ctx.clearRect(0, 0, W, H); cv.hidden = true; }
  };
  requestAnimationFrame(frame);
}

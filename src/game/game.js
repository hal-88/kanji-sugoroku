// ゲームの進行（1台で2〜4人が交代で遊ぶ／オンラインでは 1人1台）
// オンライン：みんなの iPad が 同じ 運のたね で 同じ 進行を 動かし、人が えらんだことだけを NET で やりとりする
// 1回の番：「○○の番！」→（カードを 何まいでも 使える）→ サイコロ → 漢字の問題 → 正解なら進む＋ポイント → マスのできごと
import * as Stage from '../three/stage.js';
import { GOAL, charDef } from '../three/stage.js';
import { main, ABORT } from '../ui/dialog.js';
import { rollDice } from '../ui/dice.js';
import { sfx } from '../sfx.js';
import { makeBag, isCorrect, hasKanji, pointsFor, QUESTIONS, normalize } from './questions.js';
import { CARDS, HAND_MAX, drawCard, shopItems, cardHTML, backHTML, timingText, miniDie } from './cards.js';
import { planAnswer, planCard, planCounter, planShop, planDiscard } from './cpu.js';
import { rand, seedRng, newSeed } from './rng.js';
import { pickPairs, makeBoard, cpuFlip } from './duel.js';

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
  toast(`${q.name} が ぬけたので、CPU が かわりに あそぶよ`);
  paintPlayers();
  renderHand();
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

export const ava = (p, cls = '') => `<span class="ava ${cls}" style="--c:${charDef(p.char).ui}"><img src="${portraits[p.char]}" alt=""></span>`;
export function setPortraits(p) { portraits = p; }
export const isPlaying = () => !!S && !S.ended;
export const isOnline = () => !!NET;

// 確認用（npm run dev のときだけ）：__dev.warp(0, 37)／__dev.give(0, 'bomb')／__dev.points(0, 100)
if (import.meta.env.DEV) {
  window.__dev = {
    warp(i, pos) { S.players[i].pos = pos; Stage.warp(i, pos); paintPlayers(); },
    give(i, id) { S.players[i].cards.push(id); paintPlayers(); renderHand(); },
    points(i, n) { S.players[i].points = n; paintPlayers(); },
    shop: i => shop(S.players[i]).catch(() => {}),
    cardTile: i => cardTile(S.players[i]).catch(() => {}),
    duelIntro: (i, j) => duelIntro(S.players[i], S.players[j]).catch(() => {}),
    // 確認用：__dev.duel(0, 1, 'speed')（'memory'／'speed'／'jukugo'）
    duel: (i, j, g) => (DUEL_GAMES.find(x => x.id === g) || DUEL_GAMES[0]).run(S.players[i], S.players[j]).then(r => { console.log('決闘', r.winner.name, r.got); return r; }).catch(() => {}),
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
    [{ id: 'memory', name: '部首しんけいすいじゃく' }, { id: 'speed', name: '読み早押し対決' }, { id: 'jukugo', name: '熟語つなぎ' }].map(g => `<button data-g="${g.id}" style="padding:6px 10px;border-radius:8px;border:0;background:#FFD45C;font:inherit">${g.name}</button>`).join('');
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
      pos: 0, points: 0, skip: false, cards: [], usedCard: 0, hint: false,   // usedCard＝この番に 使った まい数
      stats: { asked: 0, correct: 0, missed: [], cardsUsed: 0 },
    })),
    current: 0, phase: 'busy', ended: false, actionResolve: null,
    bag: makeBag(settings.grade),
  };
  // はじめに みんなへ カードを 1まい（運のたね から ひくので オンラインでも 同じ）
  S.players.forEach(p => p.cards.push(drawCard()));
  Stage.setMap(settings.map || 'normal');
  Stage.setPlayers(S.players.map(p => p.char));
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
  Stage.setCurrent(-1);
  Stage.setView('orbit');
}

/* ---------- 画面のぬりかえ ---------- */
function paintPlayers() {
  if (!S) return;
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
  const mine = p === cur;
  const can = mine && S.phase === 'action';
  const slots = [];
  for (let k = 0; k < HAND_MAX; k++) {
    const id = p.cards[k];
    slots.push(id ? cardHTML(id, { i: k, cls: can && CARDS[id].kind !== 'counter' ? 'usable' : '' }) : '<div class="kcard empty"></div>');
  }
  const note = !mine ? '（反撃カードは こうげきされたら 使える）' : p.usedCard ? `（この番 ${p.usedCard}まい 使ったよ）` : 'サイコロの前に 何まいでも';
  box.innerHTML = `<div class="hand-label">${NET ? 'あなた' : esc(p.name)} の カード <small>${note}</small></div><div class="hand-row">${slots.join('')}</div>`;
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
      st.current = (st.current + 1) % st.players.length;
    }
    await showResult();
  } catch (e) {
    if (!(e instanceof Abort)) console.error(e);
  }
}

async function playTurn(p) {
  const id = gameId;
  S.phase = 'busy';
  p.usedCard = 0;
  p.hint = false;
  p.plan = null;
  Stage.setCurrent(p.i);
  Stage.setView('follow');
  $('#btn-view').textContent = 'ぜんたい';
  setTurnBanner(p);
  paintPlayers();
  renderHand();
  await wait(450);
  sfx('turn');
  await splash(`${ava(p, 'lg')}<div class="big">${NET && NET.isMe(p) ? 'あなた' : esc(p.name)} の番！</div>`);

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
    const r = await rollAndGo(p, extra ? { count: 1, six: false, values: null } : mods);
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
  const want = mods.values || Array.from({ length: mods.count }, () => (mods.six ? 6 : 1 + Math.floor(rand() * 6)));
  const vals = await rollDice(want.length, { values: want });
  chk(gameId);
  const n = vals.reduce((a, b) => a + b, 0);

  const q = S.bag.next();
  p.stats.asked++;
  const { res, side } = await askQuestion(p, q, { hint: p.hint, cpu: p.cpu ? planAnswer(p, q, S.settings.time, p.hint) : null });
  const word = `<ruby>${esc(q.kanji)}<rt>${esc(q.yomi)}</rt></ruby>`;

  if (!res.correct) {
    p.stats.missed.push(q);
    sfx('bad');
    Stage.sad(p.i);
    const lead = res.timeout ? '時間ぎれ！' : res.pass ? 'つぎは 読めるかな？' : 'おしい！';
    await dlg(au({
      tone: 'bad', title: 'ざんねん…',
      body: `<p>${lead} 正しい 読みは…</p><div class="r-word">${word}</div>${res.input ? `<p class="r-yours">こたえ：${esc(res.input)}</p>` : ''}<p><b>${esc(p.name)}</b> は 進めません</p>`,
      buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
    }, 2600));
    await sidePenalty(side, q);
    return;
  }

  p.stats.correct++;
  const pts = pointsFor(q, res.timeLeft, S.settings.time);
  sfx('good');
  await dlg(au({
    tone: 'good', title: 'せいかい！',
    body: `${hanamaru()}<div class="r-word">${word}</div>
      <div class="r-pts">＋${pts.total}<small>ポイント${pts.fast ? '（はやい！＋5）' : ''}</small></div>
      <p class="r-move"><b>${n}</b> マス 進む</p>`,
    buttons: [{ label: '進む！', value: true, kind: 'primary big' }],
  }, 2200));
  p.points += pts.total;
  paintPlayers();
  bump(p.i);
  floater(p.i, `＋${pts.total}`);
  sfx('point');
  await wait(300);
  await sidePenalty(side, q);
  await move(p, n, { shops: true });
  if (p.pos >= GOAL) return reachGoal(p);
  if (await maybeDuel(p)) return;   // 決闘に 負けて もどったら マスの できごとは なし
  return tileEvent(p);
}

// shops:true のときは、とちゅうの お店で かならず 止まって 買い物 → のこりを 進む
async function move(p, delta, { shops = false } = {}) {
  const id = gameId;
  const step = async n => {
    await Stage.moveSteps(p.i, n, pos => { p.pos = pos; paintPlayers(); });
    chk(id);
    p.pos = Stage.posOf(p.i);
  };
  if (!shops || delta <= 0) return step(delta);
  let left = delta;
  while (left > 0 && p.pos < GOAL) {
    let k = 1;
    while (k < left && p.pos + k < GOAL && Stage.tileType(p.pos + k) !== 'shop') k++;
    await step(k);
    left -= k;
    if (left > 0 && p.pos < GOAL && Stage.tileType(p.pos) === 'shop') {
      await shop(p, { rest: left });
      toast(`のこり ${left}マス 進む！`, 'good');
      await wait(500);
    }
  }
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
    S.actionResolve = a => { S.actionResolve = null; S.phase = 'busy'; setRollReady(false); renderHand(); resolve(a); };
    const hasUsable = p.cards.some(c => CARDS[c].kind !== 'counter');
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
  if (c.kind === 'counter') note = 'このカードは、あいての番に こうげきされたとき 使えます';
  else if (S.phase !== 'action' || p !== S.players[S.current]) note = 'いまは 使えません（自分の番の サイコロの 前に 使えるよ）';
  else if (c.target === 'ahead' && !S.players.some(q => q !== p && q.pos > p.pos)) note = '自分より 前に だれも いないので 使えません';
  else if (id === 'warp') {
    const lead = leader(p);
    if (!lead || lead.pos <= p.pos) note = '自分が いちばん前なので 使えません';
    else if (lead.pos - 1 <= p.pos) note = 'もう いちばん前の 人の すぐ うしろに いるよ';
  }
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
    case 'dice2': return { roll: true, count: 2, six: false };
    case 'dice3': return { roll: true, count: 3, six: false };
    case 'lucky6': return { roll: true, count: 1, six: true };
    case 'pick': return { roll: true, count: 1, six: false, values: [pip] };
    case 'jump':
      await move(p, 3, { shops: true });
      if (p.pos >= GOAL) await reachGoal(p);
      return null;
    case 'warp': {
      const lead = leader(p);
      const to = Math.max(p.pos, lead.pos - 1);
      await Stage.teleport(p.i, to);
      await wait(50);
      p.pos = to;
      paintPlayers();
      toast(`${lead.name} の すぐ うしろへ ワープ！`, 'good');
      await wait(1000);
      return null;
    }
    case 'attack': case 'stop': case 'thief': case 'swap': case 'snatch':
      await attackOne(p, target, id);
      return null;
    case 'hint':
      p.hint = true;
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
  const v = await choose(p, {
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
    body: `<p>「${c.name}」：${c.desc}</p><div class="pick">${others.map(q => `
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
    floater(target.i, 'はねかえし！');
    toast(`${target.name} が はねかえした！ いれかえは なしに なった`, 'good');
    await wait(1500);
    lookBack();
    return;
  }
  if (counter === 'reflect') {
    sfx('guard');
    await lookAt(target.i, 400);
    floater(target.i, 'はねかえし！');
    toast(`${target.name} が はねかえした！ ${attacker.name} に もどってきた！`, 'bad');
    await wait(1500);
    from = target; to = attacker;
  }
  await applyAttack(from, to, id);
  lookBack();
}

async function applyAttack(from, to, id) {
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
      if (amt) { sfx('minus'); floater(to.i, `−${amt}`, true); toast(`${from.name} が ${to.name} から ${amt}ポイント うばった！`, 'bad'); }
      else toast(`${to.name} は ポイントを もっていなかった…`);
      await wait(1500);
      break;
    }
    case 'swap': {
      const a = from.pos, b = to.pos;
      sfx('hit');
      Stage.setView('overview');
      await wait(500);
      await Promise.all([Stage.teleport(from.i, b), Stage.teleport(to.i, a)]);
      await wait(50);
      from.pos = b; to.pos = a;
      paintPlayers();
      toast(`${from.name} と ${to.name} が 入れかわった！`, 'bad');
      await wait(1300);
      Stage.setView('follow');
      break;
    }
    case 'snatch': {
      if (!to.cards.length) { toast(`${to.name} は カードを もっていなかった…`); await wait(1400); break; }
      const cid = to.cards.splice(Math.floor(rand() * to.cards.length), 1)[0];
      sfx('hit');
      Stage.sad(to.i);
      floater(to.i, 'カード −1', true);
      paintPlayers(); renderHand(); bump(to.i);
      await dlg(au({
        tone: 'card', title: 'カードを うばった！',
        body: `<div class="vs">${ava(from, 'lg')}<span class="vs-arrow">←</span>${ava(to, 'lg')}</div><div class="card-big">${cardHTML(cid, { cls: 'big' })}</div><p><b>${esc(from.name)}</b> が <b>${esc(to.name)}</b> の「${CARDS[cid].name}」を うばった！</p>`,
        buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
      }, 2300));
      await gainCard(from, cid);
      break;
    }
  }
}

// こうげきされた人に「反撃カードを使う？」と聞く
async function askCounter(attacker, target, id) {
  const owned = [...new Set(target.cards.filter(c => CARDS[c].kind === 'counter'))];
  if (!owned.length) return null;
  await lookAt(target.i, 300);
  sfx('turn');
  const wasCpu = !!target.cpu;
  const v = await choose(target, {
    tone: 'alert', title: `${esc(target.name)} さん！`,
    body: `<div class="vs">${ava(attacker, 'lg')}<span class="vs-arrow">→</span>${ava(target, 'lg')}</div>
      <p><b>${esc(attacker.name)}</b> の「${CARDS[id].name}」が きた！<br>反撃カードを 使う？</p>
      <div class="card-row">${owned.map(c => cardHTML(c)).join('')}</div>
      ${target.cpu ? `<p class="note">${esc(target.name)}（CPU）が かんがえ中…</p>` : !NET ? `<p class="note">${esc(target.name)} さんに iPad を わたしてね</p>` : ''}`,
    buttons: [
      ...owned.map(c => ({ label: `${CARDS[c].name}を 使う`, value: c, kind: 'primary' })),
      { label: '使わない', value: 'none' },
    ],
  }, {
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
    paintPlayers(); renderHand(); bump(p.i);
    return;
  }
  // 手札がいっぱい → 1まい すてる（新しいカードをすててもよい）
  const all = [...p.cards, id];
  const v = await choose(p, {
    tone: 'card', title: '手札が いっぱい！',
    body: `<p>カードは ${HAND_MAX}まいまで。<b>すてる カードを 1まい</b> えらんでね。</p>
      <div class="card-row pickable">${all.map((c, k) => `<div class="pick-card" data-k="${k}">${cardHTML(c)}${k === all.length - 1 ? '<span class="new-tag">NEW</span>' : ''}</div>`).join('')}</div>`,
    buttons: [],
  }, {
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
  await dlg(au({
    tone: 'card', title: 'カードを ゲット！',
    body: `<div class="card-big"><div class="flip">${cardHTML(id, { cls: 'big front' })}${backHTML('big flip-back')}</div></div><p><b>${CARDS[id].name}</b>：${CARDS[id].desc}</p><p><span class="chip">${timingText(id)}</span></p>`,
    buttons: [{ label: 'やったね', value: true, kind: 'primary' }],
  }));
  await gainCard(p, id);
}

// くじびき：2まい ひく
async function drawTwo(p) {
  const ids = [drawCard(), drawCard()];
  sfx('card');
  await dlg(au({
    tone: 'card', title: 'くじびき！',
    body: `<div class="card-row">${ids.map(id => `<div class="flip">${cardHTML(id, { cls: 'big front' })}${backHTML('big flip-back')}</div>`).join('')}</div><p>${ids.map(id => `<b>${CARDS[id].name}</b>`).join(' と ')} が 出た！</p>`,
    buttons: [{ label: 'やったね', value: true, kind: 'primary' }],
  }, 2300));
  for (const id of ids) await gainCard(p, id);
}

// rest があるときは「とちゅうで よった お店」（買い物のあと のこりを 進む）
async function shop(p, { rest = 0 } = {}) {
  const items = shopItems(3);
  sfx('turn');
  const v = await choose(p, {
    tone: 'shop', cls: 'wide', title: rest ? 'お店に よった！' : 'いらっしゃいませ！',
    body: `<p>${ava(p)}<span class="wallet"><b>${p.points}</b> ポイント もっている</span></p>
      <div class="card-row shop-row">${items.map((id, k) => {
        const ok = p.points >= CARDS[id].price;
        return `<button type="button" class="buy ${ok ? '' : 'cant'}" data-k="${k}" ${ok ? '' : 'disabled'}>${cardHTML(id)}<span class="price-tag">${CARDS[id].price}<small>ポイント</small></span><small>${CARDS[id].desc}</small>${ok ? '' : '<em>ポイントが たりない</em>'}</button>`;
      }).join('')}</div>
      <p class="note">1まい 買えます${p.cards.length >= HAND_MAX ? '（手札が いっぱいなので、買うと 1まい すてます）' : ''}${rest ? `<br>買い物の あと、のこり <b>${rest}マス</b> 進むよ` : ''}</p>`,
    buttons: [{ label: rest ? '買わずに 進む' : '買わない', value: -1 }],
  }, {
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
  toast(`「${CARDS[id].name}」を 買った！`, 'good');
  await gainCard(p, id);
  await wait(500);
}


/* ---------- 決闘（ミニゲーム3つから ランダム） ---------- */
// 同じマスに 止まったら 50%で 決闘。勝った人が ポイントを うばい、負けた人は 2マス もどる
const DUEL_GAMES = [
  { id: 'memory', name: '部首しんけいすいじゃく', run: (a, b) => duelMemory(a, b) },
  { id: 'speed', name: '読み早押し対決', run: (a, b) => duelSpeed(a, b) },
  { id: 'jukugo', name: '熟語つなぎ', run: (a, b) => duelSpeed(a, b, 'juku') },
];
const DUEL_PTS = 20;
const DUEL_RATE = 0.5;   // 同じマスに 止まったとき 決闘に なる かくりつ
// もどり値：true＝番の人が 負けて もどった（このあとの マスの できごとは なし）
async function maybeDuel(p) {
  if (S.ended || p.pos <= 0 || p.pos >= GOAL) return false;
  const there = S.players.filter(q => q !== p && q.pos === p.pos);
  if (!there.length) return false;
  const foe = there.sort((a, b) => b.points - a.points || a.i - b.i)[0];
  // 決闘に なるのは 50%（運のたね から 決めるので オンラインでも みんな 同じ）
  const happen = rand() < DUEL_RATE;
  await lookAt(foe.i, 200);
  sfx('turn');
  await splash(`<div class="vs">${ava(p, 'lg')}<span class="vs-arrow">？</span>${ava(foe, 'lg')}</div><div class="big small">${esc(foe.name)} と 同じマス！ 決闘…？</div>`);
  if (!happen) {
    lookBack();
    toast('今回は 決闘なし！', 'good');
    await wait(1000);
    return false;
  }
  const game = DUEL_GAMES[Math.floor(rand() * DUEL_GAMES.length)];
  await lookAt(foe.i, 300);
  await duelIntro(p, foe, game.name);
  lookBack();
  const { winner, got, recap } = await game.run(p, foe);
  const loser = winner === p ? foe : p;
  const amt = Math.min(DUEL_PTS, loser.points);
  const list = recap;
  sfx('win');
  await dlg(au({
    tone: 'good', title: `${esc(winner.name)} の かち！`,
    body: `<div class="vs">${ava(winner, 'lg')}<span class="vs-arrow">${got[winner.i]} − ${got[loser.i]}</span>${ava(loser, 'lg')}</div>
      <p><b>${esc(winner.name)}</b> は ${amt ? `<b>${esc(loser.name)}</b> から ${amt}ポイント ゲット！` : `${esc(loser.name)} が ポイントを もっていなかった…`}<br><b>${esc(loser.name)}</b> は 2マス もどる</p>
      <div class="dl-list">${list}</div>`,
    buttons: [{ label: 'つぎへ', value: true, kind: 'primary' }],
  }, 3200));
  loser.points -= amt;
  winner.points += amt;
  paintPlayers();
  bump(winner.i); bump(loser.i);
  if (amt) { floater(winner.i, `＋${amt}`); floater(loser.i, `−${amt}`, true); sfx('point'); }
  await lookAt(loser.i, 500);
  sfx('hit');
  Stage.sad(loser.i);
  await wait(300);
  await move(loser, -2);
  toast(`${loser.name} は 2マス もどった`, 'bad');
  await wait(900);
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
      el.addEventListener('click', e => {
        const btn = e.target.closest('.sp-btn');
        if (!btn || !tap) return;
        const pi = Number(btn.dataset.p);
        const pl = S.players[pi];
        if (!local(pl) || locked.has(pi)) return;
        tap(pi, Number(btn.dataset.k));
      });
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
/* ---------- マスのできごと ---------- */
async function tileEvent(p) {
  const type = Stage.tileType(p.pos);
  switch (type) {
    case 'point':
      p.points += 10;
      sfx('point');
      floater(p.i, '＋10');
      toast('ポイントマス！ ＋10ポイント', 'good');
      paintPlayers(); bump(p.i);
      await wait(1200);
      break;
    case 'minus': {
      const lost = Math.min(10, p.points);
      p.points -= lost;
      sfx('minus');
      floater(p.i, `−${lost}`, true);
      toast(lost ? 'ざんねんマス… −10ポイント' : 'ざんねんマス…（ポイントは 0 のまま）', 'bad');
      paintPlayers(); bump(p.i);
      await wait(1200);
      break;
    }
    case 'fwd':
      toast('すすむマス！ さらに 2マス 進む', 'good');
      await wait(800);
      await move(p, 2, { shops: true });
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
      floater(p.i, '＋20');
      sfx('point');
      paintPlayers(); bump(p.i);
      await wait(900);
      break;
    case 'card':
      await gainCard(p, drawCard());
      break;
    case 'go3':
      await move(p, 3, { shops: true });
      if (p.pos >= GOAL) return reachGoal(p);
      await maybeDuel(p);
      break;
    case 'gift': {
      let got = 0;
      for (const q of S.players) if (q !== p) { const a = Math.min(5, q.points); q.points -= a; got += a; }
      p.points += got;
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
// オンラインでは、待っている人も 同じ 問題を 自分の iPad で 答える
async function askQuestion(p, q, opts) {
  const id = gameId;
  if (!NET) return { res: await questionDlg(p, q, opts), side: [] };
  // 書く 場所と CPU の 答えは、どの iPad でも 同じ 順番で 決める
  const aSlot = p.cpu ? null : NET.reserve();
  const slots = S.players.filter(w => w !== p).map(w => (w.cpu ? { w, plan: planAnswer(w, q, S.settings.time, false) } : { w, slot: NET.reserve() }));
  const mine = me();

  let aP;   // 番の人の 答え（{ k, v }）
  if (p.cpu) {
    aP = mine ? sleep(opts.cpu.think * 1000).then(() => ({ k: 'ans', v: cpuAnswer(opts.cpu, q) }))
      : questionDlg(p, q, opts).then(v => ({ k: 'ans', v }));
  } else if (NET.isMe(p)) aP = questionDlg(p, q, opts).then(v => aSlot.write('ans', v));
  else if (mine) aP = aSlot.wait(p);
  else aP = questionDlg(p, q, { ...opts, watch: aSlot.wait(p) });

  const sideP = slots.map(s => {
    if (s.plan) return { k: 'wans', v: cpuAnswer(s.plan, q).correct ? 1 : 0 };
    if (s.w === mine) return questionDlg(p, q, { side: aP }).then(r => s.slot.write('wans', r.correct ? 1 : 0));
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
function questionDlg(p, q, { hint = false, cpu = null, watch = null, side = null } = {}) {
  const limit = S.settings.time;
  const owner = !cpu && !watch;   // この iPad で 答える
  const timer = limit ? `<div class="timer"><svg viewBox="0 0 60 60"><circle class="track" cx="30" cy="30" r="25"/><circle class="bar" cx="30" cy="30" r="25" pathLength="1"/></svg><b>${limit}</b></div>` : '';
  const body = `
    <div class="q-head">
      <div class="q-who">${ava(p)}<span><b>${esc(p.name)}</b> の 問題<br><span class="chip">${S.settings.grade}年の漢字</span></span></div>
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

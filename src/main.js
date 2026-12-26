// はじめの画面・ボタン・キーボード
import './style.css';
import * as Stage from './three/stage.js';
import { CHARACTERS } from './three/characters.js';
import { main, upper } from './ui/dialog.js';
import { sfx, toggleSound, soundOn, unlockSound } from './sfx.js';
import { startGame, stopGame, pressRoll, setPortraits, isPlaying, isOnline, tapHandCard, peekHand } from './game/game.js';
import { initOnline, openOnline, leave as leaveOnline } from './online/lobby.js';
import { CARDS, CARD_IDS, cardHTML, timingText } from './game/cards.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

await Stage.initStage($('#stage'));
const portraits = Stage.makePortraits();
setPortraits(portraits);

/* ---------- 設定（この端末に覚えておく） ---------- */
const KEY = 'kanji-sugoroku-3d';
const DEFAULTS = {
  count: 2, grade: 6, time: 12, map: 'normal',
  players: CHARACTERS.map(c => ({ char: c.id, name: '' })),
};
let setup = structuredClone(DEFAULTS);
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s && Array.isArray(s.players) && s.players.length === 4) setup = { ...DEFAULTS, ...s };
} catch (e) { /* なし */ }
// 学年の はじめの値は 6年（2026-12-25）。自分で 学年を えらんだ ことが ない 端末は、前の 4年が のこって いても 6年に する
if (!setup.gradeSet) setup.grade = DEFAULTS.grade;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(setup)); } catch (e) { /* なし */ } };

const face = id => {
  const c = CHARACTERS.find(x => x.id === id);
  return `<span class="ava" style="--c:${c.ui}"><img src="${portraits[id]}" alt="${c.name}"></span>`;
};

// ひと → CPU よわい → ふつう → つよい の じゅんに かわる
const WHO = ['ひと', 'CPU<small>よわい</small>', 'CPU<small>ふつう</small>', 'CPU<small>つよい</small>'];
function renderSetup() {
  $$('.seg[data-key]').forEach(seg => $$('button', seg).forEach(b => b.setAttribute('aria-pressed', String(String(setup[seg.dataset.key]) === b.dataset.v))));
  const rows = $('#player-rows');
  rows.innerHTML = setup.players.slice(0, setup.count).map((p, i) => `
    <div class="prow" data-i="${i}">
      <span class="no">${i + 1}P</span>
      <div class="chars">${CHARACTERS.map(c => `<button type="button" data-c="${c.id}" aria-pressed="${p.char === c.id}" aria-label="${c.name}">${face(c.id)}</button>`).join('')}</div>
      <input maxlength="8" placeholder="${CHARACTERS.find(c => c.id === p.char).name}" value="${p.name.replace(/"/g, '&quot;')}" spellcheck="false">
      <button type="button" class="who ${p.cpu ? 'is-cpu' : ''}" title="タップで ひと／CPU を かえる">${WHO[p.cpu || 0]}</button>
    </div>`).join('');
}
$$('.seg[data-key]').forEach(seg => seg.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  sfx('tap');
  setup[seg.dataset.key] = /^\d+$/.test(b.dataset.v) ? Number(b.dataset.v) : b.dataset.v;
  if (seg.dataset.key === 'grade') setup.gradeSet = true;   // 自分で えらんだ 学年は そのまま おぼえる
  save();
  renderSetup();
  if (seg.dataset.key === 'map') Stage.setMap(setup.map);   // うしろの 島も かわる
}));
$('#player-rows').addEventListener('click', e => {
  const w = e.target.closest('.who');
  if (w) {
    sfx('tap');
    const i = Number(w.closest('.prow').dataset.i);
    setup.players[i].cpu = ((setup.players[i].cpu || 0) + 1) % 4;
    save();
    renderSetup();
    return;
  }
  const b = e.target.closest('.chars button');
  if (!b) return;
  sfx('tap');
  const i = Number(b.closest('.prow').dataset.i), id = b.dataset.c;
  // ほかの人が使っていたキャラなら入れかえる（同じキャラは1人だけ）
  const j = setup.players.findIndex(p => p.char === id);
  if (j !== i && j >= 0) setup.players[j].char = setup.players[i].char;
  setup.players[i].char = id;
  save();
  renderSetup();
});
$('#player-rows').addEventListener('input', e => {
  const row = e.target.closest('.prow');
  if (!row) return;
  setup.players[Number(row.dataset.i)].name = e.target.value.trim().slice(0, 8);
  save();
});
renderSetup();
Stage.setMap(setup.map);

/* ---------- 画面の切りかえ ---------- */
function showScreen(name) { $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name)); }
// はじめの画面＝「1台で／オンラインで」を えらぶ。1台は screen-setup、オンラインは screen-online へ 分かれる（2026-12-26）
function backToTitle() { showScreen('title'); renderSetup(); Stage.setMap(setup.map); }
$('#solo-faces').innerHTML = CHARACTERS.map(c => face(c.id)).join('');
$('#online-faces').innerHTML = CHARACTERS.slice(0, 2).map(c => face(c.id)).join('');
$('#btn-solo').addEventListener('click', () => { unlockSound(); sfx('tap'); showScreen('setup'); });
$('#btn-setup-back').addEventListener('click', () => { sfx('tap'); backToTitle(); });

$('#btn-start').addEventListener('click', () => {
  unlockSound();
  sfx('tap');
  showScreen('game');
  startGame({ grade: setup.grade, time: setup.time, map: setup.map, players: setup.players.slice(0, setup.count).map(p => ({ ...p })) }, backToTitle);
});
$('#btn-roll').addEventListener('click', pressRoll);

/* ---------- オンライン ---------- */
initOnline({
  showScreen,
  face,
  toTitle: backToTitle,
  startGame: (settings, net, exit) => { showScreen('game'); startGame(settings, exit, net); },
});
$('#btn-online').addEventListener('click', () => { unlockSound(); sfx('tap'); openOnline(); });
// 「○○さんだけ 見てね」の ふたを あける（game.js の secret）
$('#overlay').addEventListener('click', e => {
  if (!e.target.closest('.cover-open')) return;
  sfx('tap');
  e.target.closest('.sheet').classList.remove('covered');
});
$('#hand').addEventListener('click', e => {
  if (e.target.closest('[data-peek]')) { peekHand(); return; }
  const c = e.target.closest('.kcard[data-i]');
  if (c) tapHandCard(Number(c.dataset.i));
});
$('#btn-view').addEventListener('click', () => {
  sfx('tap');
  const next = Stage.getView() === 'overview' ? 'follow' : 'overview';
  Stage.setView(next);
  $('#btn-view').textContent = next === 'overview' ? 'もどす' : 'ぜんたい';
});
$('#btn-quit').addEventListener('click', async () => {
  sfx('tap');
  const online = isOnline();
  const v = await upper.dialog({
    title: 'ゲームを やめる？',
    body: online ? '<p>部屋から 出ます。あなたの かわりに CPU が あそびます。</p>' : '<p>とちゅうの 記録は のこりません。</p>',
    buttons: [{ label: 'やめる', value: true, kind: 'primary' }, { label: 'つづける', value: false }],
  });
  if (v !== true) return;
  stopGame();
  if (online) await leaveOnline({ inGame: true });
  else backToTitle();
});
const SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
const paintSound = () => { $('#btn-sound').innerHTML = soundOn() ? SOUND_ON : SOUND_OFF; };
$('#btn-sound').addEventListener('click', () => { toggleSound(); paintSound(); sfx('tap'); });
paintSound();

/* ---------- あそびかた ---------- */
function openHowto() {
  sfx('tap');
  const sq = [
    ['#6EC1FF', '＋10', 'ポイントが 10 ふえる'],
    ['#FF7A7A', '−10', 'ポイントが 10 へる'],
    ['#7BD88F', '＋2', 'さらに 2マス 進む'],
    ['#FFA45C', '−2', '2マス もどる'],
    ['#FFD45C', 'カード', 'カードが 1まい もらえる'],
    ['#C39BFF', 'お店', 'カードを 買える。通りすぎる ときも かならず よる'],
    ['#FF9AD5', 'チャンス', 'なにが おきるかは 運しだい（いいことが 多い）'],
    ['#5FD3C8', 'もう1回', 'もう1回 サイコロを ふれる'],
  ];
  const cards = CARD_IDS.map(id => `<div class="cl">${cardHTML(id, { cls: 'mini' })}<div><b>${CARDS[id].name}</b>（${CARDS[id].price}ポイント）<br>${CARDS[id].desc}<small>${timingText(id)}</small></div></div>`).join('');
  upper.dialog({
    cls: 'wide', title: 'あそびかた',
    body: `<div class="howto">
      <ol class="steps">
        <li><span class="st-n">1</span><div><b>サイコロを ふる</b>　自分の番に「サイコロを ふる」を おす</div></li>
        <li><span class="st-n">2</span><div><b>漢字の 読みかたに こたえる</b>　ひらがなで 入れて「こたえる」（ローマ字でも OK）</div></li>
        <li><span class="st-n">3</span><div><b>せいかいなら 進める＋ポイント</b>　2文字 10・3文字 15、はやく こたえると ＋5</div></li>
        <li><span class="st-n">4</span><div><b>とまった マスで できごと</b>　まちがえたら その場で ストップ</div></li>
        <li><span class="st-n">5</span><div><b>いちばん先に お城（ゴール）に ついた人の かち！</b></div></li>
      </ol>
      <p class="ht-note">「ぜんたい」で 島を 見わたせます。ゆびで なぞると 島が 回り、2本の ゆびで 大きく・小さく できます。</p>
      <h3 class="ht">マスの しゅるい</h3>
      <div class="sq-legend">${sq.map(([c, l, d]) => `<div class="sq"><i style="background:${c}">${l}</i><span>${d}</span></div>`).join('')}</div>
      <h3 class="ht">わかれ道</h3>
      <p class="ht-note">マップ「わかれ道」では、とちゅうで 道が 2本に 分かれます。分かれる マスから 先へ 進む ときに、どっちの 道を 行くか えらべます（どちらも 同じ マス数）。<br>・もりの 道：ポイント・カード・お店が 多い。もどる・ざんねんの マスは なし<br>・こおりの 道：すすむ・もう1回・チャンスが 多い。もどる・ざんねんも ある。お店は なし</p>
      <h3 class="ht">決闘</h3>
      <p class="ht-note">ほかの人が いる マスに 止まったら、半分の かくりつで 決闘！ ミニゲームは 6つの どれか：<br>・部首しんけいすいじゃく（部首と もう1まいで 漢字が できたら ゲット）<br>・読み早押し対決（正しい 読みを 先に おす。3点 先取）<br>・熟語つなぎ（読みを ヒントに、？に 入る 漢字を 先に おす。3点 先取）<br>・漢字つなひき（読みが 合っているか「あってる／ちがう」で 答えて、正解で つなを 引く）<br>・画数じゅんばんタッチ（4つの 漢字を 画数の 少ない じゅんに タッチ。2点 先取）<br>・部首なかまさがし（その 部首の 漢字を 3つ 見つけて タッチ。2点 先取）<br>かった人は あいてから 20ポイント もらえて、負けた人は 2マス もどる。</p>
      <h3 class="ht">カード</h3>
      <p class="ht-note">手札は 3まいまで。はじめに 1まい もらえる。自分の番に、サイコロの前なら 何まいでも 使える（サイコロの カードは 使うと すぐ ふる）。<br>「反撃」の カードは、あいてに こうげきされたとき 使える。<br>ほかの人の カードは、なんまい もっているかだけ 見える。1台で あそぶときは「見る」を おすと 自分の カードが ひらく。</p>
      <div class="card-legend">${cards}</div>
    </div>`,
    buttons: [{ label: 'わかった！', value: true, kind: 'primary' }],
  });
}
$('#btn-howto').addEventListener('click', openHowto);
$('#btn-howto-title').addEventListener('click', openHowto);

/* ---------- キーボード（Enter・スペース） ---------- */
document.addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target;
  const layer = upper.isOpen() ? upper : main.isOpen() ? main : null;
  if (layer) {
    if (t && (t.tagName === 'INPUT' || t.tagName === 'BUTTON')) return;
    if (e.key === 'Enter') { e.preventDefault(); layer.pressPrimary(); }
    return;
  }
  if (t && (t.tagName === 'INPUT' || t.tagName === 'BUTTON')) return;
  if (isPlaying() && !$('#btn-roll').disabled) { e.preventDefault(); pressRoll(); }
});

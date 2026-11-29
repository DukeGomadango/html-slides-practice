// 11-horizontal: 縦スクロールの途中で、年表の区間だけ横に流す
import { gsap } from 'gsap/index.js';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const root = document.documentElement;
const section = document.getElementById('history');
const track = section.querySelector('.track');
const events = [...track.querySelectorAll('.ev')];
const bigYear = document.getElementById('year-big');
const eraLabel = document.getElementById('era');
const secBar = section.querySelector('.sec-bar i');
const modeLabel = document.getElementById('mode');
const ERA = ['創業と冷媒', 'エアコンを量産する', '空調に絞って世界へ', '100年の先へ'];

// 横に流すのは「広い画面」かつ「動きを減らす設定でない」ときだけ。
// それ以外は CSS の初期状態(縦並び)のまま何もしない。
const mm = gsap.matchMedia();
mm.add('(min-width: 769px) and (prefers-reduced-motion: no-preference)', () => {
  root.classList.add('h-mode');   // 先に横並びにしてから、幅を測る
  modeLabel.textContent = '横に流れる版';

  // 横に動かす量 = 帯の全幅 − 画面の幅
  const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);

  // 1) 区間を pin し、縦の移動量をそのまま横の移動量にする
  const scroll = gsap.to(track, {
    x: () => -distance(),
    ease: 'none',                      // containerAnimation の基準にするので緩急なし
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: () => '+=' + distance(),    // 縦にこの量スクロールするあいだ止める(縦1px = 横1px)
      pin: true,
      scrub: 1,
      invalidateOnRefresh: true,       // 画面幅が変わったら x と end を計算し直す
      onUpdate: (self) => { secBar.style.transform = `scaleX(${self.progress})`; },
    },
  });

  // 2) 線が伸びる: 線の左端が画面の中心に来たら 0、右端が来たら 1
  gsap.fromTo('.rail-fill', { scaleX: 0 }, {
    scaleX: 1, ease: 'none',
    scrollTrigger: {
      trigger: '.rail', containerAnimation: scroll,
      start: 'left 50%', end: 'right 50%', scrub: true,
    },
  });

  // 3) 年ごと: 右から入ってきたら本文を出し、画面の中心にある年を「今の年」にする
  const setCurrent = () => {
    const cur = events.find((ev) => ev.classList.contains('active'));
    bigYear.textContent = cur ? cur.dataset.year : '';
    const era = cur ? Number(cur.dataset.era) : 0;
    section.dataset.era = era;
    eraLabel.textContent = ERA[era];
  };
  events.forEach((ev, i) => {
    const above = i % 2 === 0;   // 偶数番目(1924, 1958, …)は線の上
    // 横に流れる前から画面に入っている年(1924・1930年代)は、最初から出しておく。
    // containerAnimation の start が横の動きの手前にあると、進み具合 0 のときに onEnter が来ない
    if (ev.offsetLeft >= window.innerWidth * 0.88) gsap.from(ev.querySelectorAll('.yr, .body'), {
      opacity: 0, y: above ? 40 : -40, duration: 0.6, ease: 'power2.out', stagger: 0.08,
      scrollTrigger: {
        trigger: ev, containerAnimation: scroll,
        start: 'left 88%',
        toggleActions: 'play none none reverse',
      },
    });
    ScrollTrigger.create({
      trigger: ev, containerAnimation: scroll,
      start: 'left 50%', end: 'right 50%',   // 列が画面の中心線にかかっているあいだ
      onToggle: (self) => { ev.classList.toggle('active', self.isActive); setCurrent(); },
    });
  });

  // 条件から外れたら(スマホ幅にした・設定を変えた)縦並びに戻す。
  // pin-spacer やインラインの transform は gsap.matchMedia が片付ける。
  return () => {
    root.classList.remove('h-mode');
    events.forEach((ev) => ev.classList.remove('active'));
    modeLabel.textContent = '縦に並べた版';
  };
});

// ページ全体の進み具合(pin-spacer で伸びた高さも含む)
const bar = document.getElementById('bar');
ScrollTrigger.create({
  start: 0, end: 'max',
  onUpdate: (self) => { bar.style.transform = `scaleX(${self.progress})`; },
});

// フォントが来ると文字の幅が変わるので、測り直す
document.fonts.ready.then(() => ScrollTrigger.refresh());

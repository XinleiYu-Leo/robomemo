// RoboMemo overview figure: the pipeline lights up part by part, scene after scene. No dependencies.
// Without this script every part is shown at once (scene 1). With reduced motion, or on a narrow
// screen where the cards stack, the same full view is shown and only the scene tabs are active.
(() => {
  'use strict';

  const root = document.getElementById('flow');
  if (!root) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = window.matchMedia('(max-width: 900px)');
  const isStatic = () => reduceMotion.matches || narrow.matches;

  const $ = (s) => root.querySelector(s);
  const $$ = (s) => Array.from(root.querySelectorAll(s));

  const parts = $$('[data-k]');
  const cards = $$('.flow__card');
  const tabs = $$('[data-scene-btn]');
  const playBtn = $('[data-act="play"]');
  const nowKey = $('.flow__nowk');
  const nowText = $('.flow__nowt');
  const typedBox = $('.flow__typed');
  const typedSpans = $$('.flow__typed [data-sc]');
  typedSpans.forEach((s) => { s.dataset.full = s.textContent; });

  const recVideos = $$('[data-k="rec"] video');
  const actVideo = $('video[data-role="act"]');
  const allVideos = actVideo ? recVideos.concat(actVideo) : recVideos;
  // The demo clip is shown sped up, and loops before the caption burned into its last seconds.
  const ACT_RATE = 3;
  const ACT_END = 22;

  /* ---------- The story ---------- */
  // Each beat turns some parts on, puts the spotlight on one card, and shows one sentence.
  // Scene 2 starts with the offline row already built: the memory is made once and reused.
  const OFFLINE = ['rec', 'a1', 'dis', 'a2', 'store'];
  const BEATS = [
    { scene: 0, on: ['rec'], cur: 'rec', dur: 2800,
      text: 'You wear smart glasses through an ordinary week. Nothing is staged or labeled.' },
    { scene: 0, on: ['a1', 'dis'], cur: 'dis', dur: 3800,
      text: 'Offline, RoboMemo screens the footage for privacy, finds the moments you handle an object, and cuts that object out.' },
    { scene: 0, on: ['a2', 'store'], cur: 'store', dur: 3400,
      text: 'Each object gets an entry in the Personal Context Store: a short description plus reference photos.' },
    { scene: 0, on: ['req'], cur: 'req', dur: 3200,
      text: 'Later, you ask the robot for “my sunglasses”. Three pairs are on the table.' },
    { scene: 0, on: ['a3', 'elbow', 's2'], cur: 's2', dur: 4000,
      text: 'System 2 retrieves the sunglasses entry and uses Gemini Robotics-ER 2 to check it against the live camera views.' },
    { scene: 0, on: ['verdict'], cur: 's2', dur: 3200,
      text: 'It matches the red pair, so System 2 sends an instruction that names how your pair looks.' },
    { scene: 0, on: ['a4', 's1'], cur: 's1', dur: 9000,
      text: 'System 1, the Gemini Robotics On-Device VLA, turns that instruction into motion and picks up your pair. Without the memory, it often grabs a look-alike.' },

    { scene: 1, on: ['req'], cur: 'req', dur: 3400,
      text: 'Another day you ask for “my mug”. The only mug on the table is a look-alike.' },
    { scene: 1, on: ['a3', 'elbow', 's2'], cur: 's2', dur: 4000,
      text: 'System 2 retrieves the mug entry and compares its reference photos with the live camera views.' },
    { scene: 1, on: ['verdict'], cur: 's2', dur: 3200,
      text: 'The printed cartoon is missing, so your mug is not on the table.' },
    { scene: 1, on: ['a4', 's1'], cur: 's1', dur: 6500,
      text: 'No instruction is sent and the robot stays still. Without the memory, it picks up the look-alike.' },
  ];
  const SUMMARY = [
    'Your sunglasses are on the table among look-alikes: System 2 confirms the match and System 1 picks up the right pair.',
    'Only a look-alike mug is on the table: System 2 finds your mug absent, sends no instruction, and the robot stays still.',
  ];

  const firstBeat = (scene) => BEATS.findIndex((b) => b.scene === scene);
  const lastBeat = (scene) => BEATS.length - 1 - BEATS.slice().reverse().findIndex((b) => b.scene === scene);
  const litAt = (i) => {
    const scene = BEATS[i].scene;
    const lit = new Set(scene === 0 ? [] : OFFLINE);
    for (let j = 0; j <= i; j += 1) {
      if (BEATS[j].scene === scene) BEATS[j].on.forEach((k) => lit.add(k));
    }
    return lit;
  };

  /* ---------- State ---------- */
  let idx = 0;            // current beat
  let playing = true;     // false after Pause or Show all
  let allShown = false;   // true after Show all: the whole scene is lit, no spotlight
  let visible = false;    // the figure is on screen
  let started = false;
  let timer = null;
  let typeTimer = null;
  let videosLoaded = false;
  let actWasOn = false;

  /* ---------- Videos ---------- */
  const tryPlay = (v) => {
    const p = v.play();
    if (p && p.catch) p.catch(() => { /* autoplay blocked or file missing */ });
  };
  const loadVideos = () => {
    if (videosLoaded) return;
    videosLoaded = true;
    allVideos.forEach((v) => {
      if (!v.getAttribute('src')) v.src = v.dataset.fsrc;
      if (reduceMotion.matches) v.setAttribute('controls', '');
    });
  };
  if (actVideo) {
    actVideo.addEventListener('loadedmetadata', () => { actVideo.playbackRate = ACT_RATE; });
    actVideo.addEventListener('timeupdate', () => {
      if (!reduceMotion.matches && actVideo.currentTime >= ACT_END) actVideo.currentTime = 0;
    });
  }
  const syncVideos = (lit, scene) => {
    if (!videosLoaded) return;
    // Pause stops everything that moves. In the stacked (static) view there is no Pause, so clips just loop.
    const moving = visible && !reduceMotion.matches && (playing || isStatic());
    recVideos.forEach((v) => {
      if (moving && lit.has('rec') && Number(v.dataset.sc) === scene) tryPlay(v);
      else if (!v.paused) v.pause();
    });
    if (actVideo) {
      const want = moving && lit.has('s1') && scene === 0;
      if (want) {
        if (!actWasOn) { try { actVideo.currentTime = 0; } catch (e) { /* not seekable yet */ } }
        actVideo.playbackRate = ACT_RATE;
        if (actVideo.paused) tryPlay(actVideo);
      } else if (!actVideo.paused) {
        actVideo.pause();
      }
      actWasOn = lit.has('s1') && scene === 0;
    }
  };

  /* ---------- The typed request ---------- */
  const typeRequest = (beat, lit, animate) => {
    clearInterval(typeTimer);
    typedBox.classList.remove('typing');
    typedSpans.forEach((s) => { s.textContent = lit.has('req') ? s.dataset.full : ''; });
    if (!animate || beat.cur !== 'req' || !lit.has('req')) return;
    const span = typedSpans.find((s) => Number(s.dataset.sc) === beat.scene);
    if (!span) return;
    const full = span.dataset.full;
    let n = -8; // a short beat before the first letter, so the card lights up first
    span.textContent = '';
    typedBox.classList.add('typing');
    typeTimer = setInterval(() => {
      n += 1;
      if (n > 0) span.textContent = full.slice(0, n);
      if (n >= full.length) {
        clearInterval(typeTimer);
        typedBox.classList.remove('typing');
      }
    }, 38);
  };

  /* ---------- Render one state ---------- */
  const render = (animate) => {
    const beat = BEATS[idx];
    const whole = isStatic() || allShown;
    const lit = whole ? litAt(lastBeat(beat.scene)) : litAt(idx);
    const scenesBeats = BEATS.filter((b) => b.scene === beat.scene);

    root.dataset.scene = String(beat.scene);
    root.classList.toggle('retr', lit.has('elbow'));
    root.classList.toggle('snap', whole); // Show all means now, without the staggered entrances
    parts.forEach((el) => {
      el.classList.toggle('on', lit.has(el.dataset.k));
      el.classList.toggle('cur', !whole && el.dataset.k === beat.cur);
    });
    tabs.forEach((t) => t.setAttribute('aria-pressed', String(Number(t.dataset.sceneBtn) === beat.scene)));

    if (whole) {
      nowKey.textContent = 'Scene ' + (beat.scene + 1);
      nowText.textContent = SUMMARY[beat.scene];
    } else {
      nowKey.textContent = 'Scene ' + (beat.scene + 1) + ' · step ' + (scenesBeats.indexOf(beat) + 1) + ' of ' + scenesBeats.length;
      nowText.textContent = beat.text;
    }

    typeRequest(beat, lit, animate && !whole);
    syncVideos(lit, beat.scene);
  };

  const schedule = () => {
    clearTimeout(timer);
    if (!playing || !visible || isStatic()) return;
    timer = setTimeout(() => {
      idx = (idx + 1) % BEATS.length;
      render(true);
      schedule();
    }, BEATS[idx].dur);
  };

  const go = (i) => {
    idx = i;
    allShown = false;
    render(true);
    schedule();
  };

  const syncPlayButton = () => {
    if (!playBtn) return;
    playBtn.setAttribute('aria-pressed', String(!playing));
    playBtn.querySelector('span').textContent = playing ? 'Pause' : 'Play';
    const icon = playBtn.querySelector('i');
    icon.classList.toggle('fa-pause', playing);
    icon.classList.toggle('fa-play', !playing);
  };

  /* ---------- Controls ---------- */
  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    const tab = e.target.closest('[data-scene-btn]');
    const card = e.target.closest('.flow__card');

    if (act) {
      const scene = BEATS[idx].scene;
      if (act.dataset.act === 'play') {
        playing = !playing;
        syncPlayButton();
        if (playing && allShown) go(firstBeat(scene));
        else { render(false); schedule(); }
      } else if (act.dataset.act === 'all') {
        playing = false;
        allShown = true;
        idx = lastBeat(scene);
        clearTimeout(timer);
        syncPlayButton();
        render(false);
      } else if (act.dataset.act === 'replay') {
        playing = true;
        syncPlayButton();
        go(0);
      }
      return;
    }

    if (tab) {
      const scene = Number(tab.dataset.sceneBtn);
      if (isStatic() || !playing) {
        if (!isStatic()) allShown = true;
        idx = lastBeat(scene);
        render(false);
      } else {
        go(firstBeat(scene));
      }
      return;
    }

    // A click on a card jumps the story to that step.
    if (card && !isStatic() && !e.target.closest('video[controls]')) {
      const key = card.dataset.k;
      const scene = BEATS[idx].scene;
      let target = BEATS.findIndex((b) => b.scene === scene && b.cur === key);
      if (target < 0) target = BEATS.findIndex((b) => b.cur === key);
      if (target < 0) return;
      idx = target;
      allShown = false;
      render(true);
      schedule();
    }
  });

  /* ---------- Modes and visibility ---------- */
  const applyMode = () => {
    const still = isStatic();
    root.classList.toggle('live', !still);
    root.classList.toggle('static', still);
    clearTimeout(timer);
    if (still) idx = lastBeat(BEATS[idx].scene);
    else if (started && !allShown && playing) idx = firstBeat(BEATS[idx].scene);
    render(false);
    schedule();
  };
  [reduceMotion, narrow].forEach((mq) => {
    if (mq.addEventListener) mq.addEventListener('change', applyMode);
  });

  root.classList.add('ready');
  syncPlayButton();
  applyMode();

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) loadVideos();
    }, { rootMargin: '600px 0px' }).observe(root);

    new IntersectionObserver((entries) => {
      entries.forEach((en) => { visible = en.isIntersecting; });
      if (visible && !started) {
        started = true;
        loadVideos();
        if (isStatic()) render(false);
        else go(0);
      } else {
        render(false);
        schedule();
      }
    }, { threshold: 0.15 }).observe($('.flow__band'));
  } else {
    visible = true;
    started = true;
    loadVideos();
    go(0);
  }
})();

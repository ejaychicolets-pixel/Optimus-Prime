/* Optimus Prime finger-control tutorial: animated demos of each gesture, shown before the camera opens.
   window.JarvisTutorial.show(onStart)  shows it; onStart runs when the user presses START TRACKING.
   window.JarvisTutorial.seen()         true when the user ticked "Do not show again".
   The button "HOW?" in the finger panel replays it without starting the camera. */
(function () {
  if (window.JarvisTutorial) return;

  var KEY = 'jarvis_ft_hide';
  var overlay = null, idx = 0, onStart = null, dontShow = null, dots = null, stageEl = null,
      titleEl = null, capEl = null, prevBtn = null, nextBtn = null;

  var CSS =
    '#ft-overlay{position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,4,8,.82);backdrop-filter:blur(3px);font-family:ui-monospace,monospace;color:#cfeeff}' +
    '#ft-overlay[hidden]{display:none}' +
    '#ft-card{width:min(440px,100%);max-height:100%;overflow-y:auto;background:#01080c;border:1px solid #2ad4ff;border-radius:10px;box-shadow:0 0 34px #19c8ff44;padding:16px 16px 14px}' +
    '#ft-kicker{font-size:10px;letter-spacing:.18em;color:#6fe0ff}' +
    '#ft-title{font-size:17px;letter-spacing:.08em;color:#fff;margin:4px 0 10px}' +
    '#ft-stage{position:relative;height:260px;border:1px solid #0c4660;border-radius:8px;background:radial-gradient(circle at 50% 40%,#06263a,#01080c 70%);overflow:hidden}' +
    '#ft-stage svg{width:100%;height:100%;display:block}' +
    '#ft-cap{font-size:12.5px;line-height:1.55;min-height:58px;margin:10px 0 8px;color:#bdeeff}' +
    '#ft-dots{display:flex;gap:6px;justify-content:center;margin-bottom:10px}' +
    '#ft-dots i{width:7px;height:7px;border-radius:50%;background:#0c4660;display:block}' +
    '#ft-dots i.on{background:#6bffd6;box-shadow:0 0 8px #6bffd6}' +
    '.ft-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}' +
    '.ft-row button{flex:1;min-width:84px;padding:9px 8px;border-radius:5px;cursor:pointer;font:600 11px ui-monospace,monospace;letter-spacing:.08em;border:1px solid #0d5877;background:#041620;color:#8fe6ff}' +
    '.ft-row button:hover{border-color:#2ad4ff;background:#072536}' +
    '.ft-row button.primary{background:#062535;color:#6bffd6;border-color:#6bffd6}' +
    '.ft-row button:disabled{opacity:.35;cursor:default}' +
    '#ft-dont{margin:10px 0 0;font-size:11px;color:#a8c6d4;display:flex;gap:6px;align-items:center;cursor:pointer}' +

    /* gesture demo */
        '.m-line{fill:none;stroke:#7fe3ff;stroke-width:2.2;stroke-linecap:round;opacity:.9}' +
    '.m-body{fill:rgba(42,212,255,.07);stroke:#7fe3ff;stroke-width:1.6;stroke-linejoin:round;opacity:.95}' +
    '.m-joint{fill:#031820;stroke:#6bffd6;stroke-width:1.6}' +
    '.m-tip{fill:#2ad4ff;stroke:#fff;stroke-width:1}' +
    '.m-hot{fill:#6bffd6;stroke:#fff;stroke-width:1.2}' +
    '.ft-label{fill:#8fe6ff;font:600 10px ui-monospace,monospace;letter-spacing:1px}' +
    '.ft-item{fill:#062535;stroke:#2ad4ff;stroke-width:1.2}' +
    '.ft-target{fill:rgba(107,255,214,.08);stroke:#6bffd6;stroke-width:1.2}' +
    '.ft-folder{fill:rgba(107,255,214,.06);stroke:#6bffd6;stroke-width:1.2;stroke-dasharray:4 3}' +
    '@media (prefers-reduced-motion:reduce){#ft-stage svg{pointer-events:none}}';

  /* ---------- gesture demos (no figure) ----------
     Each step animates fingertips, a button, a file and a folder inside one 240x240 SVG. */
  var DUR = 3.4;

  function tr(type, vals, kt) {
    return '<animateTransform attributeName="transform" type="' + type + '" values="' + vals +
      '" keyTimes="' + kt.join(';') + '" dur="' + DUR + 's" repeatCount="indefinite"/>';
  }
  function an(attr, vals, kt) {
    return '<animate attributeName="' + attr + '" values="' + vals +
      '" keyTimes="' + kt.join(';') + '" dur="' + DUR + 's" repeatCount="indefinite"/>';
  }
  function dot(x, y, label, lx, ly, motion) {
    return '<g>' + (motion || '') + '<circle class="m-tip" cx="' + x + '" cy="' + y + '" r="5"/>' +
      (label ? '<text class="ft-label" x="' + (x + lx) + '" y="' + (y + ly) + '">' + label + '</text>' : '') + '</g>';
  }
  function tile(x, y, w, h, label, extra) {
    return '<g>' + (extra || '') + '<rect class="ft-item" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
      '" rx="5"/><text class="ft-label" x="' + (x + 8) + '" y="' + (y + h / 2 + 4) + '">' + label + '</text></g>';
  }
  /* Thumb, index and middle finger start apart, close together, then the whole group carries the content. */
  function grip(cx, cy, carry, content) {
    var kt = [0, 0.2, 0.75, 0.9, 1];
    var pts = [
      { x: cx - 26, y: cy + 4, dx: 26, dy: -5.3 },
      { x: cx, y: cy - 8, dx: 0, dy: 6.7 },
      { x: cx + 26, y: cy + 4, dx: -26, dy: -5.3 }
    ];
    var tips = pts.map(function (p) {
      var v = '0 0;' + p.dx + ' ' + p.dy + ';' + p.dx + ' ' + p.dy + ';0 0;0 0';
      return '<g>' + tr('translate', v, kt) + '<circle class="m-hot" cx="' + p.x + '" cy="' + p.y + '" r="5"/></g>';
    }).join('');
    return '<g>' + (carry ? tr('translate', carry.v, carry.kt) : '') + content + tips + '</g>';
  }

  var SLIDES = [
    {
      kicker: 'STEP 1 OF 4', title: 'SELECT',
      cap: 'Touch your thumb and index finger together. Hold briefly to select a button or icon.',
      svg: function () {
        var kt = [0, 0.4, 0.8, 1];
        return '<text class="ft-label" x="8" y="14">PINCH = SELECT</text>' +
          '<rect class="ft-target" x="150" y="96" width="70" height="30" rx="6">' + an('stroke-width', '1.2;3.5;3.5;1.2', kt) + '</rect>' +
          '<text class="ft-label" x="166" y="115">BUTTON</text>' +
          '<circle class="ft-ring" cx="80" cy="150" r="14">' + an('opacity', '0;1;1;0', kt) + '</circle>' +
          dot(80, 150, 'THUMB', -18, 22) +
          dot(150, 60, 'INDEX', 10, 4, tr('translate', '0 0;-70 90;-70 90;0 0', [0, 0.35, 0.8, 1]));
      }
    },
    {
      kicker: 'STEP 2 OF 4', title: 'GRAB & MOVE',
      cap: 'Touch your thumb, index, and middle finger together to grab an item. Move it, then let go to drop it.',
      svg: function () {
        var kt = [0, 0.25, 0.7, 0.9, 1];
        var carry = { v: '0 0;0 0;90 -30;90 -30;0 0', kt: kt };
        return '<text class="ft-label" x="8" y="14">THREE FINGERS = GRAB</text>' +
          grip(100, 130, carry, tile(72, 108, 56, 26, 'FILE'));
      }
    },
    {
      kicker: 'STEP 3 OF 4', title: 'ZOOM WITH TWO HANDS',
      cap: 'Hold both hands open in front of the camera. Move them apart to zoom in, or bring them closer to zoom out.',
      svg: function () {
        var kt = [0, 0.4, 0.8, 1];
        return '<text class="ft-label" x="8" y="14">TWO HANDS = ZOOM</text>' +
          '<rect class="ft-target" x="70" y="70" width="100" height="100" rx="6">' +
          an('x', '70;50;50;70', kt) + an('y', '70;50;50;70', kt) +
          an('width', '100;140;140;100', kt) + an('height', '100;140;140;100', kt) + '</rect>' +
          '<text class="ft-label" x="84" y="124">PAGE</text>' +
          dot(80, 120, null, 0, 0, tr('translate', '0 0;-30 0;-30 0;0 0', kt)) +
          dot(160, 120, null, 0, 0, tr('translate', '0 0;30 0;30 0;0 0', kt)) +
          '<text class="ft-label" x="120" y="228" text-anchor="middle">ZOOM IN / OUT</text>';
      }
    },
    {
      kicker: 'STEP 4 OF 4', title: 'MOVE A FILE TO A FOLDER',
      cap: 'Grab a file with three fingers, carry it to a folder, and let go. Two hands can move two files to two folders at once.',
      svg: function () {
        var kt = [0, 0.25, 0.6, 0.9, 1];
        var carry = { v: '0 0;0 0;132 -28;132 -28;132 -28', kt: kt };
        var fade = '<animate attributeName="opacity" values="1;1;1;1;0" keyTimes="' + kt.join(';') + '" dur="' + DUR + 's" repeatCount="indefinite"/>';
        return '<text class="ft-label" x="8" y="14">GRAB → DROP</text>' +
          '<rect class="ft-folder" x="160" y="60" width="60" height="70" rx="6">' +
          an('stroke-width', '1.2;1.2;3.5;3.5;1.2', kt) + '</rect>' +
          '<text class="ft-label" x="166" y="52">FOLDER</text>' +
          grip(58, 130, carry, tile(30, 108, 56, 26, 'FILE', fade));
      }
    }
  ];

  function ensureStyle() {
    if (document.getElementById('ft-style')) return;
    var s = document.createElement('style');
    s.id = 'ft-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function seen() {
    try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  function setSeen(v) {
    try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {}
  }

  function build() {
    if (overlay) return;
    ensureStyle();
    overlay = document.createElement('div');
    overlay.id = 'ft-overlay';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML =
      '<div id="ft-card">' +
      '<div id="ft-kicker"></div>' +
      '<div id="ft-title"></div>' +
      '<div id="ft-stage"></div>' +
      '<div id="ft-cap"></div>' +
      '<div id="ft-dots"></div>' +
      '<div class="ft-row">' +
      '<button type="button" id="ft-prev">BACK</button>' +
      '<button type="button" id="ft-next">NEXT</button>' +
      '<button type="button" id="ft-go" class="primary">START TRACKING</button>' +
      '</div>' +
      '<div class="ft-row" style="margin-top:6px"><button type="button" id="ft-skip">CANCEL</button></div>' +
      '<label id="ft-dont"><input type="checkbox" id="ft-dont-box"> Do not show again</label>' +
      '</div>';
    document.body.appendChild(overlay);
    stageEl = overlay.querySelector('#ft-stage');
    titleEl = overlay.querySelector('#ft-title');
    capEl = overlay.querySelector('#ft-cap');
    dots = overlay.querySelector('#ft-dots');
    prevBtn = overlay.querySelector('#ft-prev');
    nextBtn = overlay.querySelector('#ft-next');
    dontShow = overlay.querySelector('#ft-dont-box');
    overlay.querySelector('#ft-go').onclick = function () { finish(true); };
    overlay.querySelector('#ft-skip').onclick = function () { finish(false); };
    prevBtn.onclick = function () { go(idx - 1); };
    nextBtn.onclick = function () { go(idx + 1); };
    for (var i = 0; i < SLIDES.length; i++) dots.appendChild(document.createElement('i'));
  }

  function render() {
    var s = SLIDES[idx];
    overlay.querySelector('#ft-kicker').textContent = s.kicker;
    titleEl.textContent = s.title;
    stageEl.innerHTML = '<svg viewBox="0 0 240 240" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + s.svg() + '</svg>';
    var svg = stageEl.firstChild;
    try {
      if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches && svg.pauseAnimations) {
        svg.pauseAnimations();
        svg.setCurrentTime(DUR * 0.45);
      }
    } catch (e) {}
    capEl.textContent = s.cap;
    var d = dots.children;
    for (var i = 0; i < d.length; i++) d[i].classList.toggle('on', i === idx);
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx === SLIDES.length - 1;
    nextBtn.style.display = idx === SLIDES.length - 1 ? 'none' : '';
    overlay.querySelector('#ft-go').style.display = idx === SLIDES.length - 1 ? '' : 'none';
  }

  function go(n) {
    if (n < 0 || n >= SLIDES.length) return;
    idx = n;
    render();
  }

  function finish(startNow) {
    if (!overlay) return;
    overlay.hidden = true;
    if (dontShow && dontShow.checked) setSeen(true);
    var cb = onStart;
    onStart = null;
    if (startNow && cb) cb();
  }

  function show(cb) {
    build();
    onStart = cb || null;
    idx = 0;
    dontShow.checked = false;
    render();
    overlay.hidden = false;
    var g = overlay.querySelector('#ft-go');
    if (g) g.focus();
  }

  function addReplay() {
    var acts = document.querySelector('#hand-control-head .hc-actions');
    if (!acts || document.getElementById('ft-replay')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'ft-replay';
    b.title = 'Show the finger control tutorial';
    b.textContent = 'HOW?';
    b.onclick = function () { show(null); };
    acts.insertBefore(b, acts.firstChild);
  }

  window.JarvisTutorial = {
    show: show,
    seen: seen,
    reset: function () { setSeen(false); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addReplay);
  else addReplay();
})();

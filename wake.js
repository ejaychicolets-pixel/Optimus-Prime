/* Optimus Prime wake-up sequence: a boot overlay with spinning rings, a clock, and status lines.
   window.JarvisWake.play(onDone)  runs the sequence once; onDone is called when it finishes. */
(function () {
  if (window.JarvisWake) return;

  var CSS =
    '#wake-ov{position:fixed;inset:0;z-index:10060;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 42%,#06263a,#010308 72%);color:#cfeeff;font-family:ui-monospace,monospace;opacity:0;transition:opacity .6s;pointer-events:none}' +
    '#wake-ov.on{opacity:1}' +
    '#wake-svg{width:min(70vw,330px);height:min(70vw,330px);overflow:visible}' +
    '#wake-svg .w1{transform-origin:150px 150px;animation:wk-spin 2.2s linear infinite}' +
    '#wake-svg .w2{transform-origin:150px 150px;animation:wk-spin 3.6s linear infinite reverse}' +
    '#wake-svg .w3{transform-origin:150px 150px;animation:wk-spin 9s linear infinite}' +
    '@keyframes wk-spin{to{transform:rotate(360deg)}}' +
    '#wake-word{font-size:clamp(18px,4vw,26px);letter-spacing:.45em;margin-top:6px;color:#fff;text-shadow:0 0 14px #19c8ff}' +
    '#wake-clock{font-size:12px;letter-spacing:.2em;color:#6fe0ff;margin-top:8px}' +
    '#wake-log{margin-top:16px;min-height:80px;font-size:11px;color:#8fe6ff;letter-spacing:.08em;text-align:center;line-height:1.8}' +
    '#wake-log div{opacity:0;animation:wk-in .3s forwards}' +
    '#wake-log div.ok{color:#6bffd6}' +
    '@keyframes wk-in{to{opacity:1}}' +
    '@media (prefers-reduced-motion:reduce){#wake-svg *{animation:none!important}}';

  var LINES = [
    'INITIALIZING CORE',
    'LINKING SENSORS',
    'MEMORY ........ OK',
    'VOICE ......... READY',
    'SYSTEMS ONLINE'
  ];
  var DURATION = 3600;
  var ov = null, logEl = null, clockEl = null, timers = [], running = false;

  function build() {
    if (ov) return;
    var st = document.createElement('style');
    st.id = 'wake-style';
    st.textContent = CSS;
    document.head.appendChild(st);
    ov = document.createElement('div');
    ov.id = 'wake-ov';
    ov.setAttribute('aria-hidden', 'true');
    ov.innerHTML =
      '<svg id="wake-svg" viewBox="0 0 300 300" aria-hidden="true">' +
      '<defs><filter id="wk-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
      '<circle class="w3" cx="150" cy="150" r="140" fill="none" stroke="#2ad4ff" stroke-width="1" stroke-dasharray="2 9" opacity=".6"/>' +
      '<circle class="w1" cx="150" cy="150" r="112" fill="none" stroke="#2ad4ff" stroke-width="5" stroke-dasharray="70 18 130 24" stroke-linecap="round" filter="url(#wk-glow)"/>' +
      '<circle class="w2" cx="150" cy="150" r="94" fill="none" stroke="#6bffd6" stroke-width="3" stroke-dasharray="28 14 90 16 120 10" stroke-linecap="round" filter="url(#wk-glow)"/>' +
      '<circle cx="150" cy="150" r="70" fill="rgba(42,212,255,.08)" stroke="#2ad4ff" stroke-width="2" filter="url(#wk-glow)"/>' +
      '</svg>' +
      '<div id="wake-word">Optimus Prime</div>' +
      '<div id="wake-clock"></div>' +
      '<div id="wake-log"></div>';
    document.body.appendChild(ov);
    logEl = ov.querySelector('#wake-log');
    clockEl = ov.querySelector('#wake-clock');
  }

  function tick() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    clockEl.textContent = p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function clearTimers() {
    timers.forEach(function (t) { clearTimeout(t); clearInterval(t); });
    timers = [];
  }

  function play(onDone) {
    if (running) return;
    build();
    running = true;
    try { if (window.AISFX) window.AISFX.play('wake'); } catch (e) {}
    logEl.innerHTML = '';
    tick();
    timers.push(setInterval(tick, 250));
    ov.classList.remove('off');
    void ov.offsetWidth;
    ov.classList.add('on');
    LINES.forEach(function (text, i) {
      timers.push(setTimeout(function () {
        var row = document.createElement('div');
        row.textContent = text;
        if (i === LINES.length - 1) row.className = 'ok';
        logEl.appendChild(row);
      }, 350 + i * 480));
    });
    timers.push(setTimeout(function () {
      ov.classList.remove('on');
      timers.push(setTimeout(function () {
        clearTimers();
        running = false;
        if (typeof onDone === 'function') onDone();
      }, 650));
    }, DURATION));
  }

  window.JarvisWake = { play: play, isPlaying: function () { return running; } };
})();

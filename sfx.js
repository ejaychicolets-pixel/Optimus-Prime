/* Optimus Prime sound effects.
   window.AISFX.play(name)      plays one effect. Returns true if it started.
   window.AISFX.thinkStart()    starts the "processing" sound (after a short delay, so instant answers stay silent).
   window.AISFX.thinkStop()     fades it out.
   window.AISFX.reply(text, ic) picks the right sound for an AI reply (notification, or confirmation for saved items).
   window.AISFX.hold(name, ms)  ignores one sound for a moment.
   window.AISFX.enabled() / enable(true|false)   the Settings switch, remembered on this device.

   Effects and where they are used:
     wake      "wake up" boot sequence, optical finger tracking starting
     confirm   microphone starts listening, ALLOW on a permission notice, note / task / reminder saved
     notify    the AI answers, a reminder is due
     thinking  the AI is processing your request
     close     settings or panels close, microphone stopped by you, DENY / STOP / REVOKE, finger tracking off */
(function () {
  if (window.AISFX) return;

  var FILES = {
    wake: "sounds/sfx-wake.wav",
    confirm: "sounds/sfx-confirm.wav",
    notify: "sounds/sfx-notify.wav",
    thinking: "sounds/sfx-thinking.wav",
    close: "sounds/sfx-close.wav"
  };
  var VOL = { wake: 0.8, confirm: 0.7, notify: 0.75, thinking: 0.4, close: 0.6 };
  var MIN_GAP = 150;          // ms, the same effect never stacks on itself
  var THINK_DELAY = 400;      // ms before the processing sound starts
  var THINK_MAX = 7000;       // ms, then it stops by itself
  var KEY = "aa_sfx";

  var ctx = null, bufs = {}, pending = {}, last = {}, held = {};
  var on = true, thinkTimer = 0, thinkCap = 0, thinkSrc = null;

  try { on = localStorage.getItem(KEY) !== "off"; } catch (e) {}

  function getCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; }
    return ctx;
  }

  function decode(c, data) {
    return new Promise(function (res, rej) {
      var p = c.decodeAudioData(data, res, rej);
      if (p && p.then) p.then(res, rej);
    });
  }

  function load(name) {
    if (bufs[name]) return Promise.resolve(bufs[name]);
    if (pending[name]) return pending[name];
    var c = getCtx();
    if (!c || !window.fetch) return Promise.resolve(null);
    pending[name] = fetch(FILES[name])
      .then(function (r) { if (!r.ok) throw new Error("sfx " + r.status); return r.arrayBuffer(); })
      .then(function (d) { return decode(c, d); })
      .then(function (b) { bufs[name] = b; return b; })
      .catch(function () { delete pending[name]; return null; });
    return pending[name];
  }

  function preload() { Object.keys(FILES).forEach(load); }

  /* Browsers only allow sound after a tap or key press, so the first one unlocks it. */
  function unlock() {
    var c = getCtx();
    if (c && c.state === "suspended") { try { c.resume(); } catch (e) {} }
    preload();
  }
  ["pointerdown", "touchstart", "keydown", "click"].forEach(function (ev) {
    window.addEventListener(ev, unlock, { capture: true, passive: true });
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", preload);
  else preload();

  function ready() {
    var c = getCtx();
    if (!c) return null;
    if (c.state === "suspended") { try { c.resume(); } catch (e) {} }
    return c.state === "running" ? c : null;
  }

  function play(name) {
    if (!on || !FILES[name]) return false;
    var now = Date.now();
    if (held[name] && now < held[name]) return false;
    if (last[name] && now - last[name] < MIN_GAP) return false;
    var c = ready(), b = bufs[name];
    if (!c || !b) { if (!b) load(name); return false; }
    last[name] = now;
    try {
      var s = c.createBufferSource(), g = c.createGain();
      s.buffer = b; g.gain.value = VOL[name] || 0.7;
      s.connect(g); g.connect(c.destination); s.start();
    } catch (e) { return false; }
    return true;
  }

  function thinkStop() {
    clearTimeout(thinkTimer); clearTimeout(thinkCap); thinkTimer = thinkCap = 0;
    if (!thinkSrc) return;
    var s = thinkSrc, c = ctx; thinkSrc = null;
    try {
      var t = c.currentTime;
      s.g.gain.cancelScheduledValues(t);
      s.g.gain.setValueAtTime(s.g.gain.value, t);
      s.g.gain.linearRampToValueAtTime(0.0001, t + 0.18);
      s.src.stop(t + 0.2);
    } catch (e) { try { s.src.stop(); } catch (e2) {} }
  }

  function thinkStart() {
    thinkStop();
    if (!on) return;
    thinkTimer = setTimeout(function () {
      thinkTimer = 0;
      var c = ready(), b = bufs.thinking;
      if (!c || !b) return;
      try {
        var src = c.createBufferSource(), g = c.createGain();
        src.buffer = b; src.loop = true;
        g.gain.setValueAtTime(0.0001, c.currentTime);
        g.gain.linearRampToValueAtTime(VOL.thinking, c.currentTime + 0.08);
        src.connect(g); g.connect(c.destination); src.start();
        thinkSrc = { src: src, g: g };
        thinkCap = setTimeout(thinkStop, THINK_MAX);
      } catch (e) {}
    }, THINK_DELAY);
  }

  var SAVED = /^(saved your note|added to your tasks|got it\.|reminder set|okay, i.ve forgotten|cleared \d|snoozed)/i;

  function reply(t, ic) {
    thinkStop();
    if (!on) return;
    if (ic === "alarm" || ic === "x" || ic === "mic") return;     // reminders ring on their own, errors stay quiet, mic has its own cue
    t = String(t || "");
    if (/^at your service/i.test(t)) return;                       // the wake-up sequence plays its own sound
    play(SAVED.test(t.replace(/[’‘]/g, "'")) ? "confirm" : "notify");
  }

  window.AISFX = {
    play: play,
    thinkStart: thinkStart,
    thinkStop: thinkStop,
    reply: reply,
    hold: function (name, ms) { held[name] = Date.now() + (ms || 1000); },
    enabled: function () { return on; },
    enable: function (v) {
      on = !!v;
      try { localStorage.setItem(KEY, on ? "on" : "off"); } catch (e) {}
      if (!on) thinkStop();
    }
  };
})();

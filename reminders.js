/* Optimus Prime reminders: say or type "remind me to call mom tomorrow at 5:30 pm" and the AI speaks up at that exact time.
   Reminders are saved on this device (localStorage), survive a reload, and anything missed while the app was closed is announced on the next open.
   window.JarvisReminders.route(text, lower)  -> reply string, or null when the text is not a reminder request
   window.JarvisReminders.add(text, dueMs, repeat) / list() / remove(id) / open()
   The page may provide window.AA_HOOKS = { announce(text), addTask(text) }. */
(function () {
  "use strict";
  var root = typeof window !== "undefined" ? window : globalThis;
  var KEY = "jarvis_reminders_v1";
  var HAS_DOM = typeof document !== "undefined";

  var MONTHS = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11 };
  var MONTH_RE = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
  var DAYS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5 };
  var DAY_RE = "sunday|monday|tuesday|wednesday|thursday|friday|saturday|mon|tues?|wed|thu(?:rs?)?|fri";
  var NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, sixty: 60, "half an": 0.5 };
  var MER = "(a\\.?\\s?m\\.?|p\\.?\\s?m\\.?)";
  var PART_HOUR = { morning: 8, afternoon: 15, evening: 18, night: 20 };

  /* ---------- parsing ---------- */
  function mer(s) { return s ? (/^p/i.test(s) ? "pm" : "am") : null; }

  function parseWhen(input, nowDate) {
    var now = nowDate ? new Date(nowDate) : new Date();
    var rest = " " + String(input || "") + " ";
    function cut(re) {
      var r = re.exec(rest);
      if (r) rest = rest.slice(0, r.index) + " " + rest.slice(r.index + r[0].length);
      return r;
    }
    var m, rep = null, part = null, day = null, t = null, hadDate = false;
    var today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    /* repeating */
    if ((m = cut(/\bevery\s*(day|morning|evening|night|weekday|week|month|hour|sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i))) {
      var k = m[1].toLowerCase();
      if (k === "day") rep = { k: "daily" };
      else if (k === "morning" || k === "evening" || k === "night") { rep = { k: "daily" }; part = k; }
      else if (k === "weekday") rep = { k: "weekdays" };
      else if (k === "week") rep = { k: "weekly", day: now.getDay() };
      else if (k === "month") rep = { k: "monthly" };
      else if (k === "hour") rep = { k: "hourly" };
      else rep = { k: "weekly", day: { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }[k] };
    } else if ((m = cut(/\b(daily|everyday|weekly|monthly|hourly)\b/i))) {
      var kk = m[1].toLowerCase();
      rep = { k: kk === "everyday" ? "daily" : kk === "weekly" ? "weekly" : kk === "monthly" ? "monthly" : kk === "hourly" ? "hourly" : "daily" };
      if (rep.k === "weekly") rep.day = now.getDay();
    }

    /* relative: in 10 minutes */
    var rel = cut(new RegExp("\\bin\\s+(?:about\\s+)?(half an|an?|\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty five|forty|sixty)\\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?)\\b(\\s+and\\s+a\\s+half)?", "i"));
    if (rel) {
      var n = /^\d/.test(rel[1]) ? parseFloat(rel[1]) : NUMW[rel[1].toLowerCase()];
      if (rel[3]) n += 0.5;
      var u = rel[2].toLowerCase().charAt(0), unit = rel[2].toLowerCase().slice(0, 3);
      var ms = unit === "sec" ? 1000 : unit === "min" ? 60000 : (u === "h") ? 3600000 : (u === "d") ? 86400000 : 604800000;
      if (n > 0 && isFinite(n)) {
        return { found: true, due: now.getTime() + Math.round(n * ms), rep: rep, rel: true, rest: rest };
      }
    }

    /* explicit dates */
    if ((m = cut(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/))) { day = { y: +m[1], mo: +m[2] - 1, d: +m[3] }; hadDate = true; }
    else if ((m = cut(new RegExp("\\b(?:on\\s+)?(?:the\\s+)?(" + MONTH_RE + ")\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?\\b", "i")))) {
      day = { y: m[3] ? +m[3] : null, mo: MONTHS[m[1].toLowerCase()], d: +m[2] }; hadDate = true;
    } else if ((m = cut(new RegExp("\\b(?:on\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(" + MONTH_RE + ")\\.?(?:\\s*,?\\s*(\\d{4}))?\\b", "i")))) {
      day = { y: m[3] ? +m[3] : null, mo: MONTHS[m[2].toLowerCase()], d: +m[1] }; hadDate = true;
    } else if ((m = cut(/\b(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b/i))) {
      var dom = +m[1], cy = today0.getFullYear(), cm = today0.getMonth();
      var cand = new Date(cy, cm, dom);
      if (cand.getMonth() !== cm || cand < today0) { cm += 1; cand = new Date(cy, cm, dom); while (cand.getDate() !== dom) { cm += 1; cand = new Date(cy, cm, dom); } }
      day = { y: cand.getFullYear(), mo: cand.getMonth(), d: cand.getDate() }; hadDate = true;
    } else if ((m = cut(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
      var a = +m[1], b = +m[2], yy = m[3] ? (+m[3] < 100 ? 2000 + (+m[3]) : +m[3]) : null;
      day = a > 12 ? { y: yy, mo: b - 1, d: a } : { y: yy, mo: a - 1, d: b }; hadDate = true;
    } else if ((m = cut(/\b(day after tomorrow|tomorrow|tomorow|tmrw|today|tonight)\b/i))) {
      var w = m[1].toLowerCase();
      day = { off: w === "day after tomorrow" ? 2 : /^(tomorrow|tomorow|tmrw)$/.test(w) ? 1 : 0 };
      if (w === "tonight") part = "night";
      hadDate = true;
    } else if ((m = cut(/\bnext\s+week\b/i))) { day = { off: 7 }; hadDate = true; }
    else if ((m = cut(new RegExp("\\b(?:(next|this|coming)\\s+)?(?:on\\s+)?(" + DAY_RE + ")\\b", "i")))) {
      day = { wd: DAYS[m[2].toLowerCase()], next: /^next$/i.test(m[1] || "") }; hadDate = true;
    }
    if (rep && rep.k === "weekly" && day && day.wd != null) rep.day = day.wd;

    /* time of day */
    var tm;
    if ((tm = cut(/\b(?:at\s+)?(noon|midday|midnight)\b/i))) {
      t = { h: /midnight/i.test(tm[1]) ? 0 : 12, mn: 0, mer: "24" };
    } else if ((tm = cut(new RegExp("(?:\\b(?:at|by|around)\\s*|@\\s*)?\\b(\\d{1,2}):(\\d{2})\\s*" + MER + "?(?![a-z\\d])", "i")))) {
      t = { h: +tm[1], mn: +tm[2], mer: mer(tm[3]) };
    } else if ((tm = cut(new RegExp("(?:\\b(?:at|by|around)\\s*)?\\b(\\d{1,2})\\.(\\d{2})\\s*" + MER + "(?![a-z])", "i")))) {
      t = { h: +tm[1], mn: +tm[2], mer: mer(tm[3]) };
    } else if ((tm = cut(new RegExp("(?:\\b(?:at|by|around)\\s*)?\\b(\\d{1,2})\\s*" + MER + "(?![a-z])", "i")))) {
      t = { h: +tm[1], mn: 0, mer: mer(tm[2]) };
    } else if ((tm = cut(/\bat\s+([01]?\d|2[0-3])([0-5]\d)\b(?!\s*(?:st|nd|rd|th))/i))) {
      t = { h: +tm[1], mn: +tm[2], mer: null };
    } else if ((tm = cut(/\b(\d{1,2})\s*o['’]?clock\b/i))) {
      t = { h: +tm[1], mn: 0, mer: null };
    } else if ((tm = cut(/\bat\s+(\d{1,2})(?![\d:.])(?!\s*(?:st|nd|rd|th|%|minutes?|mins?|hours?|days?|weeks?))/i))) {
      t = { h: +tm[1], mn: 0, mer: null };
    }
    if ((m = cut(/\b(?:in\s+the\s+|this\s+|at\s+)?(morning|afternoon|evening|night)\b/i))) { part = m[1].toLowerCase(); }

    if (!t && !hadDate && !part && !rep) return { found: false, rest: rest };
    if (t && (t.h > 24 || t.mn > 59 || (t.mer && t.mer !== "24" && (t.h < 1 || t.h > 12)))) {
      if (t.mer && t.mer !== "24" && t.h > 12 && t.h <= 23) t.mer = null; else return { found: false, rest: rest, error: "time" };
    }

    var defaulted = false, h, mn, amb = false;
    if (t) {
      h = t.h; mn = t.mn;
      if (t.mer === "pm") { if (h < 12) h += 12; }
      else if (t.mer === "am") { if (h === 12) h = 0; }
      else if (t.mer === "24") { /* noon or midnight */ }
      else if (h >= 13) { /* 24-hour clock */ }
      else if (h === 0) { /* midnight */ }
      else if (part === "morning") { if (h === 12) h = 0; }
      else if (part === "afternoon" || part === "evening" || part === "night") { if (h < 12) h += 12; }
      else amb = true;
    } else {
      h = PART_HOUR[part] != null ? PART_HOUR[part] : 9; mn = 0;
      if (PART_HOUR[part] == null) defaulted = true;
    }

    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var dayDate = null;
    if (day) {
      if (day.off != null) dayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + day.off);
      else if (day.wd != null) {
        var diff = (day.wd - today.getDay() + 7) % 7;
        if (diff === 0 && day.next) diff = 7;
        dayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diff);
      } else {
        var yr = day.y != null ? day.y : today.getFullYear();
        dayDate = new Date(yr, day.mo, day.d);
        if (dayDate.getMonth() !== day.mo || dayDate.getDate() !== day.d) return { found: false, rest: rest, error: "date" };
        if (day.y == null && dayDate < today) dayDate = new Date(yr + 1, day.mo, day.d);
      }
    }

    function at(base, hh) { return new Date(base.getFullYear(), base.getMonth(), base.getDate(), hh, mn, 0, 0); }
    var due;
    if (amb) {
      var h12 = h % 12;
      if (dayDate) {
        due = at(dayDate, h12 >= 1 && h12 <= 6 ? h12 + 12 : (h === 12 ? 12 : h12));
        if (h === 12) due = at(dayDate, 12);
      } else {
        var c1 = at(today, h12), c2 = at(today, h12 + 12);
        if (c1.getTime() > now.getTime()) due = c1;
        else if (c2.getTime() > now.getTime()) due = c2;
        else {
          var tmr = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
          due = at(tmr, h === 12 ? 12 : (h12 >= 1 && h12 <= 6 ? h12 + 12 : h12));
        }
      }
    } else {
      due = at(dayDate || today, h);
      if (due.getTime() <= now.getTime()) {
        if (rep) { due = new Date(nextRepeat(due.getTime(), rep, now.getTime())); }
        else if (!dayDate || (day && day.off === 0 && !t && !part)) {
          due = at(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1), h);
        } else if (day && day.wd != null) {
          due = at(new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate() + 7), h);
        } else {
          return { found: false, rest: rest, error: "past" };
        }
      }
    }
    if (rep && rep.k === "weekdays") { while (due.getDay() === 0 || due.getDay() === 6) due = new Date(due.getTime() + 86400000); }
    if (rep && rep.k === "weekly" && rep.day != null && !dayDate) {
      var dd = (rep.day - due.getDay() + 7) % 7; if (dd) due = new Date(due.getTime() + dd * 86400000);
    }
    return { found: true, due: due.getTime(), rep: rep, defaulted: defaulted, rest: rest };
  }

  function nextRepeat(due, rep, from) {
    var d = new Date(due), guard = 0;
    do {
      if (rep.k === "hourly") d = new Date(d.getTime() + 3600000);
      else if (rep.k === "daily") d.setDate(d.getDate() + 1);
      else if (rep.k === "weekdays") { do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6); }
      else if (rep.k === "weekly") d.setDate(d.getDate() + 7);
      else if (rep.k === "monthly") d.setMonth(d.getMonth() + 1);
      else return from + 86400000;
    } while (d.getTime() <= from && ++guard < 5000);
    return d.getTime();
  }

  var LEAD = "(?:remind\\s+(?:me|us)|set\\s+(?:a\\s+|an\\s+|my\\s+)?(?:reminder|alarm)|(?:add|create|make|new|schedule)\\s+(?:a\\s+|an\\s+)?(?:new\\s+)?(?:reminder|alarm|task|to-?do)|reminder|alert\\s+me|notify\\s+me|tell\\s+me|let\\s+me\\s+know|wake\\s+me(?:\\s+up)?|don['’]?t\\s+let\\s+me\\s+forget|schedule)";
  var REMINDER_INTENT = new RegExp("^(?:please\\s+)?(?:hey\\s+)?(?:optimus(?:\\s+prime)?[\\s,]+)?(?:remind\\s+(?:me|us)|set\\s+(?:a\\s+|an\\s+|my\\s+)?(?:reminder|alarm)|(?:add|create|make|new|schedule)\\s+(?:a\\s+|an\\s+)?(?:new\\s+)?(?:reminder|alarm)|reminder\\b|alert\\s+me|notify\\s+me|tell\\s+me\\s+to|let\\s+me\\s+know\\s+to|wake\\s+me|don['’]?t\\s+let\\s+me\\s+forget|schedule\\b)", "i");
  var TASK_INTENT = /^(?:please\s+)?(?:(?:add|new|create)\s+(?:a\s+)?(?:task|to-?do))\b/i;

  function cleanTask(rest) {
    var s = String(rest || "").replace(/\s+/g, " ").trim();
    s = s.replace(/^(?:please\s+)?(?:hey\s+)?(?:optimus(?:\s+prime)?[\s,]+)?/i, "");
    s = s.replace(new RegExp("^" + LEAD + "\\b[\\s:,\\-]*", "i"), "");
    s = s.replace(/^(?:(?:to|about|that|for|of|on|at)\b[\s,]*)+/i, "");
    s = s.replace(/(?:[\s,]+(?:at|on|by|for|to|the|around|and|then))+$/i, "");
    s = s.replace(/^[\s,.;:\-]+/, "").replace(/[\s,.;:\-]+$/, "");
    return s;
  }
  function speakable(t) {
    return String(t || "").replace(/\bI['’]m\b/g, "you're").replace(/\bI['’]ll\b/g, "you'll").replace(/\bI['’]ve\b/g, "you've").replace(/\bI['’]d\b/g, "you'd")
      .replace(/\bI\b/g, "you").replace(/\bmyself\b/gi, "yourself").replace(/\bmy\b/gi, "your").replace(/\bme\b/gi, "you").replace(/\bmine\b/gi, "yours");
  }
  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function parseReminder(text, nowDate) {
    var t = String(text || "").trim();
    if (!t) return null;
    var isRem = REMINDER_INTENT.test(t), isTask = TASK_INTENT.test(t);
    if (!isRem && !isTask) return null;
    var w = parseWhen(t, nowDate);
    var task = cleanTask(w.rest);
    if (/^wake\s+me/i.test(t) && !task) task = "wake up";
    if (!w.found) {
      if (w.error) return { error: w.error, text: task, isTask: isTask };
      if (isTask) return null;                     /* "add task buy milk" is an ordinary task */
      return { noTime: true, text: task };
    }
    return { due: w.due, rep: w.rep, defaulted: w.defaulted, rel: w.rel, text: task, isTask: isTask };
  }

  /* ---------- formatting ---------- */
  function clock(d) {
    var h = d.getHours(), mn = d.getMinutes(), ap = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return h + ":" + (mn < 10 ? "0" : "") + mn + " " + ap;
  }
  var MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function fmtWhen(ms, nowMs) {
    var d = new Date(ms), now = new Date(nowMs || Date.now());
    var a = new Date(d.getFullYear(), d.getMonth(), d.getDate()), b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diff = Math.round((a - b) / 86400000), c = clock(d);
    if (diff === 0) return "today at " + c;
    if (diff === 1) return "tomorrow at " + c;
    if (diff > 1 && diff < 7) return DN[d.getDay()] + " at " + c;
    return MN[d.getMonth()] + " " + d.getDate() + (d.getFullYear() !== now.getFullYear() ? ", " + d.getFullYear() : "") + " at " + c;
  }
  function fmtRep(rep, ms) {
    if (!rep) return "";
    var c = clock(new Date(ms));
    return { hourly: "every hour", daily: "every day at " + c, weekdays: "every weekday at " + c, weekly: "every " + DN[rep.day != null ? rep.day : new Date(ms).getDay()] + " at " + c, monthly: "every month on the " + new Date(ms).getDate() + " at " + c }[rep.k] || "";
  }

  /* ---------- storage ---------- */
  var list = [], pending = null, active = null, timer = null;
  function load() { try { var s = JSON.parse(localStorage.getItem(KEY) || "[]"); list = Array.isArray(s) ? s : []; } catch (e) { list = []; } }
  function save() {
    var cutoff = Date.now() - 7 * 86400000;
    list = list.filter(function (r) { return !r.fired || (r.firedAt || 0) > cutoff; });
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
    refreshUi(); arm();
  }
  function newId() { return "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function upcoming() { return list.filter(function (r) { return !r.fired; }).sort(function (a, b) { return a.due - b.due; }); }

  function add(text, due, rep) {
    var r = { id: newId(), text: String(text || "").trim() || "your reminder", due: due, rep: rep || null, created: Date.now(), fired: false };
    list.push(r); save(); return r;
  }
  function remove(id) { list = list.filter(function (r) { return r.id !== id; }); save(); }

  /* ---------- alerts ---------- */
  function chime() {
    try {
      if (root.AISFX && root.AISFX.play("notify")) { setTimeout(function () { root.AISFX.play("notify"); }, 700); return; }
    } catch (e) {}
    try {
      var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
      var c = new AC();
      [880, 1175, 880].forEach(function (f, i) {
        var o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.22;
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.22);
      });
      setTimeout(function () { try { c.close(); } catch (e) {} }, 1300);
    } catch (e) {}
  }
  function notify(title, body) {
    try {
      if (!HAS_DOM || !("Notification" in root) || Notification.permission !== "granted") return;
      var opts = { body: body, icon: "icon-192.png", badge: "icon-192.png", tag: "rm-" + Date.now(), requireInteraction: true, vibrate: [300, 100, 300] };
      if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(function (reg) { reg.showNotification(title, opts); }).catch(function () { try { new Notification(title, opts); } catch (e) {} });
      else new Notification(title, opts);
    } catch (e) {}
  }
  function say(msg) {
    var h = root.AA_HOOKS && root.AA_HOOKS.announce;
    if (h) { try { h(msg); return; } catch (e) {} }
    try { var u = new SpeechSynthesisUtterance(msg); speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
  }
  function fire(items, late) {
    var now = new Date(), msg;
    if (late) {
      msg = "While I was away you had " + (items.length > 1 ? items.length + " reminders: " : "a reminder: ") + items.map(function (r) { return speakable(r.text); }).join("; ") + ".";
    } else {
      msg = "Reminder. " + items.map(function (r) { return capFirst(speakable(r.text)); }).join(". Also, ") + ". It is " + clock(now) + ".";
    }
    active = { ids: items.map(function (r) { return r.id; }), items: items.map(function (r) { return { text: r.text }; }), at: Date.now() };
    try { if (navigator.vibrate) navigator.vibrate([300, 100, 300, 100, 300]); } catch (e) {}
    chime();
    notify("Optimus Prime reminder", items.map(function (r) { return r.text; }).join("\n"));
    showBanner(items);
    setTimeout(function () { say(msg); }, 750);
  }

  /* ---------- scheduler ---------- */
  function tick() {
    var now = Date.now(), due = list.filter(function (r) { return !r.fired && r.due <= now; });
    if (!due.length) return;
    due.forEach(function (r) {
      if (r.rep) {
        var spawn = { id: newId(), text: r.text, due: nextRepeat(r.due, r.rep, now), rep: r.rep, created: r.created, fired: false };
        r.fired = true; r.firedAt = now; r.rep = null; list.push(spawn);
      } else { r.fired = true; r.firedAt = now; }
    });
    save();
    var late = due.filter(function (r) { return now - r.due > 90000; });
    var onTime = due.filter(function (r) { return now - r.due <= 90000; });
    if (onTime.length) fire(onTime, false);
    if (late.length) setTimeout(function () { fire(late, true); }, onTime.length ? 9000 : 0);
  }
  function arm() {
    clearTimeout(timer);
    var n = upcoming()[0]; if (!n) return;
    timer = setTimeout(function () { tick(); arm(); }, Math.max(0, Math.min(n.due - Date.now(), 30000)));
  }

  function snooze(minutes) {
    if (!active) return false;
    var mins = minutes > 0 ? minutes : 10;
    active.items.forEach(function (it) { add(it.text, Date.now() + mins * 60000, null); });
    hideBanner(); active = null; return mins;
  }

  /* ---------- text commands ---------- */
  function created(text, p) {
    var when = p.rep ? fmtRep(p.rep, p.due) : fmtWhen(p.due);
    var sp = speakable(text);
    return "Reminder set for " + when + ": " + sp + "." + (p.rel ? "" : "") + (p.defaulted ? " I picked 9:00 AM because you didn’t give a time." : "");
  }
  function create(text, p) {
    if (!text && active && active.items[0]) text = active.items[0].text;
    add(text || "your reminder", p.due, p.rep);
    if (p.isTask && root.AA_HOOKS && root.AA_HOOKS.addTask && text) { try { root.AA_HOOKS.addTask(text); } catch (e) {} }
    return created(text || "your reminder", p);
  }

  function route(text, lower) {
    var low = String(lower || text || "").toLowerCase().replace(/[.!?]+$/, "").trim(), now = new Date(), m;

    if (pending) {
      if (Date.now() > pending.exp) pending = null;
      else {
        if (/^(?:cancel|never ?mind|forget it|no|nope)$/.test(low)) { pending = null; return "Okay, no reminder."; }
        var wp = parseWhen(text, now);
        if (wp.found) { var pd = pending; pending = null; return create(pd.text, wp); }
        pending = null;
      }
    }
    if (active && Date.now() - active.at < 600000) {
      if (/^(?:ok(?:ay)?|thanks|thank you|got it|done|dismiss|i did it|noted|alright|(?:stop|dismiss|silence) (?:the )?(?:reminder|alarm))$/.test(low)) { hideBanner(); active = null; return "Okay."; }
      m = low.match(/^snooze(?:\s+(?:it|the reminder))?(?:\s+(?:for\s+)?(\d+|five|ten|fifteen|thirty)\s*(?:min(?:ute)?s?)?)?$/);
      if (m) { var n = m[1] ? (isNaN(+m[1]) ? NUMW[m[1]] : +m[1]) : 10; snooze(n); return "Snoozed for " + n + " minutes."; }
    }
    if (/^(?:show|read|list|what(?:['’]s| are| is))(?:\s+(?:me|out|all|my|the|upcoming|any))*\s+(?:reminders?|alarms?)(?:\s+(?:do i have|i have|list))?$|^do i have any reminders$/.test(low)) {
      var up = upcoming();
      if (!up.length) return "You have no reminders. Say “remind me to call mom tomorrow at 5 pm”.";
      return "You have " + up.length + " reminder" + (up.length > 1 ? "s" : "") + ": " + up.slice(0, 6).map(function (r) { return speakable(r.text) + ", " + (r.rep ? fmtRep(r.rep, r.due) : fmtWhen(r.due)); }).join("; ") + ".";
    }
    m = low.match(/^(?:cancel|delete|remove|clear)\s+(?:all\s+)?(?:my\s+)?(?:the\s+)?(reminders?|alarms?)(?:\s+(?:about|for|to)\s+(.+))?$/);
    if (m) {
      var up2 = upcoming();
      if (m[2]) {
        var q = m[2].trim(), hit = up2.filter(function (r) { return r.text.toLowerCase().indexOf(q) >= 0 || speakable(r.text).toLowerCase().indexOf(q) >= 0; });
        if (!hit.length) return "I couldn’t find a reminder about that.";
        hit.forEach(function (r) { remove(r.id); });
        return "Cancelled " + hit.length + " reminder" + (hit.length > 1 ? "s" : "") + ".";
      }
      if (/s$/.test(m[1]) || /\ball\b/.test(low) || /^clear/.test(low)) {
        var c = up2.length; up2.forEach(function (r) { remove(r.id); });
        return c ? "Cleared " + c + " reminder" + (c > 1 ? "s" : "") + "." : "You have no reminders.";
      }
      return "Which one? Say “cancel reminder about …” or “clear all reminders”.";
    }

    var p = parseReminder(text, now);
    if (!p) return null;
    if (p.error === "past") return "That time has already passed. Tell me a time that is still ahead.";
    if (p.error) return "I couldn’t understand that date or time. Try “tomorrow at 5 pm” or “December 10 at 3:30 pm”.";
    if (p.noTime) {
      if (!p.text && !active) return "What should I remind you about, and when?";
      pending = { text: p.text, exp: Date.now() + 120000 };
      return "When should I remind you" + (p.text ? " to " + speakable(p.text) : "") + "? Say a time, like “at 5 pm” or “tomorrow at 8 am”.";
    }
    return create(p.text, p);
  }

  /* ---------- panel ---------- */
  var btn, ov, listEl, banner;
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function localInput(ms) { var d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); }

  function refreshUi() {
    if (!HAS_DOM) return;
    if (btn) { var n = upcoming().length; btn.textContent = "⏰ REMINDERS" + (n ? " (" + n + ")" : ""); btn.classList.toggle("on", n > 0); }
    if (ov && !ov.hidden) renderList();
  }
  function renderList() {
    listEl.textContent = "";
    var up = upcoming();
    if (!up.length) { listEl.appendChild(el("p", "rm-empty", "No reminders yet. Say “remind me to call mom tomorrow at 5 pm”.")); return; }
    up.forEach(function (r) {
      var row = el("div", "rm-row"), tx = el("div", "rm-tx");
      tx.appendChild(el("b", "", r.text));
      tx.appendChild(el("small", "", r.rep ? fmtRep(r.rep, r.due) : fmtWhen(r.due)));
      var x = el("button", "rm-x", "✕"); x.type = "button"; x.setAttribute("aria-label", "Delete reminder"); x.onclick = function () { remove(r.id); };
      row.appendChild(tx); row.appendChild(x); listEl.appendChild(row);
    });
  }
  function buildPanel() {
    if (ov) return;
    ov = el("div", "rm-ov"); ov.id = "rm-ov"; ov.hidden = true;
    var box = el("div", "rm-box"); box.setAttribute("data-lenis-prevent", ""); box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Reminders");
    var head = el("div", "rm-head"); head.appendChild(el("b", "", "REMINDERS"));
    var close = el("button", "rm-x", "✕"); close.type = "button"; close.setAttribute("aria-label", "Close"); close.onclick = function () { ov.hidden = true; };
    head.appendChild(close); box.appendChild(head);
    listEl = el("div", "rm-list"); box.appendChild(listEl);

    var form = el("div", "rm-form");
    var txt = el("input"); txt.type = "text"; txt.placeholder = "What should I remind you about?"; txt.maxLength = 200;
    var dt = el("input"); dt.type = "datetime-local";
    var rp = el("select"); [["", "Once"], ["daily", "Every day"], ["weekdays", "Every weekday"], ["weekly", "Every week"], ["monthly", "Every month"]].forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; rp.appendChild(op); });
    var go = el("button", "rm-go", "ADD REMINDER"); go.type = "button";
    var msg = el("p", "rm-msg"); msg.setAttribute("role", "status");
    go.onclick = function () {
      var t = txt.value.trim(), ms = dt.value ? new Date(dt.value).getTime() : NaN;
      if (!t) { msg.textContent = "Type what to remind you about."; return; }
      if (!isFinite(ms) || ms <= Date.now()) { msg.textContent = "Pick a date and time that is still ahead."; return; }
      var d = new Date(ms);
      add(t, ms, rp.value ? { k: rp.value, day: d.getDay() } : null);
      txt.value = ""; msg.textContent = "Saved. I’ll speak at " + fmtWhen(ms) + ".";
    };
    form.appendChild(txt); form.appendChild(dt); form.appendChild(rp); form.appendChild(go); form.appendChild(msg);
    box.appendChild(form);

    var tools = el("div", "rm-tools");
    var test = el("button", "", "TEST IN 5 SEC"); test.type = "button";
    test.onclick = function () { add("this is a test reminder", Date.now() + 5000, null); msg.textContent = "Test reminder will speak in 5 seconds."; };
    tools.appendChild(test);
    if ("Notification" in root && Notification.permission !== "granted") {
      var nb = el("button", "", "ALLOW ALERTS"); nb.type = "button";
      nb.onclick = function () { Notification.requestPermission().then(function (p) { msg.textContent = p === "granted" ? "Alerts allowed." : "Alerts are blocked. Allow notifications in the browser settings."; if (p === "granted") nb.remove(); }); };
      tools.appendChild(nb);
    }
    box.appendChild(tools);
    box.appendChild(el("p", "rm-fine", "The AI speaks at the exact time while this app is open. Keep it open (or installed) and the sound on. Anything missed while it was closed is announced when you next open it."));
    ov.appendChild(box);
    ov.addEventListener("click", function (e) { if (e.target === ov) ov.hidden = true; });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && ov && !ov.hidden) ov.hidden = true; });
    document.body.appendChild(ov);
    dt.value = localInput(Math.ceil((Date.now() + 3600000) / 900000) * 900000);
  }
  function openPanel() { buildPanel(); ov.hidden = false; renderList(); }

  function showBanner(items) {
    if (!HAS_DOM) return;
    hideBanner();
    banner = el("div", "rm-alert"); banner.setAttribute("role", "alertdialog");
    banner.appendChild(el("small", "", "⏰ REMINDER · " + clock(new Date())));
    banner.appendChild(el("b", "", items.map(function (r) { return r.text; }).join(" · ")));
    var row = el("div", "rm-alert-btns");
    var sn = el("button", "", "SNOOZE 10 MIN"); sn.type = "button"; sn.onclick = function () { snooze(10); };
    var dn = el("button", "rm-go", "DONE"); dn.type = "button"; dn.onclick = function () { hideBanner(); active = null; try { speechSynthesis.cancel(); } catch (e) {} };
    row.appendChild(sn); row.appendChild(dn); banner.appendChild(row);
    document.body.appendChild(banner);
  }
  function hideBanner() { if (banner && banner.parentNode) banner.parentNode.removeChild(banner); banner = null; }

  function mount() {
    btn = el("button", "", "⏰ REMINDERS"); btn.id = "rm-launch"; btn.type = "button"; btn.onclick = openPanel;
    var q = document.querySelector(".hud-quick"), anchor = document.getElementById("dc-launch") || (q && q.querySelector(".hud-title"));
    if (q && anchor) anchor.insertAdjacentElement("afterend", btn); else { btn.className = "float"; document.body.appendChild(btn); }
    refreshUi();
  }

  var api = { route: route, parseReminder: parseReminder, parseWhen: parseWhen, add: add, remove: remove, list: upcoming, open: openPanel, fmtWhen: fmtWhen, speakable: speakable, tick: tick };
  root.JarvisReminders = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (HAS_DOM) {
    load();
    var start = function () {
      setTimeout(mount, 60);
      setTimeout(function () { tick(); arm(); }, 1500);       /* announce anything missed while closed */
      setInterval(tick, 1000);                                  /* heartbeat; arm() adds millisecond-exact timing */
      document.addEventListener("visibilitychange", function () { if (!document.hidden) { tick(); arm(); } });
      root.addEventListener("focus", function () { tick(); arm(); });
      root.addEventListener("pageshow", function () { tick(); arm(); });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  }
})();

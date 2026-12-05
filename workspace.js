/* Optimus Prime finger workspace: folders, files, and a 3D design stage.
   Driven by the hand tracker in index.html:
     grab(key,x,y)    three fingers together over an item (or the 3D stage)
     move(key,x,y)    follow the held item
     release(key,x,y) drop: moves a file into the folder under the hand
     setZoom(z) / getZoom()  two open hands spread or close
   Screen coordinates are viewport pixels. */
(function () {
  if (window.JarvisWorkspace) return;

  var KEY = 'jarvis_ws_v1';
  var DEF = {
    folders: [
      { id: 'f-projects', name: 'Projects' },
      { id: 'f-designs', name: 'Designs' },
      { id: 'f-archive', name: 'Archive' }
    ],
    files: [
      { id: 'a1', name: 'Logo.png', folder: 'f-projects', kind: 'file' },
      { id: 'a2', name: 'Poster.pdf', folder: 'f-projects', kind: 'file' },
      { id: 'a3', name: 'Chair.3d', folder: 'f-designs', kind: 'design', shape: 'box' },
      { id: 'a4', name: 'Lamp.3d', folder: 'f-designs', kind: 'design', shape: 'torus' },
      { id: 'a5', name: 'Old-notes.txt', folder: 'f-archive', kind: 'file' }
    ]
  };
  var data = null;
  var held = {};            // key -> {mode:'item'|'3d', ...}
  var zoom = 1;
  var stage = null;         // three.js state, created on first use
  var nextId = 100;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function load() {
    try { var s = localStorage.getItem(KEY); data = s ? JSON.parse(s) : clone(DEF); }
    catch (e) { data = clone(DEF); }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
  function el(tag, cls) { var n = document.createElement(tag); if (cls) n.className = cls; return n; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  load();

  /* ---------- panel ---------- */
  var panel, body, stageWrap, canvas3d, hint;

  function build() {
    if (panel) return;
    panel = el('section');
    panel.id = 'ws-panel';
    panel.setAttribute('aria-label', 'Optimus Prime workspace');
    panel.innerHTML =
      '<div id="ws-head"><b>WORKSPACE</b><div class="ws-btns">' +
      '<button type="button" id="ws-add-folder">+ FOLDER</button>' +
      '<button type="button" id="ws-add-design">+ 3D</button>' +
      '<button type="button" id="ws-close">CLOSE</button></div></div>' +
      '<div id="ws-stage-wrap" hidden><canvas id="ws-3d" data-ws-3d></canvas>' +
      '<div id="ws-stage-tag">3D STAGE · 3 fingers to move · 2 hands to zoom</div></div>' +
      '<div id="ws-body"></div>' +
      '<div id="ws-hint">Grab a file with three fingers, then drop it on a folder.</div>';
    document.body.appendChild(panel);
    body = panel.querySelector('#ws-body');
    stageWrap = panel.querySelector('#ws-stage-wrap');
    canvas3d = panel.querySelector('#ws-3d');
    hint = panel.querySelector('#ws-hint');
    panel.querySelector('#ws-close').onclick = close;
    panel.querySelector('#ws-add-folder').onclick = function () {
      var name = window.prompt('Folder name?');
      if (!name || !name.trim()) return;
      data.folders.push({ id: 'f' + (nextId++) + Date.now().toString(36), name: name.trim().slice(0, 40) });
      save(); render();
    };
    panel.querySelector('#ws-add-design').onclick = function () {
      var target = data.folders.find(function (f) { return f.id === 'f-designs'; }) || data.folders[0];
      if (!target) return;
      var n = data.files.filter(function (f) { return f.kind === 'design'; }).length + 1;
      data.files.push({ id: 'd' + (nextId++) + Date.now().toString(36), name: 'Design-' + n + '.3d', folder: target.id, kind: 'design', shape: ['box', 'torus', 'sphere'][n % 3] });
      save(); render();
    };
    render();
  }

  function render() {
    if (!body) return;
    body.innerHTML = '';
    data.folders.forEach(function (f) {
      var box = el('div', 'ws-folder');
      box.setAttribute('data-ws-folder', f.id);
      var head = el('div', 'ws-fname');
      head.textContent = '📁 ' + f.name;
      box.appendChild(head);
      var list = el('div', 'ws-files');
      var items = data.files.filter(function (x) { return x.folder === f.id; });
      items.forEach(function (fi) {
        var it = el('div', 'ws-item' + (fi.kind === 'design' ? ' ws-design' : ''));
        it.setAttribute('data-ws-item', fi.id);
        var label = el('span', 'ws-label');
        label.textContent = fi.name;
        it.appendChild(label);
        if (fi.kind === 'design') {
          var b = el('button', 'ws-open3d');
          b.type = 'button';
          b.textContent = '3D';
          b.onclick = function (e) { e.stopPropagation(); openDesign(fi.id); };
          it.appendChild(b);
        }
        list.appendChild(it);
      });
      if (!items.length) {
        var em = el('div', 'ws-empty');
        em.textContent = 'Drop files here';
        list.appendChild(em);
      }
      box.appendChild(list);
      body.appendChild(box);
    });
    applyZoom();
  }

  function applyZoom() {
    if (body) body.style.zoom = String(zoom);
    if (stage && stage.cam) {
      stage.cam.position.z = 6 / zoom;
    }
  }

  function open() {
    build();
    panel.classList.add('active');
    load();
    render();
    updateToggle();
  }
  function close() {
    if (panel && panel.classList.contains('active')) { try { if (window.AISFX) window.AISFX.play('close'); } catch (e) {} }
    if (panel) panel.classList.remove('active');
    updateToggle();
  }
  function isOpen() { return !!(panel && panel.classList.contains('active')); }
  function toggle() { if (isOpen()) close(); else open(); }

  /* ---------- grab / move / release ---------- */
  function folderAt(x, y) {
    var n = document.elementFromPoint(x, y);
    var f = n && n.closest ? n.closest('[data-ws-folder]') : null;
    return f;
  }
  function setDrop(id) {
    if (!panel) return;
    panel.querySelectorAll('.ws-drop').forEach(function (n) { n.classList.remove('ws-drop'); });
    if (id) {
      var f = panel.querySelector('[data-ws-folder="' + id + '"]');
      if (f) f.classList.add('ws-drop');
    }
  }
  function setTag(t) { if (hint) hint.textContent = t; }

  function grab(key, x, y) {
    if (held[key] || !isOpen()) return !!held[key];
    var n = document.elementFromPoint(x, y);
    if (!n || !n.closest) return false;
    if (n.closest('#ws-3d') && stage && stage.mesh) {
      held[key] = { mode: '3d', x: x, y: y };
      setTag('Moving 3D design');
      return true;
    }
    var it = n.closest('[data-ws-item]');
    if (!it) return false;
    var r = it.getBoundingClientRect();
    held[key] = { mode: 'item', id: it.getAttribute('data-ws-item'), el: it, dx: x - r.left, dy: y - r.top, x: x, y: y };
    it.classList.add('ws-held');
    it.style.position = 'fixed';
    it.style.width = r.width + 'px';
    it.style.left = r.left + 'px';
    it.style.top = r.top + 'px';
    it.style.pointerEvents = 'none';
    it.style.zIndex = '10020';
    setTag('Holding ' + it.querySelector('.ws-label').textContent + ' · drop it on a folder');
    return true;
  }

  function move(key, x, y) {
    var h = held[key];
    if (!h) return;
    if (h.mode === 'item') {
      h.el.style.left = (x - h.dx) + 'px';
      h.el.style.top = (y - h.dy) + 'px';
      var f = folderAt(x, y);
      setDrop(f ? f.getAttribute('data-ws-folder') : null);
    } else if (h.mode === '3d' && stage && stage.mesh) {
      var dx = x - h.x, dy = y - h.y;
      var c = stage.cv;
      var visH = 2 * Math.tan(stage.cam.fov * Math.PI / 360) * stage.cam.position.z;
      var k = visH / Math.max(1, c.clientHeight);
      stage.mesh.position.x = clamp(stage.mesh.position.x + dx * k, -5, 5);
      stage.mesh.position.y = clamp(stage.mesh.position.y - dy * k, -4, 4);
    }
    h.x = x; h.y = y;
  }

  function release(key, x, y) {
    var h = held[key];
    if (!h) return;
    delete held[key];
    if (h.mode === 'item') {
      setDrop(null);
      var f = folderAt(x, y);
      var file = data.files.find(function (q) { return q.id === h.id; });
      if (f && file && file.folder !== f.getAttribute('data-ws-folder')) {
        file.folder = f.getAttribute('data-ws-folder');
        save();
        setTag('Moved ' + file.name + ' to ' + folderName(file.folder));
      } else {
        setTag('Drop it on a folder to move it');
      }
      render();
    } else {
      setTag('3 fingers to move · 2 hands to zoom');
    }
  }

  function releaseAll() {
    Object.keys(held).forEach(function (k) {
      var h = held[k];
      release(k, h.x, h.y);
    });
    held = {};
  }

  function folderName(id) {
    var f = data.folders.find(function (q) { return q.id === id; });
    return f ? f.name : 'folder';
  }

  /* ---------- zoom ---------- */
  function setZoom(z) { zoom = clamp(z, 0.4, 3); applyZoom(); }
  function getZoom() { return zoom; }

  /* ---------- 3D design stage (three.js r128, loaded by index.html) ---------- */
  function ensureStage() {
    if (stage) return stage;
    if (!window.THREE || !canvas3d) return null;
    try {
      var r = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true, alpha: true });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      var sc = new THREE.Scene();
      var cam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
      cam.position.z = 6 / zoom;
      sc.add(new THREE.AmbientLight(0x335566, 0.9));
      var dl = new THREE.DirectionalLight(0x9fe9ff, 1.1);
      dl.position.set(3, 4, 5);
      sc.add(dl);
      stage = { r: r, sc: sc, cam: cam, mesh: null, cv: canvas3d, spin: true };
      var loop = function () {
        if (!stage) return;
        var w = canvas3d.clientWidth || 320, h = canvas3d.clientHeight || 200;
        if (canvas3d.width !== Math.round(w * r.getPixelRatio()) || canvas3d.height !== Math.round(h * r.getPixelRatio())) {
          r.setSize(w, h, false);
          cam.aspect = w / h;
          cam.updateProjectionMatrix();
        }
        if (stage.mesh && stage.spin) stage.mesh.rotation.y += 0.008;
        r.render(sc, cam);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      return stage;
    } catch (e) {
      stage = null;
      return null;
    }
  }

  function geometryFor(shape) {
    if (shape === 'torus') return new THREE.TorusGeometry(1, 0.35, 24, 64);
    if (shape === 'sphere') return new THREE.SphereGeometry(1.1, 32, 24);
    return new THREE.BoxGeometry(1.6, 1.6, 1.6);
  }

  function openDesign(id) {
    var file = data.files.find(function (q) { return q.id === id; });
    if (!file) return;
    open();
    var s = ensureStage();
    if (!s) { setTag('3D needs WebGL. Try another browser.'); return; }
    stageWrap.hidden = false;
    if (s.mesh) { s.sc.remove(s.mesh); s.mesh.geometry.dispose(); }
    s.mesh = new THREE.Mesh(geometryFor(file.shape),
      new THREE.MeshStandardMaterial({ color: 0x2ad4ff, metalness: 0.35, roughness: 0.35, emissive: 0x061a24 }));
    s.mesh.position.set(0, 0, 0);
    s.sc.add(s.mesh);
    setTag('Editing ' + file.name + ' · 3 fingers to move · 2 hands to zoom');
  }

  function updateToggle() {
    var b = document.getElementById('ws-toggle');
    if (b) b.classList.toggle('on', isOpen());
  }

  window.JarvisWorkspace = {
    open: open,
    close: close,
    toggle: toggle,
    isOpen: isOpen,
    grab: grab,
    move: move,
    release: release,
    releaseAll: releaseAll,
    setZoom: setZoom,
    getZoom: getZoom,
    openDesign: openDesign
  };

  /* Toggle button in the finger panel */
  function addToggle() {
    var row = document.querySelector('#hand-control-panel .hand-row-btns');
    if (!row || document.getElementById('ws-toggle')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'ws-toggle';
    b.textContent = 'WORKSPACE';
    b.onclick = toggle;
    row.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addToggle);
  else addToggle();
})();

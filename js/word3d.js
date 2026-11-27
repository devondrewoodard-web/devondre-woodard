// The lit, extruded 3D word behind the hero cut-out.
//
// Each letter is its own mesh so the word can assemble on load (letters flip up
// from edge-on). Colour is a vermilion gradient baked into vertex colours, bright
// at the top and falling to near-black at the foot so the word sinks into the
// page. The group is fitted to the box of the HTML word (.giant), so the layout
// never moves when 3D takes over.
//
// Returns null when WebGL2 is unavailable; the HTML word then simply stays.

import * as THREE from "./vendor/three.module.min.js";
import { FontLoader } from "./vendor/FontLoader.js";
import { TextGeometry } from "./vendor/TextGeometry.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

// foot → head
const STOPS = ["#0b0302", "#4a1005", "#cf3410", "#ff5320"].map((c) => new THREE.Color(c));
const AT = [0, 0.36, 0.76, 1];
function ramp(t, out) {
  const x = Math.min(1, Math.max(0, t));
  let i = 0;
  while (i < AT.length - 2 && x > AT[i + 1]) i++;
  return out.copy(STOPS[i]).lerp(STOPS[i + 1], (x - AT[i]) / (AT[i + 1] - AT[i]));
}
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
// Frame-rate independent smoothing toward a target.
const approach = (v, t, rate, dt) => v + (t - v) * (1 - Math.exp(-dt * rate));

export async function startWord({ canvas, anchor, hero, reduced, text = "PORTFOLIO" }) {
  if (!canvas || !anchor || !hero) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null; // no WebGL2: keep the HTML word
  }
  const phone = matchMedia("(max-width: 640px)").matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 14);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const key = new THREE.DirectionalLight(0xffffff, 0.75);
  key.position.set(-3, 6, 8);
  scene.add(key);
  const warm = new THREE.PointLight(0xff7a3a, 16, 40, 1.6);
  const rim = new THREE.PointLight(0xffd9c2, 7, 40, 1.6);
  scene.add(warm, rim);

  // ── build the word ────────────────────────────────────────────────────────
  const font = await new FontLoader().loadAsync("fonts/anton.typeface.json");
  const unit = 1 / font.data.resolution;
  const DEPTH = 0.2;
  // Faces carry the gradient; the extruded walls are darker, so each letter's
  // face stays crisp against its neighbour's side.
  const face = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0,
    roughness: 0.62,
    clearcoat: 0.22,
    clearcoatRoughness: 0.35,
    envMapIntensity: 0.22,
  });
  const wall = face.clone();
  wall.color.set(0x55190a);
  wall.roughness = 0.5;
  const material = [face, wall]; // TextGeometry groups: 0 = faces, 1 = sides
  const TRACK = 0.02;

  const word = new THREE.Group(); // receives scroll + pointer motion
  const inner = new THREE.Group(); // centred content
  word.add(inner);
  scene.add(word);

  const letters = [];
  let x = 0;
  for (const ch of text) {
    const geo = new TextGeometry(ch, {
      font,
      size: 1,
      depth: DEPTH,
      curveSegments: phone ? 5 : 9,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.016,
      bevelSegments: phone ? 2 : 4,
    });
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const cx = (bb.max.x + bb.min.x) / 2;
    geo.translate(-cx, 0, -DEPTH / 2); // pivot at the letter's foot, centre of its depth
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x + cx, 0, 0);
    inner.add(mesh);
    letters.push(mesh);
    x += (font.data.glyphs[ch]?.ha ?? 600) * unit + TRACK;
  }

  // Centre the block and measure it.
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  inner.position.set(-centre.x, -centre.y, 0);

  // Gradient up the letters, with a slight lean so the word is not banded flat.
  const col = new THREE.Color();
  for (const m of letters) {
    const pos = m.geometry.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + m.position.x;
      const wy = pos.getY(i) + m.position.y;
      const t = (wy - box.min.y) / size.y + ((wx - centre.x) / size.x) * 0.1;
      ramp(t, col).toArray(colors, i * 3);
    }
    m.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }

  // ── fit to the HTML word's box ────────────────────────────────────────────
  const range = document.createRange();
  let base = { x: 0, y: 0, s: 1 };
  let needsRender = true;
  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const visW = visH * camera.aspect;
    const c = canvas.getBoundingClientRect();
    range.selectNodeContents(anchor);
    const r = range.getBoundingClientRect();
    const cx = (r.left + r.width / 2 - c.left) / c.width;
    const cy = (r.top + r.height / 2 - c.top) / c.height;
    base = { x: (cx - 0.5) * visW, y: (0.5 - cy) * visH, s: ((r.width / c.width) * visW) / size.x };
    needsRender = true;
  }

  // ── motion state ──────────────────────────────────────────────────────────
  const state = { px: 0, py: 0, rx: 0, ry: 0, p: 0, pTarget: 0 };
  let visible = true;
  const t0 = performance.now();
  const STAGGER = 0.07, DUR = 1.3;
  const introLength = (letters.length - 1) * STAGGER + DUR;

  if (!reduced && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    addEventListener(
      "pointermove",
      (e) => {
        state.px = (e.clientX / innerWidth) * 2 - 1;
        state.py = (e.clientY / innerHeight) * 2 - 1;
        kick();
      },
      { passive: true }
    );
  }

  const root = document.documentElement;
  let raf = 0;
  let last = performance.now();
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const elapsed = (now - t0) / 1000;
    const intro = reduced ? 1 : Math.min(1, elapsed / introLength);

    // Letters flip up from edge-on, one after another.
    letters.forEach((m, i) => {
      const e = reduced ? 1 : easeOutExpo(Math.min(1, Math.max(0, (elapsed - i * STAGGER) / DUR)));
      m.rotation.x = (1 - e) * (-Math.PI / 2);
      m.position.z = (1 - e) * -1.4;
    });

    const prevRx = state.rx, prevRy = state.ry, prevP = state.p;
    state.ry = approach(state.ry, state.px * 0.16, 5, dt);
    state.rx = approach(state.rx, state.py * 0.1, 5, dt);
    state.p = reduced ? state.pTarget : approach(state.p, state.pTarget, 9, dt);

    const p = state.p;
    word.position.set(base.x, base.y + p * 0.9, -p * 5);
    word.scale.setScalar(base.s);
    word.rotation.set(state.rx + p * 0.5, state.ry, 0);
    warm.position.set(-6 + state.px * 4, 3 - state.py * 2, 5);
    rim.position.set(7 + state.px * 3, 1 - state.py * 2, 6);

    const moving =
      intro < 1 ||
      Math.abs(state.rx - prevRx) > 1e-5 ||
      Math.abs(state.ry - prevRy) > 1e-5 ||
      Math.abs(state.p - prevP) > 1e-5;
    if (moving || needsRender) {
      renderer.render(scene, camera);
      if (!root.classList.contains("has-3d")) root.classList.add("has-3d");
      needsRender = false;
    }
    if (visible && !reduced && moving) raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (!raf && visible) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  // Only draw while the hero is on screen and the tab is visible.
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && document.visibilityState === "visible";
    if (visible) kick();
  }).observe(hero);
  document.addEventListener("visibilitychange", () => {
    visible = document.visibilityState === "visible";
    if (visible) kick();
  });
  new ResizeObserver(() => {
    fit();
    kick();
  }).observe(canvas);
  document.fonts?.ready.then(() => {
    fit();
    kick();
  });
  canvas.addEventListener("webglcontextlost", () => root.classList.remove("has-3d"));

  fit();
  kick();

  return {
    setProgress(p) {
      state.pTarget = p;
      needsRender = true;
      kick();
    },
  };
}

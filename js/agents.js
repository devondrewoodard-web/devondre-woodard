// The labelled cursors that assemble the page.
//
// A small crew of "agents", each a cursor with a name chip, fly to whatever is
// being built, draw a selection box with a tag, and move on. They live in a
// page-sized layer, so they stay with the element they worked on as it scrolls.
// The visitor gets a chip too ("You"), because in the way I work a person is
// always the last reviewer.
//
// This is an illustration, not a live system. It is off for ?static, print and
// reduced motion, and nothing on the page depends on it.

const ROSTER = [
  { name: "Copy", c: "#3d86ff", idle: ["proofing", "tightening"] },
  { name: "Layout", c: "#ffd23f", idle: ["measuring", "aligning"] },
  { name: "QA", c: "#9cc0ff", idle: ["checked ✓", "regression ✓"] },
  { name: "Scout", c: "#5ab4ff", idle: ["reading", "researching"] },
  { name: "Motion", c: "#ffe58a", idle: ["easing", "timing"] },
  { name: "Score", c: "#c4d8ff", idle: ["scoring", "checking sources"] },
  { name: "Deploy", c: "#ff4d40", idle: ["live", "watching"] },
  { name: "Review", c: "#f2f4f8", idle: ["second opinion", "approved ✓"] },
];
const ARROW =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 1.5l11.2 5.1-4.7 1.7-1.8 4.9z" fill="var(--c)" stroke="#06080d" stroke-width="1" stroke-linejoin="round"/></svg>';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function createAgents(gsap, { count = 6 } = {}) {
  const layer = document.createElement("div");
  layer.className = "agents";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);

  const agents = ROSTER.slice(0, count).map((r) => {
    const el = document.createElement("div");
    el.className = "ag";
    el.style.setProperty("--c", r.c);
    if (r.t) el.style.setProperty("--t", r.t);
    el.innerHTML = `${ARROW}<span class="chip"><i></i>${r.name}</span>`;
    layer.appendChild(el);
    return { ...r, el, x: 0, y: 0, shown: false, busyUntil: 0 };
  });
  const byName = Object.fromEntries(agents.map((a) => [a.name, a]));

  // Page-space rectangle of an element.
  function rectOf(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
  }
  const inView = (a) => a.y > scrollY - 60 && a.y < scrollY + innerHeight + 60 && a.x > -60 && a.x < innerWidth + 60;

  // Put an agent just outside the nearest side of the viewport, level with a target.
  function stage(a, ty) {
    const left = Math.random() < 0.5;
    a.x = left ? -140 : innerWidth + 40;
    a.y = Math.min(scrollY + innerHeight - 40, Math.max(scrollY + 40, ty + rand(-160, 160)));
    gsap.set(a.el, { x: a.x, y: a.y, opacity: 0 });
    a.shown = true;
  }

  // Fly an agent to a page point. Returns the tween.
  function fly(a, x, y, { duration = 0.9, ease = "power3.inOut", delay = 0 } = {}) {
    if (!a.shown || !inView(a)) stage(a, y);
    a.dim?.kill();
    a.x = x;
    a.y = y;
    a.busyUntil = performance.now() + (delay + duration) * 1000 + 400;
    return gsap.to(a.el, { x, y, opacity: 1, duration, ease, delay, overwrite: "auto" });
  }
  // A point on an element for the cursor tip to rest: along its bottom edge by default.
  function spot(el, at = "end") {
    const r = rectOf(el);
    if (at === "start") return [r.x + Math.min(r.w * 0.2, 60), r.y + r.h + 4];
    if (at === "side") return [r.x + r.w + rand(8, 40), r.y + r.h * rand(0.2, 0.75)]; // spread, so two never stack
    if (at === "mid") return [r.x + r.w * rand(0.35, 0.65), r.y + r.h * rand(0.45, 0.7)];
    return [r.x + r.w * rand(0.72, 0.94), r.y + r.h + 4];
  }
  const goTo = (a, el, at, opts) => {
    const [x, y] = spot(el, at);
    return fly(a, x, y, opts);
  };

  // Move off the content to the element’s side and fade back, once the work is done.
  function rest(a, el, delay = 0) {
    const [x, y] = spot(el, "side");
    const nx = Math.min(x, innerWidth - 110);
    a.x = nx;
    a.y = y;
    a.busyUntil = performance.now() + (delay + 1.6) * 1000;
    a.dim?.kill();
    a.dim = gsap.to(a.el, { x: nx, y, opacity: 0.45, duration: 0.9, ease: "power2.inOut", delay, overwrite: false });
  }

  // Draw a selection box round an element with a tag, hold, then let go.
  function box(a, el, text, { delay = 0, hold = 0.8, pad = 8, dims = false } = {}) {
    const r = rectOf(el);
    if (r.w < 2 || r.h < 2) return null;
    const b = document.createElement("div");
    b.className = "abox";
    b.style.setProperty("--c", a.c);
    if (a.t) b.style.setProperty("--t", a.t);
    const label = dims ? `${a.name} · ${Math.round(r.w)} × ${Math.round(r.h)}` : `${a.name} · ${text}`;
    b.innerHTML = `<i></i><i></i><i></i><i></i><b>${label}</b>`;
    layer.appendChild(b);
    gsap.set(b, { x: r.x - pad, y: r.y - pad, width: r.w + pad * 2, height: r.h + pad * 2, transformOrigin: "0 0", scaleX: 0.2, scaleY: 0.6 });
    return gsap
      .timeline({ delay, onComplete: () => b.remove() })
      .to(b, { opacity: 1, scaleX: 1, scaleY: 1, duration: 0.32, ease: "power3.out" })
      .to(b, { opacity: 0, duration: 0.35, ease: "power1.in" }, `+=${hold}`);
  }

  // ── idle: wander between things on screen, now and then checking one ───────
  // Resting places with empty space beside them, so a chip never sits on body copy.
  const IDLE = ".big .l, .work .kind, .stats dt, .tile, .rules b, .job h3, .skills h3, .note, .tools b, .net-frame, .proof b, .sh h2, .kick";
  let idleTimer = 0;
  let paused = false;
  function wander() {
    if (paused || document.hidden) return;
    const now = performance.now();
    const free = agents.filter((a) => now > a.busyUntil);
    if (!free.length) return;
    const targets = [...document.querySelectorAll(IDLE)].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 8 && r.top > 70 && r.bottom < innerHeight - 30;
    });
    if (!targets.length) return;
    const a = pick(free);
    const el = pick(targets);
    const at = el.matches(".work .kind, .net-frame, .tile") ? "mid" : "side";
    const dur = rand(1.2, 1.8);
    goTo(a, el, at, { duration: dur, ease: "power2.inOut" });
    if (Math.random() < 0.4) box(a, el, pick(a.idle), { delay: dur, hold: 0.7, pad: 6, dims: a.name === "Layout" });
    // Step back once it has arrived, so resting chips do not compete with the copy.
    a.dim = gsap.to(a.el, { opacity: 0.45, duration: 0.8, delay: dur + 1.6, overwrite: false });
  }
  function startIdle() {
    if (!idleTimer) idleTimer = setInterval(wander, 1700);
  }

  // ── the visitor's own chip ────────────────────────────────────────────────
  function you() {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const el = document.createElement("div");
    el.className = "you";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<span class="chip"><i></i><span>You · reviewing</span></span>';
    document.body.appendChild(el);
    const text = el.querySelector(".chip span");
    const moveX = gsap.quickTo(el, "x", { duration: 0.35, ease: "power3.out" });
    const moveY = gsap.quickTo(el, "y", { duration: 0.35, ease: "power3.out" });
    let on = false;
    addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType !== "mouse") return;
        moveX(e.clientX);
        moveY(e.clientY);
        if (!on) {
          on = true;
          gsap.to(el, { opacity: 1, duration: 0.3 });
        }
      },
      { passive: true }
    );
    document.documentElement.addEventListener("pointerleave", () => {
      on = false;
      gsap.to(el, { opacity: 0, duration: 0.2 });
    });
    const label = (t) => {
      if (text.textContent !== t) text.textContent = t;
    };
    document.addEventListener(
      "pointerover",
      (e) => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        const link = t.closest("a");
        if (link) {
          if (link.hasAttribute("download")) label("You · download PDF");
          else if (link.href.startsWith("mailto:")) label("You · email Dre");
          else if (link.hash && link.origin === location.origin) label("You · jump");
          else label("You · open");
        } else if (t.closest("[data-tilt]")) label("You · inspecting");
        else if (t.closest(".stats")) label("You · checking sources");
        else if (t.closest(".tile, .app")) label("You · references");
        else label("You · reviewing");
      },
      { passive: true }
    );
  }

  return {
    agents,
    byName,
    fly,
    goTo,
    box,
    rest,
    startIdle,
    you,
    pause(v) {
      paused = v;
    },
    destroy() {
      clearInterval(idleTimer);
      layer.remove();
    },
  };
}

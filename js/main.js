// Screen motion for the portfolio. Everything here is an enhancement: with JS
// off, ?static (used by build-pdf.sh), or reduced motion, the page is complete
// as written in the HTML.
//
// - hero: the page "builds" on load when the scripts arrive in time (name types in, cut-out rises, numbers count)
//   while the agent cursors work on it; the 3D word recedes as the hero scrolls away
// - sections: each headline types in and its blocks rise as the section arrives
// - statement: words light up as it scrolls through; photos drift in their frames
// - buttons pull toward the pointer, work cards tilt
// - print: every tween is reverted before printing

const params = new URLSearchParams(location.search);
const STATIC = params.has("static");
// How long the page has been on screen. Past about a second the CSS has already
// faded the hero in (slow connection), so the intro is skipped rather than replayed.
const painted = performance.getEntriesByType("paint").find((e) => e.name === "first-contentful-paint")?.startTime ?? 0;
const LATE = params.has("late") || performance.now() - painted > 900;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
const root = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// Phones get the 4:5 cut of the overview video (see its <source media>), so they get its cover too.
const reel = $(".reel video");
if (reel && matchMedia("(max-width: 640px)").matches) reel.poster = "video/overview-4x5.jpg";

// ── 3D word ─────────────────────────────────────────────────────────────────
let word3d = null;
async function load3d() {
  // three.js is the heaviest file on the page; on data-saver or 2G the flat word stays.
  const conn = navigator.connection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ""))) return null;
  try {
    const { startWord } = await import("./word3d.js");
    word3d = await startWord({ canvas: $("#word3d"), anchor: $(".giant"), hero: $(".hero"), reduced });
  } catch (err) {
    console.warn("3D word unavailable, keeping the HTML word", err);
  }
  return word3d;
}

// ── count-up helpers ────────────────────────────────────────────────────────
const counts = $$("[data-count]")
  .map((el) => {
    const final = el.textContent.trim();
    const m = final.match(/^(\D*)([\d,]*\.?\d+)(\D*)$/);
    if (!m) return null;
    const [, pre, num, post] = m;
    return { el, final, pre, post, dec: (num.split(".")[1] || "").length, value: parseFloat(num.replace(/,/g, "")) };
  })
  .filter(Boolean);
const fmt = (c, v) =>
  c.pre + v.toLocaleString("en-US", { minimumFractionDigits: c.dec, maximumFractionDigits: c.dec }) + c.post;
const finishCounts = () => counts.forEach((c) => (c.el.textContent = c.final));
function countUp(gsap, scope, delay = 0, step = 0.08) {
  counts
    .filter((c) => scope.contains(c.el))
    .forEach((c, i) => {
      const o = { v: 0 };
      c.el.textContent = fmt(c, 0);
      gsap.to(o, {
        v: c.value, duration: 1.2, ease: "power2.out", delay: delay + i * step,
        onUpdate: () => (c.el.textContent = fmt(c, o.v)),
        onComplete: () => (c.el.textContent = c.final),
      });
    });
}

// Wrap each word of an element in a span, keeping the spaces as text.
function splitWords(el) {
  if (!el || el.dataset.split) return;
  const text = el.textContent;
  el.textContent = "";
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) el.append(part);
    else {
      const s = document.createElement("span");
      s.className = "word";
      s.textContent = part;
      el.append(s);
    }
  }
  el.dataset.split = "1";
}
// Split a headline line into characters for the typing effect. The whole line
// stays readable to assistive tech through a visually hidden copy.
function splitChars(el) {
  if (el.dataset.split) return $$(".ch", el);
  const text = el.textContent;
  const sr = document.createElement("span");
  sr.className = "sr";
  sr.textContent = text;
  const vis = document.createElement("span");
  vis.setAttribute("aria-hidden", "true");
  for (const ch of text) {
    const s = document.createElement("span");
    s.className = "ch";
    s.textContent = ch;
    vis.append(s);
  }
  el.textContent = "";
  el.append(sr, vis);
  el.dataset.split = "1";
  return $$(".ch", el);
}

// ── the hero builds itself ──────────────────────────────────────────────────
function intro(gsap, crew) {
  const hero = $(".hero");
  const h1 = $(".name", hero);
  const nameW = $$(".name .w", hero);
  const hello = $(".hello", hero);
  const rest = [$(".role", hero), $(".pitch", hero), $(".cta", hero), $(".contact", hero)];
  const cut = $(".cut", hero);
  const proofList = $(".proof", hero);
  const proof = $$(".proof li", hero);
  const nav = $(".topnav");
  const giant = $(".giant", hero);

  gsap.set([hello, ...rest], { opacity: 0, y: 18 });
  gsap.set(nameW, { opacity: 1, clipPath: "inset(0 100% 0 0)" });
  gsap.set(cut, { opacity: 0, yPercent: 5 });
  gsap.set(proof, { opacity: 0, x: 26 });
  gsap.set(nav, { opacity: 0, y: -30 });
  gsap.set(giant, { opacity: 0 });
  root.classList.add("js-on"); // inline states have taken over from the first-paint CSS

  // The word: 3D when WebGL is there, the HTML gradient word when it is not.
  load3d().then((w) => {
    if (!w) gsap.to(giant, { opacity: 1, duration: 0.9, ease: "power2.out" });
  });

  const tl = gsap.timeline({ delay: 0.1 });
  tl.to(hello, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0)
    .to(nameW, { clipPath: "inset(0 0% 0 0)", duration: 0.55, ease: "steps(9)", stagger: 0.3 }, 0.15)
    .to(cut, { opacity: 1, yPercent: 0, duration: 1.1, ease: "power3.out" }, 0.55)
    .to(rest, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out", stagger: 0.1 }, 0.95)
    .to(proof, { opacity: 1, x: 0, duration: 0.6, ease: "power3.out", stagger: 0.12 }, 1.25)
    .add(() => countUp(gsap, proofList, 0, 0.12), 1.25)
    .to(nav, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 1.4)
    .add(() => gsap.set([hello, ...rest, ...nameW, ...proof, nav], { clearProps: "transform,clipPath,opacity" }), 2.4);

  if (crew) {
    const a = (name, i) => crew.byName[name] || crew.agents[i % crew.agents.length];
    crew.goTo(a("Copy", 0), h1, "end", { duration: 0.7 });
    crew.box(a("Copy", 0), h1, "typing", { delay: 0.2, hold: 0.9 });
    crew.goTo(a("Layout", 1), cut, "mid", { duration: 0.9, delay: 0.3 });
    crew.box(a("Layout", 1), cut, "", { delay: 0.65, hold: 0.8, dims: true, pad: 0 });
    if (crew.byName.Motion) {
      crew.goTo(crew.byName.Motion, giant, "mid", { duration: 0.9, delay: 0.15 });
      crew.box(crew.byName.Motion, giant, "letters in", { delay: 0.5, hold: 1.0, pad: 0 });
    }
    if (crew.byName.Score) {
      crew.goTo(crew.byName.Score, proofList, "start", { duration: 0.8, delay: 1.0 });
      crew.box(crew.byName.Score, proofList, "sources checked", { delay: 1.45, hold: 0.8, pad: 6 });
    }
    crew.goTo(a("QA", 2), $(".cta", hero), "end", { duration: 0.8, delay: 1.5 });
    crew.box(a("QA", 2), $(".mast-id", hero), "passed ✓", { delay: 1.95, hold: 0.9, pad: 10 });
    if (crew.byName.Deploy) {
      crew.goTo(crew.byName.Deploy, nav, "end", { duration: 0.8, delay: 1.7 });
      crew.box(crew.byName.Deploy, nav, "live", { delay: 2.15, hold: 0.7, pad: 4 });
    }
    tl.add(() => {
      crew.rest(a("Layout", 1), cut, 0);
      crew.rest(a("QA", 2), $(".cta", hero), 0.2);
      crew.startIdle();
    }, 3.1);
  }
}

// ── the scroll story ────────────────────────────────────────────────────────
function build(gsap, crew) {
  const ST = window.ScrollTrigger;
  const hero = $(".hero");
  let turn = 0;

  const ctx = gsap.context(() => {
    // Hero: the word recedes and the layers separate as it scrolls away.
    gsap
      .timeline({
        scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true, onUpdate: (st) => word3d?.setProgress(st.progress) },
      })
      .to(".giant", { yPercent: 14, ease: "none" }, 0)
      .to(".cut img", { yPercent: -3, ease: "none" }, 0)
      .to(".mast-id", { y: -46, ease: "none" }, 0)
      .to(".proof", { y: -80, ease: "none" }, 0);

    // Statement: grey to white, word by word, tied to scroll. The floor stays at
    // 0.4 so the unlit words still pass AA for large text while someone scans.
    gsap.fromTo(
      ".statement .word",
      { opacity: 0.4 },
      { opacity: 1, ease: "none", stagger: 0.1, scrollTrigger: { trigger: ".statement", start: "top 80%", end: "bottom 52%", scrub: true } }
    );

    // Photos drift inside their frames as the page scrolls.
    $$(".work-photo .frame img, .net-frame img").forEach((img) =>
      gsap.fromTo(img, { yPercent: -4 }, {
        yPercent: 4, ease: "none",
        scrollTrigger: { trigger: img.parentElement, start: "top bottom", end: "bottom top", scrub: true },
      })
    );
    gsap.fromTo(".note", { rotate: -9, y: 30 }, {
      rotate: -4, y: 0, ease: "none",
      scrollTrigger: { trigger: ".work-photo", start: "top 85%", end: "top 30%", scrub: true },
    });

    // Sections: the headline types in, then the blocks rise, while agents work on them.
    $$("[data-build]").forEach((sec) => {
      const head = $(".big", sec);
      const lines = $$(".big .l", sec).map(splitChars);
      const items = $$("[data-b]", sec);
      if (lines.length) gsap.set(lines.flat(), { opacity: 0 });
      gsap.set(items, { opacity: 0, y: 38 });
      const tl = gsap.timeline({ paused: true });
      lines.forEach((chars, i) =>
        tl.to(chars, { opacity: 1, duration: 0.01, stagger: Math.min(0.05, 0.45 / chars.length) }, i * 0.32)
      );
      tl.to(items, { opacity: 1, y: 0, duration: 0.85, ease: "power3.out", stagger: 0.075, clearProps: "transform" }, lines.length ? 0.4 : 0);

      ST.create({
        trigger: sec,
        start: "top 76%",
        once: true,
        onEnter: (self) => {
          // Reached by a jump (reload mid-page, anchor link): show it, skip the show.
          const passed = sec.getBoundingClientRect().bottom < 0;
          if (passed) return tl.progress(1);
          tl.play();
          countUp(gsap, sec, lines.length ? 0.45 : 0.05);
          if (!crew || self.getVelocity() > 2600) return;
          const n = crew.agents.length;
          const a = (name, i) => crew.byName[name] || crew.agents[(turn + i) % n];
          turn++;
          if (head) {
            crew.goTo(a("Copy", 0), head, "end", { duration: 0.75 });
            crew.box(a("Copy", 0), head, "typing", { delay: 0.12, hold: 0.75 });
            crew.rest(a("Copy", 0), head, 1.7);
          }
          const jobs = [
            [a("Layout", 1), { dims: true }],
            [a("Motion", 2), { text: "easing in" }],
            [a("QA", 3), { text: "checked ✓" }],
          ];
          items.slice(0, 3).forEach((it, i) => {
            const [ag, o] = jobs[i];
            crew.goTo(ag, it, "mid", { duration: 0.85, delay: 0.35 + i * 0.26 });
            crew.box(ag, it, o.text || "", { delay: 0.75 + i * 0.26, hold: 0.55, pad: 5, dims: !!o.dims });
            crew.rest(ag, it, 1.9 + i * 0.26);
          });
        },
      });
    });

    // Nav: mark the section in view.
    $$(".topnav .links a[href^='#']").forEach((link) => {
      const target = $(link.getAttribute("href"));
      if (!target) return;
      ST.create({
        trigger: target, start: "top 46%", end: "bottom 46%",
        onToggle: (self) => link.classList.toggle("on", self.isActive),
      });
    });
  });

  return {
    revert() {
      ctx.revert();
      finishCounts();
      $$(".topnav .on").forEach((l) => l.classList.remove("on"));
    },
  };
}

// Buttons lean toward the pointer and settle back when it leaves.
function magnets(gsap) {
  if (!fine) return;
  for (const el of $$("[data-magnet]")) {
    const xTo = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" });
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.34);
    });
    el.addEventListener("pointerleave", () => {
      xTo(0);
      yTo(0);
    });
  }
}

// Cursor tilt on the work cards, smoothed so it settles rather than snaps.
function tilt() {
  if (!fine) return;
  for (const card of $$("[data-tilt]")) {
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0, last = 0;
    const step = (t) => {
      const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016);
      last = t;
      const k = 1 - Math.exp(-dt * 12);
      x += (tx - x) * k;
      y += (ty - y) * k;
      card.style.transform = `perspective(1000px) rotateX(${y.toFixed(3)}deg) rotateY(${x.toFixed(3)}deg)`;
      if (Math.abs(tx - x) > 0.01 || Math.abs(ty - y) > 0.01) raf = requestAnimationFrame(step);
      else {
        raf = 0;
        last = 0;
        if (!tx && !ty) card.style.transform = "";
      }
    };
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      const k = r.width > 700 ? 2.4 : 6;
      tx = px * k;
      ty = -py * k;
      card.style.setProperty("--mx", `${(px + 0.5) * 100}%`);
      card.style.setProperty("--my", `${(py + 0.5) * 100}%`);
      if (!raf) raf = requestAnimationFrame(step);
    });
    card.addEventListener("pointerleave", () => {
      tx = 0;
      ty = 0;
      if (!raf) raf = requestAnimationFrame(step);
    });
  }
}

const gsap = window.gsap;
if (!STATIC && !reduced && gsap && window.ScrollTrigger) {
  gsap.registerPlugin(window.ScrollTrigger);
  root.classList.add("motion");
  splitWords($(".statement"));

  let crew = null;
  try {
    const { createAgents } = await import("./agents.js");
    crew = createAgents(gsap, { count: matchMedia("(max-width: 860px)").matches ? 3 : 7 });
    crew.you();
  } catch (err) {
    console.warn("agent cursors unavailable", err);
  }

  if (LATE) {
    // The hero is already showing: leave it, bring the 3D word in when it arrives.
    root.classList.add("js-on");
    load3d();
    crew?.startIdle();
  } else intro(gsap, crew);
  const story = build(gsap, crew);
  magnets(gsap);
  tilt();

  addEventListener("beforeprint", () => {
    crew?.pause(true);
    story.revert();
  }, { once: true });
  // Fonts change line breaks; re-measure triggers once they land.
  document.fonts?.ready.then(() => window.ScrollTrigger.refresh());
  addEventListener("load", () => window.ScrollTrigger.refresh(), { once: true });
} else {
  root.classList.add("js-on");
}

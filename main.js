"use strict";

// Set this when the app is live, e.g. "https://apps.apple.com/us/app/parts-guys/id1234567890".
// Everything else follows from it: badges become links, the Safari smart app banner uses the id in it,
// and desktop shows the QR code from assets/qr-appstore.png next to the last badge.
const APP_STORE_URL = "";

const APP_STORE_ID = (APP_STORE_URL.match(/\/id(\d+)/) || [])[1] || "";
const LANGS = ["en", "ru", "es"];
const LANG_KEY = "partsguys-lang";

const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Language ------------------------------------------------------------------------------------------------------ */

function badgeSrc(lang) {
  return "assets/badges/app-store-" + lang + ".svg";
}

function setLang(lang, remember) {
  const S = window.STRINGS && window.STRINGS[lang];
  if (!S) return;
  document.documentElement.lang = lang;
  document.title = S["meta.title"];
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute("content", S["meta.description"]);
  $$("[data-i18n]").forEach((el) => { el.textContent = S[el.dataset.i18n]; });
  $$("[data-i18n-alt]").forEach((el) => { el.alt = S[el.dataset.i18nAlt]; });
  $$("[data-i18n-aria]").forEach((el) => { el.setAttribute("aria-label", S[el.dataset.i18nAria]); });
  $$(".badge-fallback").forEach((el) => { el.textContent = S["badge.alt"]; });
  $$(".badge-img").forEach((img) => {
    const src = badgeSrc(lang);
    if (img.getAttribute("src") !== src) img.src = src;
  });
  $$(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  if (remember) {
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* private mode */ }
  }
}

function initLang() {
  if (!window.STRINGS) return;
  let lang = "en"; // first visit is always English
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (LANGS.includes(saved)) lang = saved;
  } catch (e) { /* storage blocked */ }
  if (lang !== "en") setLang(lang, false);
  $$(".lang button").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang, true)));
}

/* App Store badge, smart banner, QR ----------------------------------------------------------------------------- */

function badgeFallback(img) {
  // Badge artwork not added yet: show plain text instead of a broken image.
  if (img.nextElementSibling && img.nextElementSibling.classList.contains("badge-fallback")) return;
  const span = document.createElement("span");
  span.className = "badge-fallback";
  span.textContent = img.alt;
  img.hidden = true;
  img.after(span);
}

function initBadges() {
  $$("[data-badge]").forEach((box) => {
    const img = box.querySelector(".badge-img");
    img.addEventListener("error", () => badgeFallback(img));
    img.addEventListener("load", () => {
      img.hidden = false;
      const fb = img.nextElementSibling;
      if (fb && fb.classList.contains("badge-fallback")) fb.remove();
    });
    if (img.complete && img.naturalWidth === 0) badgeFallback(img);

    if (APP_STORE_URL) {
      const a = document.createElement("a");
      a.href = APP_STORE_URL;
      img.before(a);
      a.append(img);
      const fb = box.querySelector(".badge-fallback");
      if (fb) a.append(fb);
      const soon = box.querySelector(".soon");
      if (soon) soon.remove();
    }
  });

  if (!APP_STORE_URL) return;

  if (APP_STORE_ID) {
    const meta = document.createElement("meta");
    meta.name = "apple-itunes-app";
    meta.content = "app-id=" + APP_STORE_ID;
    document.head.append(meta);
  }

  const qr = document.querySelector(".qr");
  if (qr && window.matchMedia("(pointer: fine) and (min-width: 64rem)").matches) {
    const img = new Image();
    img.alt = (window.STRINGS && window.STRINGS[document.documentElement.lang] || {})["qr.alt"] || "QR code";
    img.setAttribute("data-i18n-alt", "qr.alt");
    img.width = 120;
    img.height = 120;
    img.onload = () => { qr.append(img); qr.hidden = false; };
    img.src = "assets/qr-appstore.png"; // missing file: onload never fires, the spot stays hidden
  }
}

/* Hero: entrance, crossfade, parallax --------------------------------------------------------------------------- */

function initHero() {
  const hero = document.querySelector(".hero");
  if (!hero) return;
  const center = hero.querySelector(".center");
  const first = center.querySelector(".shot1 img");

  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    hero.classList.add("ready");
  };
  if (first.complete) start();
  else {
    first.addEventListener("load", start);
    first.addEventListener("error", start);
    setTimeout(start, 1200);
  }

  if (reducedMotion) return;

  // Crossfade between the two straight screens every 5 s; paused while the tab is hidden.
  let timer = 0;
  const run = () => {
    if (!timer) timer = setInterval(() => center.classList.toggle("alt"), 5000);
  };
  const stop = () => { clearInterval(timer); timer = 0; };
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : run()));
  if (!document.hidden) run();

  // Parallax: desktop with a mouse only. Side phones move more than the center one. No rotation.
  if (!window.matchMedia("(pointer: fine)").matches) return;
  const layers = $$("[data-depth]", hero).map((el) => ({ el, k: Number(el.dataset.depth) }));
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
  const tick = () => {
    cx += (tx - cx) * 0.08;
    cy += (ty - cy) * 0.08;
    layers.forEach(({ el, k }) => {
      el.style.transform = "translate3d(" + (cx * k).toFixed(2) + "px," + (cy * k * 0.6).toFixed(2) + "px,0)";
    });
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(tick) : 0;
  };
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    tx = (e.clientX / window.innerWidth) * 2 - 1;
    ty = (e.clientY / window.innerHeight) * 2 - 1;
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: true });
}

/* Rows fade in and slide up once, as they scroll into view ------------------------------------------------------ */

function initReveal() {
  if (reducedMotion || !("IntersectionObserver" in window)) return;
  const items = $$(".reveal");
  if (!items.length) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  items.forEach((el) => {
    // Already on screen (reload mid-page): show it without a jump.
    if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("in");
    else io.observe(el);
  });
  document.documentElement.classList.add("reveal-on");
}

initLang();
initBadges();
initHero();
initReveal();

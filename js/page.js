// =====================================================================
//  PAGE TOUJOURS À LA VERTICALE
//  iOS interdit à une appli web de bloquer la rotation de l'écran. Quand
//  le téléphone est couché, on fait donc pivoter toute l'appli en sens
//  inverse (classe « couche » sur <html>, voir style.css) : elle reste
//  droite par rapport au téléphone.
//  Conséquence : couchée, c'est <body> qui défile et plus la fenêtre, et
//  les positions du doigt sont tournées. Dans le reste du code, utiliser
//  Page.y(), Page.aller(y), Page.doigt(t), Page.taille(el)… et jamais window.scrollY,
//  window.scrollTo ou clientX directement.
// =====================================================================
(function () {
  const html = document.documentElement;
  // téléphone couché ; la hauteur max exclut les tablettes et les ordinateurs
  const PAYSAGE = window.matchMedia("(orientation: landscape) and (max-height: 500px) and (pointer: coarse)");
  let sens = 0;        // 0 = droit, 90 = haut du téléphone à gauche, -90 = haut du téléphone à droite
  let dernierY = 0;    // dernière hauteur de défilement connue

  const y = () => (sens ? document.body.scrollTop : window.scrollY);
  const aller = (v) => (sens ? (document.body.scrollTop = v) : window.scrollTo(0, v));
  // faux pendant la rotation : le navigateur a tourné mais l'appli pas encore
  const stable = () => PAYSAGE.matches === !!sens;

  function lireSens() {
    if (!PAYSAGE.matches) return 0;
    const a = typeof window.orientation === "number" ? window.orientation : screen.orientation?.angle;
    return a === -90 || a === 270 ? -90 : 90;
  }
  function tourner() {
    const s = lireSens();
    if (s === sens) return;
    const memo = dernierY;
    sens = s;
    html.classList.toggle("couche", !!s);
    html.classList.toggle("couche-droite", s === -90);
    const remettre = () => { if (sens === s && Math.abs(y() - memo) > 2) aller(memo); };
    remettre(); requestAnimationFrame(remettre);   // la 2e fois : iOS replace parfois la page juste après
  }
  // capture : le défilement de <body> ne remonte pas jusqu'à la fenêtre
  window.addEventListener("scroll", (e) => { if ((e.target === document || e.target === document.body) && stable()) dernierY = y(); }, { passive: true, capture: true });
  PAYSAGE.addEventListener("change", tourner);
  window.addEventListener("orientationchange", tourner);
  window.addEventListener("resize", tourner);
  tourner();

  // Position du doigt (ou d'un événement souris) dans le repère de l'appli
  const doigt = (t) => (sens === 90 ? { x: window.innerHeight - t.clientY, y: t.clientX }
    : sens === -90 ? { x: t.clientY, y: window.innerWidth - t.clientX }
    : { x: t.clientX, y: t.clientY });
  const largeur = () => (sens ? window.innerHeight : window.innerWidth);
  // Distance entre le haut de l'écran de l'appli et le haut de l'élément
  function haut(el) {
    const r = el.getBoundingClientRect();
    return sens === 90 ? r.left : sens === -90 ? window.innerWidth - r.right : r.top;
  }
  function visible(el) {
    const r = el.getBoundingClientRect();
    return !!r.width && r.bottom >= 0 && r.top <= window.innerHeight && r.right >= 0 && r.left <= window.innerWidth;
  }
  // Taille affichée de l'élément, dans le sens de l'appli
  function taille(el) {
    const r = el.getBoundingClientRect();
    return sens ? { width: r.height, height: r.width } : { width: r.width, height: r.height };
  }
  // Chart.js mesure son cadre avec getBoundingClientRect, qui échange largeur et hauteur une fois tourné
  function mesurable(canvas) {
    [canvas, canvas.parentElement].forEach((el) => {
      el.getBoundingClientRect = () => {
        const r = Element.prototype.getBoundingClientRect.call(el);
        return sens ? new DOMRect(r.left, r.top, el.offsetWidth, el.offsetHeight) : r;
      };
    });
    return canvas;
  }

  // ---------------- Défilement au doigt, téléphone couché ----------------
  // Le navigateur ne sait pas faire défiler correctement une zone tournée : on le fait nous-mêmes,
  // avec l'élan après le lâcher. Droit, on ne touche à rien (défilement normal du téléphone).
  let glisse = null, elan = 0, elanStoppe = false;
  function zoneQuiDefile(el, axe) {
    for (; el && el !== html; el = el.parentElement) {
      const st = getComputedStyle(el), o = axe === "y" ? st.overflowY : st.overflowX;
      const reste = axe === "y" ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
      if ((o === "auto" || o === "scroll") && reste > 1) return el;
    }
    return null;
  }
  const defiler = (g, d) => { const p = g.axe === "y" ? "scrollTop" : "scrollLeft", avant = g.zone[p]; g.zone[p] = avant + d; return g.zone[p] !== avant; };
  window.addEventListener("touchstart", (e) => {
    elanStoppe = !!elan; cancelAnimationFrame(elan); elan = 0; glisse = null;
    if (!sens || e.touches.length !== 1) return;
    const d = doigt(e.touches[0]);
    glisse = { cible: e.target, x0: d.x, y0: d.y, axe: null, zone: null, h: [] };
  }, { passive: true });
  window.addEventListener("touchmove", (e) => {
    if (!glisse) return;
    // geste déjà pris par l'appli (retour, feuille « Ajouter »…)
    if (e.defaultPrevented || !sens || e.touches.length !== 1) { glisse = null; return; }
    const d = doigt(e.touches[0]);
    if (!glisse.axe) {
      const dx = Math.abs(d.x - glisse.x0), dy = Math.abs(d.y - glisse.y0);
      if (dx < 8 && dy < 8) return;
      glisse.axe = dy >= dx ? "y" : "x";
      glisse.zone = zoneQuiDefile(glisse.cible, glisse.axe);
      glisse.v = d[glisse.axe];
    }
    if (e.cancelable) e.preventDefault();
    if (!glisse.zone) return;
    const v = d[glisse.axe];
    defiler(glisse, glisse.v - v);
    glisse.v = v;
    glisse.h.push({ v, t: e.timeStamp }); if (glisse.h.length > 12) glisse.h.shift();
  }, { passive: false });
  window.addEventListener("touchend", (e) => {
    const g = glisse; glisse = null;
    // toucher l'écran pendant l'élan l'arrête, sans appuyer sur le bouton qui passait dessous
    if (elanStoppe && !g?.axe && e.cancelable) e.preventDefault();
    if (!g?.zone || g.h.length < 2) return;
    const b = g.h[g.h.length - 1], a = g.h.find((p) => b.t - p.t < 80) || b;
    if (b.t <= a.t || e.timeStamp - b.t > 100) return;   // doigt immobile avant de lâcher : pas d'élan
    let vit = (a.v - b.v) / (b.t - a.t), t0 = performance.now(), reste = 0;   // px par ms
    const pas = (t) => {
      const dt = Math.max(0, Math.min(50, t - t0)); t0 = t;
      reste += vit * dt; vit *= Math.pow(0.998, dt);
      const d = Math.trunc(reste); reste -= d;
      const bute = d && !defiler(g, d);
      elan = !bute && sens && Math.abs(vit) > 0.02 ? requestAnimationFrame(pas) : 0;
    };
    elan = requestAnimationFrame(pas);
  }, { passive: false });
  window.addEventListener("touchcancel", () => { glisse = null; }, { passive: true });

  window.Page = { y, aller, stable, doigt, largeur, haut, visible, taille, mesurable };
})();

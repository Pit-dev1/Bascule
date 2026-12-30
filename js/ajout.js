// =====================================================================
//  BOUTON « + » : ajout rapide depuis n'importe quel écran
//  (pesée, aliment, code-barres, repas prévu, activité, montre)
// =====================================================================
(function () {
  const A = () => window.AppAPI;
  const fond = document.getElementById("feuille-ajout");
  const feuille = fond.querySelector(".feuille");

  let sortie = null;   // fermeture en cours (la feuille redescend)
  function ouvrir(html) {
    if (sortie) finir();
    feuille.innerHTML = `<div class="poignee"></div>${html}`;
    feuille.scrollTop = 0;
    fond.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function finir() {
    clearTimeout(sortie); sortie = null;
    arreter();
    fond.hidden = true;
    fond.classList.remove("sort");
    feuille.style.transform = feuille.style.animation = "";
    feuille.innerHTML = "";
  }
  // La feuille repart par où elle est venue : vers le bas, à la vitesse du doigt s'il l'a lancée
  function fermer(vitesse = 0) {
    if (fond.hidden || sortie) return;
    document.body.style.overflow = "";
    fond.classList.add("sort");
    const y = position();
    feuille.style.animation = "none";
    sortie = setTimeout(finir, 500);              // filet de sécurité si l'animation est coupée
    ressort(y, feuille.offsetHeight + 20, typeof vitesse === "number" ? vitesse : 0, finir);
  }

  // ---------------- Feuille qu'on tire vers le bas ----------------
  const calme = window.matchMedia("(prefers-reduced-motion: reduce)");
  let image = 0;
  const arreter = () => { cancelAnimationFrame(image); image = 0; };
  const poser = (y) => { feuille.style.transform = y ? `translateY(${y}px)` : ""; };
  // position réelle à l'écran, même en pleine animation
  const position = () => { const t = getComputedStyle(feuille).transform; return t === "none" ? 0 : new DOMMatrix(t).m42; };
  // Ressort sans rebond : part de la position et de la vitesse actuelles, peut être rattrapé à tout moment
  function ressort(de, vers, v, fin) {
    arreter();
    if (calme.matches) { poser(vers); fin && fin(); return; }
    const w = 2 * Math.PI / 0.32, x0 = de - vers, b = v + w * x0, t0 = performance.now();
    const pas = (t) => {
      const s = Math.max(0, (t - t0) / 1000), x = (x0 + b * s) * Math.exp(-w * s);
      const arrive = Math.abs(x) < 0.5 || (vers > de && x > 0);
      poser(arrive ? vers : vers + x);
      if (arrive) { image = 0; fin && fin(); } else image = requestAnimationFrame(pas);
    };
    image = requestAnimationFrame(pas);
  }
  let tire = null;
  feuille.addEventListener("touchstart", (e) => {
    tire = null;
    if (sortie || e.touches.length !== 1 || e.target.closest("input, select, textarea")) return;
    tire = { x: e.touches[0].clientX, y: e.touches[0].clientY, actif: false, h: [], t: e.timeStamp };
  }, { passive: true });
  feuille.addEventListener("touchmove", (e) => {
    if (!tire) return;
    const t = e.touches[0], dy = t.clientY - tire.y;
    if (!tire.actif) {
      if (Math.abs(dy) < 8 && Math.abs(t.clientX - tire.x) < 8) return;
      // vers le bas, contenu déjà tout en haut ; sinon c'est un défilement normal
      if (dy <= 0 || Math.abs(t.clientX - tire.x) > dy || feuille.scrollTop > 0) { tire = null; return; }
      const y = position();
      arreter();
      feuille.style.animation = "none";
      Object.assign(tire, { actif: true, y: t.clientY - y, h: [{ v: y - dy, t: tire.t }] });
    }
    if (e.cancelable) e.preventDefault();
    const d = t.clientY - tire.y;
    poser(d >= 0 ? d : -(-d * 60 * 0.55) / (60 + 0.55 * -d));   // vers le haut : ça résiste
    tire.h.push({ v: d, t: e.timeStamp }); if (tire.h.length > 12) tire.h.shift();
  }, { passive: false });
  const lacher = (annule) => {
    const g = tire; tire = null;
    if (!g?.actif) return;
    const b = g.h[g.h.length - 1] || { v: 0, t: 0 }, a = g.h.find((p) => b.t - p.t < 80) || b;
    const v = b.t > a.t ? ((b.v - a.v) / (b.t - a.t)) * 1000 : 0;
    // là où la feuille finirait sur sa lancée : plus de la moitié = on ferme
    if (!annule && position() + (v / 1000) * 499 > feuille.offsetHeight / 2) return fermer(v);
    ressort(position(), 0, v);
  };
  feuille.addEventListener("touchend", () => lacher(false), { passive: true });
  feuille.addEventListener("touchcancel", () => lacher(true), { passive: true });

  // toucher le fond sombre ferme la feuille
  fond.addEventListener("click", (e) => { if (e.target === fond) fermer(); });
  const q = (s) => feuille.querySelector(s);

  // ---------------- Menu principal ----------------
  async function menu() {
    const { etat, aujourdhui, esc, LIEN_SYNCHRO } = A();
    const p = etat.profil, m = (id) => A().mod(id);
    ouvrir(`<h2>Ajouter</h2><div class="doux">Disponible depuis tous les écrans</div>
      <div id="plan-prevu"></div>
      <div class="choix-ajout">
        ${m("poids") ? `<button data-choix="pesee"><span class="ico-tuile t-indigo">${I("scale", 22)}</span>Pesée</button>` : ""}
        ${m("cal") ? `<button data-choix="aliment"><span class="ico-tuile t-indigo">${I("search", 22)}</span>Aliment</button>
        <button data-choix="scan"><span class="ico-tuile t-indigo">${I("barcode", 22)}</span>Code-barres</button>` : ""}
        ${m("sport") ? `<button data-choix="activite"><span class="ico-tuile t-indigo">${I("run", 22)}</span>Activité</button>
        <button data-choix="pas"><span class="ico-tuile t-indigo">${I("walk", 22)}</span>Pas</button>
        <button data-choix="seance"><span class="ico-tuile t-indigo">${I("barbell", 22)}</span>Séance du jour</button>` : ""}
        ${m("sport") || m("cal") || m("poids") ? `<button data-choix="montre"><span class="ico-tuile t-indigo">${I("device-watch", 22)}</span>${A().montreReliee(p) ? "Synchro montre" : "Relier la montre"}</button>` : ""}
        ${(m("repas") || m("cal")) && window.Coach.reglages().eau ? `<button data-choix="eau"><span class="ico-tuile t-indigo">${I("droplet", 22)}</span>Verre d'eau</button>` : ""}
        ${m("repas") ? `<button data-choix="semaine"><span class="ico-tuile t-indigo">${I("calendar-week", 22)}</span>Menus</button><button data-choix="placard"><span class="ico-tuile t-indigo">${I("fridge", 22)}</span>Placard</button>` : ""}
      </div>`);
    const sur = (c, f) => { const b = q(`[data-choix="${c}"]`); if (b) b.onclick = f; };
    sur("pesee", pesee);
    sur("aliment", () => aliment());
    sur("scan", () => aliment(null, true));
    sur("activite", activite);
    sur("pas", () => pas());
    sur("seance", () => aller("#sport"));
    sur("eau", async () => {
      try {
        const v = await window.Coach.ajouterEau(aujourdhui(), window.Coach.VERRE);
        fermer(); A().toast(`Un verre d'eau noté : ${(v / 1000).toLocaleString("fr-FR")} L aujourd'hui`);
        if (location.hash.slice(1) === "" || location.hash === "#accueil") A().router();
      } catch (e) { A().toast(e.message, 5000); }
    });
    sur("semaine", () => aller("#menus-semaine"));
    sur("placard", () => aller("#placard"));
    sur("montre", (e) => {
      fermer();
      if (p.garmin_relie) window.Garmin.synchroniser();
      else if (A().santeActif(p)) location.href = LIEN_SYNCHRO;
      else location.hash = "#profil-appareils";
    });

    // Prochain repas prévu (menus de la semaine) pas encore noté
    try {
      if (!m("repas")) return;
      const auj = aujourdhui(), plan = await window.EcranMenus.repasDuJour(auj);
      const notes = plan ? (await A().DB.journal(auj)).entrees : [];
      const ordre = ["petit_dej", "dejeuner", "collation", "diner"];
      const h = new Date().getHours();
      const debut = h < 10 ? 0 : h < 15 ? 1 : h < 18 ? 2 : 3;
      const prochain = plan && [...ordre.slice(debut), ...ordre.slice(0, debut)].map((t) => plan.find((x) => x.type === t)).find((x) => x && !x.mange && !x.dehors && !x.aucun && !notes.some((e) => e.repas === x.type));
      const zone = q("#plan-prevu");
      if (!prochain || !zone) return;
      zone.innerHTML = `<button class="plan-mange" id="plan-mange"><span class="ico-tuile t-vert">${I("check", 22)}</span>
        <span style="flex:1"><b>J'ai mangé le repas prévu</b><br><span class="doux">${esc(prochain.nom)} · ${prochain.kcal.toLocaleString("fr-FR")} kcal</span></span></button>`;
      q("#plan-mange").onclick = async () => {
        q("#plan-mange").disabled = true;
        if (await window.EcranMenus.noterDepuis(auj, prochain.type)) { fermer(); A().router(); }
      };
    } catch (e) { /* pas de menus : on n'affiche rien */ }
  }

  function aller(hash) { fermer(); if (location.hash === hash) A().router(); else location.hash = hash; }

  // ---------------- Aliment (ouvre l'écran d'ajout du Journal) ----------------
  function aliment(repas, scan) {
    window.EcranRepas.ajoutDirect = { repas: repas || null, scan: !!scan };
    aller("#repas");
  }

  // ---------------- Pesée ----------------
  function pesee() {
    const { etat, aujourdhui, nb, stats, DB, toast } = A();
    const s = stats(), auj = aujourdhui();
    const deja = etat.pesees.find((x) => x.date === auj);
    ouvrir(`<h2>Pesée du jour</h2><div class="doux">Le matin à jeun, après être passé aux toilettes.</div>
      <form id="f-pesee-rapide">
        <label>Poids (kg)</label>
        <input type="number" name="poids" step="0.1" min="30" max="400" inputmode="decimal" required placeholder="${nb(s.actuel)}" value="${deja ? deja.poids : ""}">
        <label>Tour de taille (cm), facultatif</label>
        <input type="number" name="tour_taille" step="0.5" min="40" max="250" inputmode="decimal" value="${deja?.tour_taille || ""}">
        <button class="bouton">Enregistrer</button>
        <button type="button" class="bouton secondaire" id="annuler">Annuler</button>
      </form>`);
    q("#annuler").onclick = () => fermer();
    setTimeout(() => q("[name=poids]")?.focus(), 250);
    q("#f-pesee-rapide").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const d = { date: auj, poids: Number(f.get("poids")) };
      if (f.get("tour_taille")) d.tour_taille = Number(f.get("tour_taille"));
      try {
        await DB.ajouterPesee(d);
        etat.pesees = await DB.listerPesees();
        const ecart = s.actuel - d.poids;
        fermer();
        toast(ecart > 0 ? `Pesée enregistrée : −${nb(ecart)} kg depuis la dernière` : ecart < 0 ? "Pesée enregistrée. Un jour ne fait pas la tendance (eau, sel) : c'est la moyenne sur 7 jours qui compte." : "Pesée enregistrée.");
        A().router();
      } catch (err) { toast("Erreur : " + err.message, 5000); }
    };
  }

  // ---------------- Activité (marche, vélo…) ----------------
  function activite() {
    const { aujourdhui, DB, toast, rafraichirActivites } = A();
    ouvrir(`<h2>Activité</h2><div class="doux">Marche, vélo, natation… faite en plus du programme.</div>
      <form id="f-act-rapide">
        <label>Activité</label>
        <select name="act">${window.Calories.ACTIVITES_LIBRES.filter((a) => !a.cache).map((a) => `<option value="${a.id}">${a.nom}</option>`).join("")}</select>
        <label>Durée (minutes)</label>
        <input name="min" type="number" min="1" max="600" value="30" inputmode="numeric" required>
        <button class="bouton">Ajouter</button>
        <button type="button" class="bouton secondaire" id="annuler">Annuler</button>
      </form>`);
    q("#annuler").onclick = () => fermer();
    q("#f-act-rapide").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target), act = window.Calories.ACTIVITES_LIBRES.find((a) => a.id === f.get("act"));
      try {
        await DB.ajouterActivite({ date: aujourdhui(), type: act.id, nom: act.nom, minutes: Number(f.get("min")) || 30, met: act.met });
        await rafraichirActivites();
        fermer();
        toast("Activité ajoutée");
        A().router();
      } catch (err) { toast("Erreur : " + err.message, 5000); }
    };
  }

  // ---------------- Pas faits sans la montre (ajout à la main) ----------------
  function pas(jour) {
    const { etat, aujourdhui, ajouterJours, dateFr, DB, toast, rafraichirActivites } = A();
    const auj = aujourdhui(), date = jour || auj;
    const s = (etat.sante || []).find((x) => x.date === date) || {};
    const fr = (n) => Number(n || 0).toLocaleString("fr-FR");
    ouvrir(`<h2>Ajouter des pas</h2><div class="doux">Des pas faits sans ta montre (par exemple avec l'iPhone seul). Ils s'ajoutent à ceux de la montre et ne sont pas effacés par la synchro.</div>
      <form id="f-pas">
        <label>Jour</label>
        <input type="date" name="date" value="${date}" max="${auj}" min="${ajouterJours(auj, -60)}" required>
        <p class="doux" style="margin:8px 0 0">${dateFr(date, { weekday: "long", day: "numeric", month: "long" })} : montre <b>${fr(s.pas_montre)}</b> · ajoutés à la main <b>${fr(s.pas_ajoutes)}</b> · total <b>${fr(s.pas)}</b></p>
        <label>Pas à ajouter</label>
        <input name="n" type="number" min="1" max="100000" step="1" inputmode="numeric" required placeholder="ex. 4500">
        <button class="bouton">Ajouter</button>
        ${s.pas_ajoutes ? `<button type="button" class="bouton secondaire" id="pas-zero">Retirer les ${fr(s.pas_ajoutes)} pas ajoutés</button>` : ""}
        <button type="button" class="bouton secondaire" id="annuler">Annuler</button>
      </form>`);
    q("#annuler").onclick = () => fermer();
    q("[name=date]").onchange = (e) => { if (e.target.value) pas(e.target.value); };
    setTimeout(() => q("[name=n]")?.focus(), 250);
    const enregistrer = async (n, message) => {
      try {
        await DB.ajouterPas(q("[name=date]").value || date, n);
        await rafraichirActivites();
        fermer();
        toast(message);
        A().router();
      } catch (err) { toast("Erreur : " + err.message, 6000); }
    };
    q("#pas-zero") && (q("#pas-zero").onclick = () => enregistrer(-s.pas_ajoutes, "Pas ajoutés retirés"));
    q("#f-pas").onsubmit = (e) => {
      e.preventDefault();
      const n = Math.round(Number(new FormData(e.target).get("n")));
      if (n > 0) enregistrer(n, `${fr(n)} pas ajoutés`);
    };
  }

  document.getElementById("bouton-plus").addEventListener("click", menu);
  window.Ajout = { menu, fermer, pesee, aliment, activite, pas };
})();

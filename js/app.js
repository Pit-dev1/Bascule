// =====================================================================
//  INTERFACE DE L'APPLICATION (écrans, formulaires, graphiques)
// =====================================================================

(function () {
  const C = window.APP_CONFIG, P = window.Programme, DB = window.DB;
  // mouvements d'un circuit (ex. cardio doux) : chacun avec sa petite animation
  function circuitHTML(id) {
    const ex = (window.EXERCICES || []).find((x) => x.id === id);
    if (!ex?.sequence) return "";
    return `<div class="circuit"><div class="doux">Les mouvements du circuit, 1 min chacun :</div><div class="circuit-liste">${ex.sequence.map(([nom, , g]) => `
      <div class="circuit-mvt">${g && window.Gestes?.existe(g) ? window.Gestes.figure(g, 72) : ""}<span>${esc(nom)}</span></div>`).join("")}</div></div>`;
  }
  const ecran = document.getElementById("ecran");
  const etat = { user: null, profil: null, pesees: [], seances: [], dateSport: null, lieuSport: null, graphes: [] };

  const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  const JOURS_COURTS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
  const LIMITATIONS = { genoux: "Genoux", dos: "Dos", epaules: "Épaules", poignets: "Poignets" };
  const NIVEAUX = {
    sedentaire: "Sédentaire : je ne fais pas de sport",
    debutant: "Débutant : je marche / bouge un peu",
    intermediaire: "Intermédiaire : sport 1-2 fois/semaine",
    confirme: "Confirmé : sport régulier",
  };

  // ---------------- Petits outils ----------------
  const $ = (s) => ecran.querySelector(s);
  const $$ = (s) => [...ecran.querySelectorAll(s)];
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nb = (v, d = 1) => (v == null || isNaN(v) ? "—" : Number(v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const signe = (v, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + nb(Math.abs(v), d);
  const aujourdhui = () => P.iso(new Date());
  const dateFr = (s, opts = { day: "numeric", month: "short", year: "numeric" }) => new Date(s + "T12:00:00").toLocaleDateString("fr-FR", opts);
  const ajouterJours = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return P.iso(d); };
  const joursEntre = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);

  function toast(msg, ms = 2800) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
  }
  function detruireGraphes() { etat.graphes.forEach((g) => g.destroy()); etat.graphes = []; }

  // ---------------- Données calculées ----------------
  function points() {
    const p = etat.profil;
    const liste = [{ date: p.date_depart, poids: Number(p.poids_depart), depart: true }];
    etat.pesees.forEach((x) => { if (x.date !== p.date_depart) liste.push({ ...x, poids: Number(x.poids) }); });
    return liste.sort((a, b) => a.date.localeCompare(b.date));
  }
  function stats() {
    const p = etat.profil, pts = points();
    const dernier = pts[pts.length - 1];
    const depart = Number(p.poids_depart), objectif = Number(p.poids_objectif), actuel = dernier.poids;
    const perdu = depart - actuel;
    // Pesée quotidienne : le poids d'un jour bouge avec l'eau et le sel, la tendance se lit
    // sur la moyenne des 7 derniers jours (dès 3 pesées dans la fenêtre)
    const fen = pts.filter((x) => !x.depart && x.date > ajouterJours(dernier.date, -7));
    const moy7 = fen.length >= 3 ? fen.reduce((t, x) => t + x.poids, 0) / fen.length : null;
    const refDate = moy7 != null ? ajouterJours(dernier.date, -3) : dernier.date;
    // Le rythme se compte depuis le début avec Bascule (1re pesée faite dans l'appli),
    // pas depuis une date de départ plus ancienne saisie à l'inscription : c'est là que
    // le sport et le suivi ont commencé.
    const inscrit = p.created_at ? String(p.created_at).slice(0, 10) : null;
    const debut = (inscrit && inscrit > p.date_depart && pts.find((x) => !x.depart && x.date >= inscrit)) || pts[0];
    const semaines = Math.max(joursEntre(debut.date, refDate) / 7, 0);
    const rythme = semaines >= 1 ? (debut.poids - (moy7 ?? actuel)) / semaines : null;
    const reste = actuel - objectif;
    const progression = depart > objectif ? Math.min(100, Math.max(0, (perdu / (depart - objectif)) * 100)) : 0;
    let dateObjectif = null;
    if (rythme > 0.05 && reste > 0) dateObjectif = ajouterJours(dernier.date, Math.round((reste / rythme) * 7));
    const imc = P.imc(actuel, p.taille_cm);
    return { pts, dernier, debutRythme: debut.depart ? null : debut.date, depart, objectif, actuel, moy7, nbMoy7: fen.length, perdu, pourcent: (perdu / depart) * 100, semaines, rythme, reste, progression, dateObjectif, imc, imcDepart: P.imc(depart, p.taille_cm) };
  }
  // Pesée tous les matins : aujourd'hui tant qu'elle n'est pas notée, sinon demain
  function prochainePesee() {
    const auj = aujourdhui();
    return etat.pesees.some((x) => x.date === auj) ? ajouterJours(auj, 1) : auj;
  }
  function badges(s) {
    const liste = [];
    [1, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50].forEach((k) => { if (s.depart - k > s.objectif - 0.01) liste.push({ nom: `−${nb(k, k % 1 ? 1 : 0)} kg`, ok: s.perdu >= k }); });
    [5, 10, 15, 20].forEach((pc) => liste.push({ nom: `−${pc} % du poids`, ok: s.pourcent >= pc }));
    [40, 35, 30, 25].forEach((seuil) => { if (s.imcDepart >= seuil) liste.push({ nom: `IMC sous ${seuil}`, ok: s.imc < seuil }); });
    liste.push({ nom: "Objectif atteint", ok: s.reste <= 0 });
    return liste;
  }

  // ---------------- Position de défilement ----------------
  // Chaque onglet garde sa position. Elle est oubliée après 10 min sans y revenir,
  // et l'appli remonte en haut si on la quitte plus de 15 min (autre appli, veille).
  const Defil = { pos: {}, page: null, verrou: false, quitteA: 0 };
  const OUBLI_ONGLET = 10 * 60e3, OUBLI_APPLI = 15 * 60e3;
  window.addEventListener("scroll", () => { if (Defil.page && !Defil.verrou && Page.stable()) Defil.pos[Defil.page] = { y: Page.y(), t: Date.now() }; }, { passive: true, capture: true });
  // Remet la page à la hauteur y, en réessayant tant que le contenu (chargé après coup) n'est pas assez haut
  function restaurerDefil(y) {
    Defil.verrou = true;
    let essais = 0;
    const aller = () => {
      Page.aller(y);
      if (Math.abs(Page.y() - y) > 2 && essais++ < 40) return setTimeout(aller, 50);
      Defil.verrou = false;
      if (Defil.page) Defil.pos[Defil.page] = { y: Page.y(), t: Date.now() };
    };
    requestAnimationFrame(aller);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { Defil.quitteA = Date.now(); return; }
    if (Defil.quitteA && Date.now() - Defil.quitteA > OUBLI_APPLI) { Defil.pos = {}; Page.aller(0); }
  });

  // ---------------- Pas de zoom ----------------
  // L'iPhone peut ignorer user-scalable=no : on annule aussi le pincement lui-même.
  // (le double-tap est coupé par touch-action dans style.css)
  ["gesturestart", "gesturechange"].forEach((nom) => document.addEventListener(nom, (e) => e.preventDefault(), { passive: false }));
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });

  // ---------------- Navigation ----------------
  // 4 onglets en bas (+ le bouton « + » au centre). Chaque page (le #… de l'adresse)
  // appartient à un onglet ; certains onglets ont des sous-onglets en haut.
  const ONGLET_DE = (page) =>
    page === "accueil" ? "accueil"
    : ["repas", "analyse", "courses", "placard"].includes(page) || page.startsWith("menus") ? "manger"
    : ["sport", "guidee", "chrono", "carnet", "activite"].includes(page) ? "bouger"
    : ["poids", "bilan", "regularite"].includes(page) ? "progres"
    : page.startsWith("profil") ? "profil" : "accueil";
  const SOUS_ONGLETS = {
    manger: [["menus-semaine", "Semaine", (pg) => pg.startsWith("menus")], ["repas", "Journal", (pg) => pg === "repas" || pg === "analyse"], ["courses", "Courses"], ["placard", "Placard"]],
    bouger: [["sport", "Séance", (pg) => pg === "sport" || pg === "guidee" || pg === "chrono" || pg === "carnet"], ["activite", "Activité"]],
    progres: [["poids", "Poids"], ["bilan", "Bilan"], ["regularite", "Régularité"]],
  };
  const TITRES = { manger: "Manger", bouger: "Bouger", progres: "Progrès", profil: "Moi" };

  // ---------------- Objectifs choisis (modules) ----------------
  // poids = suivi du poids, sport = séances et activité, repas = menus/courses/placard, cal = journal des calories.
  // profils.modules vide (pas encore choisi, ou base pas à jour) = tout est affiché.
  const MODULES = [
    { id: "poids", icone: "scale", titre: "Suivre mon poids", info: "Pesées, courbe, objectif de poids", t: "t-indigo" },
    { id: "sport", icone: "run", titre: "Bouger plus", info: "Séances guidées, pas, montre Garmin", t: "t-indigo" },
    { id: "repas", icone: "chef-hat", titre: "Avoir mes menus tout prêts", info: "Menus de la semaine, courses, placard", t: "t-indigo" },
    { id: "cal", icone: "flame", titre: "Compter mes calories", info: "Journal des repas, code-barres, objectif du jour", t: "t-indigo" },
  ];
  const modulesChoisis = (p = etat.profil) => Array.isArray(p?.modules) && p.modules.length ? p.modules : MODULES.map((m) => m.id);
  const mod = (id, p) => modulesChoisis(p).includes(id);
  // sous-onglet visible selon les objectifs
  const SOUS_MODULE = { "menus-semaine": () => mod("repas"), repas: () => mod("cal"), analyse: () => mod("cal"), courses: () => mod("repas"), placard: () => mod("repas"), sport: () => mod("sport"), activite: () => mod("sport"), poids: () => mod("poids"), bilan: () => true, regularite: () => mod("cal") || mod("sport") };
  const sousOnglets = (onglet) => (SOUS_ONGLETS[onglet] || []).filter(([pg]) => (SOUS_MODULE[pg] || (() => true))());
  function majBarre() {
    const vis = {
      accueil: true,
      manger: mod("repas") || mod("cal"),
      bouger: mod("sport"),
      progres: mod("poids") || mod("cal") || mod("sport"),
    };
    vis.profil = Object.values(vis).filter(Boolean).length < 4;   // « Moi » prend la place libre
    const liens = [...document.querySelectorAll(".onglets a[data-onglet]")];
    liens.forEach((a) => {
      a.hidden = !vis[a.dataset.onglet];
      const sous = sousOnglets(a.dataset.onglet);
      if (sous.length) a.setAttribute("href", "#" + sous[0][0]);
    });
    // le « + » reste au milieu des onglets visibles
    const visibles = liens.filter((a) => !a.hidden), moitie = Math.ceil(visibles.length / 2);
    visibles.forEach((a, i) => (a.style.order = i < moitie ? i : i + 1));
    const plus = document.getElementById("bouton-plus");
    if (plus) plus.style.order = moitie;
  }
  function majEntete(page) {
    const onglet = ONGLET_DE(page), p = etat.profil;
    const titre = document.getElementById("titre-appli"), sur = document.getElementById("sur-titre");
    if (onglet === "accueil") { titre.textContent = "Aujourd'hui"; sur.textContent = dateFr(aujourdhui(), { weekday: "long", day: "numeric", month: "long" }); }
    else {
      titre.textContent = TITRES[onglet];
      if (onglet === "profil") sur.innerHTML = `<a href="#accueil" class="lien-retour">‹ Aujourd'hui</a>`;
      else sur.textContent = dateFr(aujourdhui(), { weekday: "long", day: "numeric", month: "long" });
    }
    const av = document.getElementById("avatar");
    av.hidden = onglet === "profil";
    av.textContent = (p.prenom || "?").trim().charAt(0).toUpperCase();
    majBarre();
    const sous = sousOnglets(onglet), nav = document.getElementById("sous-onglets");
    nav.hidden = sous.length < 2;
    if (sous.length > 1) nav.innerHTML = sous.map(([pg, nom, actif]) => `<a href="#${pg}" class="${(actif ? actif(page) : pg === page) ? "actif" : ""}">${nom}</a>`).join("");
    document.querySelectorAll(".onglets a").forEach((a) => a.classList.toggle("actif", a.dataset.onglet === onglet));
  }

  // Bouton « Enregistrer » de l'en-tête : relié au formulaire de la page (attribut form),
  // il reste visible en haut pendant le défilement. Sans formId : bouton caché.
  function boutonEnregistrer(formId, texte = "Enregistrer") {
    const b = document.getElementById("bouton-enregistrer");
    if (!b) return;
    b.hidden = !formId;
    if (formId) { b.setAttribute("form", formId); b.textContent = texte; } else b.removeAttribute("form");
  }

  async function router() {
    boutonEnregistrer(null);
    detruireGraphes();
    if (window.Chrono?.actif) window.Chrono.actif.vue = null;  // le chrono continue en fond
    window.Ajout?.fermer();
    if (!etat.user) return ecranConnexion();
    if (!etat.profil) { document.body.classList.remove("sans-entete"); return ecranProfil(true); }
    let page = (location.hash || "#accueil").slice(1);
    // objectifs jamais choisis : on les demande une fois (tout est coché d'avance)
    if (page === "objectifs" || (!Array.isArray(etat.profil.modules) && "modules" in etat.profil && !sessionStorage.getItem("objectifs_plus_tard"))) return ecranObjectifs(page === "objectifs");
    document.getElementById("onglets").hidden = false;
    document.body.classList.remove("sans-entete");
    majEntete(page);
    // même écran redessiné (action, changement de séance, retour dans l'appli) : on garde la position
    const memo = Defil.pos[page];
    const cible = Defil.page === page ? Page.y() : memo && Date.now() - memo.t < OUBLI_ONGLET ? memo.y : 0;
    Defil.verrou = true;
    Defil.page = page;
    ({ accueil: ecranAccueil, poids: ecranPoids, regularite: ecranRegularite, sport: ecranSport, chrono: ecranChrono, activite: ecranActivite, guidee: ecranGuidee, carnet: ecranCarnet, repas: () => window.EcranRepas.afficher(), analyse: () => window.Analyse.ecranSemaine(), courses: () => window.EcranCourses.afficher(), placard: () => window.EcranCourses.placard(), menus: () => window.EcranMenus.afficher(), "menus-questionnaire": () => window.EcranMenus.questionnaire(false), "menus-semaine": () => window.EcranMenus.ecranSemaine(), bilan: () => window.EcranBilan.afficher(), profil: () => ecranProfil(false) }[page] || (page.startsWith("profil-") ? () => ecranProfil(false, page.slice(7)) : ecranAccueil))();
    CH.majBarre(CH.actif);
    restaurerDefil(cible);
  }
  window.addEventListener("hashchange", router);

  // ---------------- Retour arrière : flèche en haut + glisser depuis le bord gauche ----------------
  // On ne remonte jamais l'historique du téléphone (ça pourrait renvoyer dans un autre onglet) :
  // on « appuie » sur le bouton retour de la page affichée (‹ Ma semaine, ‹ Retour, ‹ Profil…).
  // À la racine d'un onglet il n'y en a pas : pas de flèche, et le glissement ne fait rien.
  function cibleRetour() {
    const visible = (el) => el && el.offsetParent !== null;
    for (const el of ecran.querySelectorAll("#retour, a.lien-retour, .ligne > .bouton.secondaire")) {
      if (!visible(el)) continue;
      if (el.id === "retour" || el.classList.contains("lien-retour") || /^‹\s*\S/.test(el.textContent.trim())) return el;
    }
    const sur = document.querySelector("#sur-titre .lien-retour");  // Profil › Aujourd'hui
    return visible(sur) ? sur : null;
  }
  const btnRetour = document.getElementById("bouton-retour");
  btnRetour.onclick = () => cibleRetour()?.click();
  let majRetourPrevue = false;
  function majRetour() {
    majRetourPrevue = false;
    const c = cibleRetour();
    const cache = !c || document.body.classList.contains("sans-entete");
    if (btnRetour.hidden !== cache) btnRetour.hidden = cache;   // ne change que si besoin (sinon boucle avec l'observateur)
    const nom = c ? c.textContent.replace("‹", "").trim() || "Retour" : "Retour";
    if (btnRetour.getAttribute("aria-label") !== nom) btnRetour.setAttribute("aria-label", nom);
  }
  // les pages filles (recette, détail d'un repas…) s'affichent sans changer d'adresse : on surveille l'écran
  new MutationObserver(() => { if (!majRetourPrevue) { majRetourPrevue = true; requestAnimationFrame(majRetour); } })
    .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });

  // Glisser le doigt depuis le bord gauche de l'écran vers la droite = retour
  const indic = document.getElementById("indic-retour");
  // Vitesse du doigt (px/s) sur les 80 dernières ms, et distance qu'il parcourrait sur sa lancée
  const vitesse = (h) => { const b = h[h.length - 1], a = h.find((p) => b.t - p.t < 80) || b; return b.t > a.t ? ((b.v - a.v) / (b.t - a.t)) * 1000 : 0; };
  const lancee = (v) => (v / 1000) * 0.995 / (1 - 0.995);
  const BORD = 30, SEUIL = () => Math.min(110, Page.largeur() * 0.3);
  let geste = null;
  function poserGeste(dx, anim) {
    const t = anim ? "transform .22s cubic-bezier(.22, 1, .36, 1), opacity .22s cubic-bezier(.22, 1, .36, 1)" : "none";
    ecran.style.transition = indic.style.transition = t;
    ecran.style.transform = dx ? `translateX(${dx}px)` : "";
    document.documentElement.classList.toggle("glisse-retour", !!dx);
    const p = Math.min(1, dx / SEUIL());
    indic.style.transform = `translateX(${Math.min(dx, SEUIL()) * 0.6 + 4}px) scale(${0.7 + 0.3 * p})`;
    indic.style.opacity = dx ? String(p) : "0";
    indic.style.background = p >= 1 ? "" : "var(--doux)";
  }
  document.addEventListener("touchstart", (e) => {
    geste = null;
    if (e.touches.length !== 1) return;
    const d = Page.doigt(e.touches[0]);
    if (d.x > BORD) return;
    if (document.body.classList.contains("sans-entete") || !document.getElementById("feuille-ajout").hidden) return;
    const cible = cibleRetour();
    if (cible) geste = { x0: d.x, y0: d.y, dx: 0, sens: null, cible, h: [{ v: 0, t: e.timeStamp }] };
  }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (!geste) return;
    const t = Page.doigt(e.touches[0]), dx = t.x - geste.x0, dy = t.y - geste.y0;
    if (geste.sens === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      geste.sens = dx > Math.abs(dy) ? "h" : "v";      // vers la droite et plutôt à l'horizontale
      if (geste.sens === "v") { geste = null; return; }
    }
    e.preventDefault();                                  // la page ne défile pas pendant le geste
    geste.dx = Math.max(0, dx);
    geste.h.push({ v: dx, t: e.timeStamp }); if (geste.h.length > 12) geste.h.shift();
    poserGeste(geste.dx * 0.85, false);
  }, { passive: false });
  function finGeste() {
    if (!geste) return;
    const g = geste; geste = null;
    if (g.sens !== "h") return;
    // un petit coup rapide suffit ; revenir en arrière avant de lâcher annule
    const v = g.dx && g.h.length ? vitesse(g.h) : 0;
    if (v < -200 || g.dx + lancee(v) < SEUIL()) { poserGeste(0, true); return; }
    poserGeste(Page.largeur() * 0.5, true);
    ecran.style.opacity = "0.3";
    setTimeout(() => {
      g.cible.click();
      ecran.style.transition = indic.style.transition = "none";
      ecran.style.transform = ecran.style.opacity = "";
      indic.style.opacity = "0";
      document.documentElement.classList.remove("glisse-retour");
    }, 150);
  }
  document.addEventListener("touchend", finGeste, { passive: true });
  document.addEventListener("touchcancel", () => { if (geste) { geste = { ...geste, dx: 0 }; finGeste(); } }, { passive: true });

  async function chargerDonnees() {
    etat.profil = await DB.lireProfil();
    if (etat.profil) [etat.pesees, etat.seances, etat.activites, etat.sante] = await Promise.all([DB.listerPesees(), DB.listerSeances(), chargerActivites(), chargerSante()]);
  }

  // ================================================================
  //  CONNEXION
  // ================================================================
  function ecranConnexion(mode = "connexion") {
    document.getElementById("onglets").hidden = true;
    document.body.classList.add("sans-entete");
    const peutCreer = C.inscriptionOuverte || DB.modeDemo;
    ecran.innerHTML = `
      <div class="connexion">
        <div class="centre"><img src="icone.svg" alt="" class="logo-connexion"><h2 class="nom-connexion">${esc(C.nomAppli)}</h2>
        <p class="doux">${mode === "inscription" ? "Crée ton compte" : "Connecte-toi pour suivre ta progression"}</p></div>
        ${DB.modeDemo ? `<div class="alerte">Mode démo : les données restent uniquement sur cet appareil. Renseigne Supabase dans <b>js/config.js</b> pour la vraie version en ligne.</div>` : ""}
        <form class="carte" id="f-cnx">
          <label>Adresse e-mail (identifiant)</label>
          <input type="email" name="email" autocomplete="username" required>
          <label>Mot de passe</label>
          <input type="password" name="mdp" autocomplete="${mode === "inscription" ? "new-password" : "current-password"}" minlength="6" required>
          ${mode === "inscription" ? `
            <label>Confirme le mot de passe</label>
            <input type="password" name="mdp2" autocomplete="new-password" minlength="6" required>
            ${!DB.modeDemo && (C.demanderCodeInvitation ?? true) ? `<label>Code d'invitation (donné par l'administrateur)</label>
            <input name="code" autocomplete="off" autocapitalize="characters" required>` : ""}` : ""}
          <label class="voir-mdp"><input type="checkbox" class="afficher-mdp"> Afficher le mot de passe</label>
          <button class="bouton">${mode === "inscription" ? "Créer mon compte" : "Se connecter"}</button>
          <p class="rouge" id="err"></p>
        </form>
        <div class="centre">
          ${peutCreer ? `<button class="lien" id="bascule">${mode === "inscription" ? "J'ai déjà un compte" : "Créer un compte"}</button><br>` : ""}
          ${!DB.modeDemo && mode === "connexion" ? `<button class="lien" id="oubli">Mot de passe oublié ?</button>` : ""}
        </div>
      </div>`;
    $("#f-cnx").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      try {
        if (mode === "inscription" && f.get("mdp") !== f.get("mdp2")) throw new Error("Les deux mots de passe ne sont pas identiques.");
        etat.user = mode === "inscription"
          ? await DB.inscription(f.get("email").trim(), f.get("mdp"), { code_invitation: (f.get("code") || "").trim().toUpperCase() })
          : await DB.connexion(f.get("email").trim(), f.get("mdp"));
        await chargerDonnees();
        location.hash = "#accueil"; router();
      } catch (err) { $("#err").textContent = traduireErreur(err.message); }
    };
    $("#bascule") && ($("#bascule").onclick = () => ecranConnexion(mode === "inscription" ? "connexion" : "inscription"));
    $("#oubli") && ($("#oubli").onclick = async () => {
      const email = $("[name=email]").value;
      if (!email) return ($("#err").textContent = "Saisis d'abord ton adresse e-mail.");
      try { await DB.motDePasseOublie(email); toast("E-mail de réinitialisation envoyé."); } catch (err) { $("#err").textContent = err.message; }
    });
  }
  function traduireErreur(m) {
    if (/Invalid login/i.test(m)) return "Identifiant ou mot de passe incorrect.";
    if (/Email not confirmed/i.test(m)) return "Adresse e-mail pas encore confirmée (regarde tes e-mails).";
    if (/Signups not allowed/i.test(m)) return "Les inscriptions sont fermées : demande un compte à l'administrateur.";
    if (/Database error saving new user|CODE_INVITATION/i.test(m)) return "Code d'invitation incorrect.";
    if (/already registered|already exists/i.test(m)) return "Un compte existe déjà avec cette adresse : connecte-toi.";
    if (/Password should be/i.test(m)) return "Mot de passe trop court (6 caractères minimum).";
    if (/rate limit/i.test(m)) return "Trop de tentatives, réessaie dans quelques minutes.";
    return m;
  }

  // ================================================================
  //  ACCUEIL
  // ================================================================
  const lundiDe = (d) => ajouterJours(d, -((new Date(d + "T12:00:00").getDay() + 6) % 7));
  const sportFait = (j) => etat.seances.some((x) => x.date === j && x.terminee) || activitesDu(j).length > 0;
  // Minutes de sport du jour : séance validée + séances libres / minutes de la montre (addition)
  const minutesSport = (j) => (etat.seances.find((x) => x.date === j && x.terminee)?.duree_min || 0) + activitesRetenuesDu(j).reduce((t, a) => t + Number(a.minutes || 0), 0);
  const enduranceDu = (j) => cardioFait(j)?.minutes || 0;

  function prochaineEtape(s) {
    const cands = [];
    [1, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50].forEach((k) => cands.push({ nom: `−${nb(k, k % 1 ? 1 : 0)} kg`, poids: s.depart - k }));
    [5, 10, 15, 20].forEach((pc) => cands.push({ nom: `−${pc} %`, poids: s.depart * (1 - pc / 100) }));
    return cands.filter((c) => c.poids < s.actuel - 0.01 && c.poids > s.objectif - 0.01).sort((a, b) => b.poids - a.poids)[0] || null;
  }

  function ecranAccueil() {
    const p = etat.profil, s = stats();
    const pesee = prochainePesee(), auj = aujourdhui();
    const lieu = etat.lieuSport || p.lieu || "maison";
    const seance = P.seanceDuJour(p, auj, s.actuel, lieu, { ...choixDuJour(auj, lieu).actuel, cardioFait: cardioFait(auj), renfoFait: renfoFait(auj) });
    const faite = etat.seances.find((x) => x.date === auj && x.terminee);
    const rapide = s.rythme && s.rythme > C.rythmeMaxConseille;
    const joursSport = p.jours_sport || [1, 3, 5];
    const peseeAujourdhui = pesee === auj && !etat.pesees.some((x) => x.date === auj);

    // Prochaine séance si aujourd'hui = repos ou déjà faite
    let prochaine = null;
    if (seance.type === "repos" || faite) {
      for (let i = 1; i <= 7; i++) {
        const j = ajouterJours(auj, i);
        if (joursSport.includes(new Date(j + "T12:00:00").getDay())) { prochaine = { date: j, s: P.seanceDuJour(p, j, s.actuel, lieu, {}) }; break; }
      }
    }
    const sante = (etat.sante || []).find((x) => x.date === auj);
    const lienMontre = montreReliee(p) ? LIEN_SYNCHRO : "#profil-appareils";
    const objPas = C.objectifPas || OBJECTIF_PAS;
    const pts = s.pts, der = pts[pts.length - 1], avant = pts[pts.length - 2];
    const dPoids = avant ? der.poids - avant.poids : null;

    const mPoids = mod("poids"), mSport = mod("sport"), mRepas = mod("repas"), mCal = mod("cal");
    // Cartes d'Aujourd'hui : chacune selon les objectifs, dans l'ordre choisi (Personnaliser)
    const blocs = {
      calories: mCal && `<a class="carte mise-en-avant carte-lien hero" href="#repas" id="hero">
        <div class="hero-anneau">${anneauHero(0, "…", "kcal restantes")}</div>
        <div style="flex:1;min-width:0"><div class="doux">Objectif du jour</div><div class="moyen">…</div></div>
      </a>`,
      pas: mSport && `<a class="carte carte-lien petite-carte" href="${lienMontre}"${montreReliee(p) ? " data-synchro" : ""}>
          <div class="ligne-ico"><div class="ico-tuile petite t-indigo">${I("walk", 20)}</div><div><div class="doux">Pas</div><b>${sante?.pas ? Number(sante.pas).toLocaleString("fr-FR") : "—"}</b></div></div>
          <div class="mini-barre"><div style="width:${Math.min(100, ((sante?.pas || 0) / objPas) * 100)}%"></div></div>
          <div class="doux" style="margin-top:4px">${sante?.pas ? `objectif ${objPas.toLocaleString("fr-FR")}` : montreReliee(p) ? "synchroniser la montre" : "relier ma montre"}</div>
        </a>`,
      poids: mPoids && `<a class="carte carte-lien petite-carte" href="#poids">
          <div class="ligne-ico"><div class="ico-tuile petite t-indigo">${I("scale", 20)}</div><div><div class="doux">Poids</div><b>${nb(s.actuel)} kg</b></div></div>
          ${dPoids == null ? `<div class="doux" style="margin-top:12px">objectif ${nb(s.objectif)} kg</div>` : `<div class="${dPoids <= 0 ? "vert-gras" : "orange-gras"}">${dPoids <= 0 ? "▼" : "▲"} ${nb(Math.abs(dPoids))} kg</div>`}
          <div class="doux" style="margin-top:2px">${peseeAujourdhui ? "pesée à faire ce matin" : der.date === auj ? "pesé aujourd'hui" : "depuis la pesée d'avant"}</div>
        </a>`,
      ...((mRepas || mCal) ? window.Coach.blocs() : {}),
      journee: (mRepas || mCal || mSport) && `<div class="titre-section"><h2>Ma journée</h2>${mRepas ? `<a href="#menus-semaine">Voir la semaine ›</a>` : ""}</div>
      <div class="carte frise" id="frise"><p class="doux" style="margin:0">Chargement…</p></div>`,
    };
    const pref = prefsAccueil();
    const ordre = pref.ordre.filter((id) => blocs[id] && !pref.caches.includes(id));
    // deux petites cartes qui se suivent (pas, poids) : côte à côte
    let html = "";
    for (let i = 0; i < ordre.length; i++) {
      const id = ordre[i], petit = (x) => x === "pas" || x === "poids";
      if (petit(id) && petit(ordre[i + 1])) { html += `<div class="grille">${blocs[id]}${blocs[ordre[i + 1]]}</div>`; i++; }
      else html += blocs[id];
      if ((id === "poids" || ordre[i] === "poids") && mPoids) html += alertesPoids();
    }
    if (!ordre.includes("poids") && mPoids) html += alertesPoids();
    function alertesPoids() {
      return `${peseeAujourdhui ? `<div class="carte ligne-ico"><div class="ico-tuile t-indigo">${I("scale", 22)}</div><div style="flex:1"><b>Pesée du matin</b><div class="doux">À jeun, avant le petit-déjeuner. Chaque jour, c'est la moyenne qui compte.</div></div><button class="bouton petit" id="peser" style="flex:none">Me peser</button></div>` : ""}
      ${rapide ? `<div class="alerte">Ta perte moyenne dépasse ${nb(C.rythmeMaxConseille)} kg/semaine. C'est motivant, mais pense à en parler à ton médecin pour préserver ta masse musculaire.</div>` : ""}`;
    }
    ecran.innerHTML = `${html}
      <div class="carte message-jour" id="message-jour" hidden></div>
      <button class="lien centre" id="perso-accueil" style="display:block;margin:16px auto 0">${I("settings", 16)} Personnaliser cet écran</button>`;
    $("#perso-accueil").onclick = () => personnaliserAccueil(blocs);

    $("#peser") && ($("#peser").onclick = () => window.Ajout.pesee());
    remplirAccueil({ p, s, auj, seance, faite, peseeAujourdhui, prochaine });
    if (mRepas || mCal) window.Coach.remplirAccueil();
  }

  // Préférences de l'écran Aujourd'hui (gardées sur l'appareil)
  const CARTES_ACCUEIL = { calories: "Calories du jour", conseil: "Conseil du jour", pas: "Pas", poids: "Poids", eau: "Eau", journee: "Ma journée (repas et séance)", defis: "Défis de la semaine" };
  function prefsAccueil() {
    let v = {};
    try { v = JSON.parse(localStorage.getItem("accueil_cartes") || "{}"); } catch (e) {}
    const ordre = (v.ordre || []).filter((id) => CARTES_ACCUEIL[id]);
    // une carte nouvelle (pas encore dans l'ordre enregistré) prend sa place d'origine
    const defaut = Object.keys(CARTES_ACCUEIL);
    defaut.forEach((id, i) => {
      if (ordre.includes(id)) return;
      const avant = defaut.slice(0, i).reverse().find((x) => ordre.includes(x));
      ordre.splice(avant ? ordre.indexOf(avant) + 1 : 0, 0, id);
    });
    return { ordre, caches: (v.caches || []).filter((id) => CARTES_ACCUEIL[id]) };
  }
  function personnaliserAccueil(blocs) {
    const pref = prefsAccueil();
    const sauver = () => localStorage.setItem("accueil_cartes", JSON.stringify(pref));
    const dispo = pref.ordre.filter((id) => blocs[id]);
    const dessiner = () => {
      const liste = pref.ordre.filter((id) => blocs[id]);
      ecran.innerHTML = `<h2 style="margin-top:12px">Personnaliser Aujourd'hui</h2>
        <p class="doux" style="margin:0 4px 12px">Choisis les cartes à afficher et leur ordre. Les objectifs décochés (Moi › Mes objectifs) n'apparaissent pas ici.</p>
        <div class="carte">${liste.map((id, i) => {
          const vu = !pref.caches.includes(id);
          return `<div class="entree"><label style="flex:1;display:flex;gap:12px;align-items:center;margin:0;font-weight:600"><input type="checkbox" data-voir="${id}" ${vu ? "checked" : ""} style="width:22px;height:22px;flex:none"> ${CARTES_ACCUEIL[id]}</label>
            <button class="echanger" data-monter="${id}" aria-label="Monter ${CARTES_ACCUEIL[id]}" ${i === 0 ? "disabled" : ""}>↑</button>
            <button class="echanger" data-descendre="${id}" aria-label="Descendre ${CARTES_ACCUEIL[id]}" ${i === liste.length - 1 ? "disabled" : ""}>↓</button></div>`;
        }).join("")}</div>
        <button class="bouton" id="perso-ok">Terminé</button>
        <button class="lien centre" id="perso-defaut" style="display:block;margin:12px auto">Revenir à l'ordre d'origine</button>`;
      $$("[data-voir]").forEach((c) => (c.onchange = () => {
        pref.caches = pref.caches.filter((x) => x !== c.dataset.voir);
        if (!c.checked) pref.caches.push(c.dataset.voir);
        sauver();
      }));
      const bouger = (id, d) => {
        const liste = pref.ordre.filter((x) => blocs[x]), i = liste.indexOf(id), j = i + d;
        if (j < 0 || j >= liste.length) return;
        [liste[i], liste[j]] = [liste[j], liste[i]];
        pref.ordre = [...liste, ...pref.ordre.filter((x) => !blocs[x])];
        sauver(); dessiner();
      };
      $$("[data-monter]").forEach((b) => (b.onclick = () => bouger(b.dataset.monter, -1)));
      $$("[data-descendre]").forEach((b) => (b.onclick = () => bouger(b.dataset.descendre, 1)));
      $("#perso-ok").onclick = () => router();
      $("#perso-defaut").onclick = () => { localStorage.removeItem("accueil_cartes"); router(); };
    };
    if (dispo.length) dessiner();
    Page.aller(0);
  }

  const OBJECTIF_PAS = 8000;   // modifiable dans config.js : objectifPas: 10000
  function anneauHero(part, valeur, legende) {
    const C2 = 2 * Math.PI * 46, d = (C2 * Math.max(0, Math.min(1, part))).toFixed(1);
    return `<svg viewBox="0 0 112 112" role="img" aria-label="${esc(valeur)} ${esc(legende)}">
      <circle cx="56" cy="56" r="46" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="8"/>
      ${part > 0 ? `<circle cx="56" cy="56" r="46" fill="none" stroke="${part > 1 ? "#fca5a5" : "#B9D6F2"}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${d} ${C2.toFixed(1)}" transform="rotate(-90 56 56)"/>` : ""}
      ${part > 0 ? `<circle cx="56" cy="10" r="7" fill="#FF6B5A" transform="rotate(${(360 * Math.min(1, part)).toFixed(1)} 56 56)"/>` : ""}
      <text x="56" y="55" text-anchor="middle" fill="#fff" font-size="23" font-weight="600">${esc(valeur)}</text>
      <text x="56" y="73" text-anchor="middle" fill="#B9D6F2" font-size="10.5">${esc(legende)}</text></svg>`;
  }

  const REPAS_JOUR = [
    { id: "petit_dej", nom: "Petit-déj", heure: "7 h", icone: "coffee" },
    { id: "dejeuner", nom: "Déjeuner", heure: "12 h", icone: "tools-kitchen-2" },
    { id: "collation", nom: "Collation", heure: "16 h", icone: "apple" },
    { id: "diner", nom: "Dîner", heure: "20 h", icone: "moon" },
  ];

  async function remplirAccueil(c) {
    const { auj, seance, faite, peseeAujourdhui, prochaine } = c;
    let jour = null, plan = null, sansRepas = false;
    try { jour = await window.EcranRepas.donneesJour(auj); } catch (e) { sansRepas = true; }
    try { plan = await window.EcranMenus.repasDuJour(auj); } catch (e) { plan = null; }
    if (!ecran.querySelector("#message-jour")) return;   // on a changé d'écran entre-temps
    const mSport = mod("sport"), mRepas = mod("repas"), mCal = mod("cal");

    // ---- Calories du jour
    const hero = $("#hero");
    if (!hero) { /* calories non suivies */ }
    else if (sansRepas) hero.innerHTML = `<div class="hero-anneau">${anneauHero(0, "—", "kcal")}</div><div style="flex:1"><div class="doux">Suivi des repas à activer : relance installation.sql dans Supabase.</div></div>`;
    else {
      const depasse = jour.restant < 0;
      hero.innerHTML = `<div class="hero-anneau">${anneauHero(jour.mange / Math.max(1, jour.budget), Math.round(Math.abs(jour.restant)).toLocaleString("fr-FR"), depasse ? "kcal en trop" : "kcal restantes")}</div>
        <div style="flex:1;min-width:0">
          <div class="doux">Objectif du jour</div><div class="moyen">${Math.round(jour.budget).toLocaleString("fr-FR")} kcal</div>
          <div class="chiffres">
            <div><div class="doux">Mangé</div><b>${Math.round(jour.mange).toLocaleString("fr-FR")}</b></div>
            ${jour.brule ? `<div><div class="doux">Sport</div><b>+${Math.round(jour.brule).toLocaleString("fr-FR")}</b></div>` : ""}
            <div><div class="doux">Protéines</div><b>${Math.round(jour.macros[0])} g</b></div>
          </div>
        </div>`;
    }

    // ---- Ma journée : repas prévus + séance, dans l'ordre de l'heure
    const entrees = jour?.entrees || [];
    const etapes = [];
    const etape = (ico, coul, quand, quoi, info, actions, fait) => `<div class="etape-j ${fait ? "fait" : ""}">
        <div class="ico-tuile ${coul}">${I(ico, 22)}</div>
        <div style="flex:1;min-width:0"><div class="quand">${quand}</div><div class="quoi">${quoi}</div>${info ? `<div class="doux">${info}</div>` : ""}${actions ? `<div class="actions">${actions}</div>` : ""}</div>
      </div>`;
    REPAS_JOUR.forEach((r) => {
      if (!mRepas && !mCal) { if (r.id === "collation" && mSport) etapes.push(etapeSeance()); return; }
      const prevu = plan?.find((x) => x.type === r.id);
      const notes = entrees.filter((e) => e.repas === r.id);
      const kcalNote = Math.round(notes.reduce((t, e) => t + Number(e.kcal || 0), 0));
      if (!prevu && !notes.length && r.id === "collation") return;
      const fait = !!prevu?.mange || notes.length > 0;
      const quand = r.nom + " · " + r.heure + (r.id === "dejeuner" && prevu?.gamelle ? " · gamelle" : "");
      let quoi, info = "", actions = "";
      if (prevu?.dehors) { quoi = "Cantine ou restaurant"; info = fait ? `${kcalNote} kcal notées` : `vise environ ${prevu.kcal} kcal`; }
      else if (prevu && !prevu.aucun && (prevu.mange || !notes.length)) {
        quoi = `<button data-recette="${r.id}">${esc(prevu.nom)}</button>`;
        info = fait ? `${(kcalNote || prevu.kcal).toLocaleString("fr-FR")} kcal · noté` : [`${prevu.kcal.toLocaleString("fr-FR")} kcal`, prevu.desserts?.length ? "+ " + prevu.desserts.join(", ") : null, prevu.reste ? "reste du dîner d'hier" : null, prevu.double ? "cuisiner pour 2 (demain midi)" : null, prevu.note || null].filter(Boolean).join(" · ");
      } else if (notes.length) { quoi = esc(notes.slice(0, 2).map((e) => e.nom).join(", ") + (notes.length > 2 ? ` et ${notes.length - 2} autre${notes.length > 3 ? "s" : ""}` : "")); info = `${kcalNote.toLocaleString("fr-FR")} kcal · noté${prevu && !prevu.aucun && !prevu.dehors ? " (hors menu)" : ""}`; }
      else quoi = "Rien de noté";
      if (!fait && !sansRepas) actions = prevu && !prevu.aucun && !prevu.dehors
        ? `<button class="bouton petit" data-mange="${r.id}">${I("check", 16)} J'ai mangé ça</button>${mCal ? `<button class="bouton petit secondaire" data-ajout="${r.id}">Autre chose</button>` : ""}`
        : mCal ? `<button class="bouton petit secondaire" data-ajout="${r.id}">${I("plus", 16)} Noter</button>` : "";
      etapes.push(etape(fait ? "check" : r.icone, fait ? "t-vert" : "t-indigo", quand, quoi, info, actions, fait));
      if (mSport && (r.id === "collation" || (r.id === "dejeuner" && !plan?.some((x) => x.type === "collation") && !entrees.some((e) => e.repas === "collation")))) etapes.push(etapeSeance());
    });
    function etapeSeance() {
      if (faite) return etape("check", "t-vert", "Séance", "Séance terminée", `${faite.duree_min || "?"} min${prochaine ? ` · prochaine ${dateFr(prochaine.date, { weekday: "long" })}` : ""}`, "", true);
      if (seance.type === "repos") return etape("zzz", "t-gris", "Séance", "Récupération", prochaine ? `Prochaine : ${dateFr(prochaine.date, { weekday: "long" })} · ${esc(prochaine.s.titre)}` : "Une marche tranquille fait du bien.", "");
      return etape("barbell", "t-indigo", "Séance · " + (seance.lieu === "salle" ? "en salle" : "à la maison"), esc(seance.titre), `≈ ${seance.dureeEstimee} min`, `<button class="bouton petit" id="lancer">${I("player-play", 16)} Démarrer</button><a class="bouton petit secondaire" href="#sport">Voir</a>`);
    }
    const pr = window.EcranMenus.aDesPreferences();
    const invitation = !mRepas ? "" : !pr ? `<a class="menu-ligne" href="#menus" style="border-top:1px solid var(--bord);margin:12px -16px -16px;padding:12px 16px"><span class="menu-icone">${I("chef-hat", 20)}</span><span style="flex:1"><b>Des menus prêts pour chaque jour</b><br><span class="doux">Réponds au questionnaire de goûts (2 min)</span></span><span class="doux">›</span></a>`
      : !plan ? `<a class="menu-ligne" href="#menus-semaine" style="border-top:1px solid var(--bord);margin:12px -16px -16px;padding:12px 16px"><span class="menu-icone">${I("calendar-week", 20)}</span><span style="flex:1"><b>Préparer mes menus de la semaine</b><br><span class="doux">L'appli choisit les recettes à tes calories</span></span><span class="doux">›</span></a>` : "";
    if ($("#frise")) $("#frise").innerHTML = etapes.join("") + invitation;

    $("#lancer") && ($("#lancer").onclick = () => { etat.seanceGuidee = seance; location.hash = "#guidee"; });
    $$("[data-recette]").forEach((b) => (b.onclick = () => window.EcranMenus.voirRecette(auj, b.dataset.recette)));
    $$("[data-ajout]").forEach((b) => (b.onclick = () => window.Ajout.aliment(b.dataset.ajout)));
    $$("[data-mange]").forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      if (await window.EcranMenus.noterDepuis(auj, b.dataset.mange)) router(); else b.disabled = false;
    }));

    // ---- Petit conseil du jour
    const h = new Date().getHours();
    const nbRepas = ["petit_dej", "dejeuner", "diner"].filter((x) => entrees.some((e) => e.repas === x)).length;
    const lundi = lundiDe(auj);
    const endSem = [...Array(7)].map((_, i) => ajouterJours(lundi, i)).filter((j) => j <= auj).reduce((t, j) => t + enduranceDu(j), 0);
    let msg = null;
    if (mCal && !sansRepas && h >= 21 && nbRepas < 3) msg = "N'oublie pas de noter ton dîner pour garder un bilan juste.";
    else if (!mSport) msg = null;
    else if (faite) msg = "Séance faite. Pense à bien t'hydrater et à manger des protéines ce soir.";
    else if (seance.type === "repos" && !peseeAujourdhui) msg = endSem < 150 ? `Jour de repos. ${150 - endSem} min d'endurance restent pour atteindre 150 min cette semaine : une marche de ${Math.min(30, 150 - endSem)} min aiderait.` : "Objectif d'endurance de la semaine atteint. Profite de ta journée de récupération.";
    if (msg) { $("#message-jour").textContent = msg; $("#message-jour").hidden = false; }
  }

  // ================================================================
  //  PROGRÈS › RÉGULARITÉ (calories de la semaine, calendrier, séries)
  // ================================================================
  function ecranRegularite() {
    const s = stats(), bg = badges(s), gagnes = bg.filter((b) => b.ok);
    ecran.innerHTML = `
      <div class="carte"><h3>Calories de la semaine</h3><div id="barres-kcal" class="doux">Chargement…</div></div>
      <div class="carte"><h3>Ma régularité (13 semaines)</h3><div id="calendrier" class="doux">Chargement…</div></div>
      <div class="carte"><h3>Séries et étapes</h3><div id="series"></div>
        <div class="badges" style="margin-top:12px">${gagnes.map((b) => `<span class="badge gagne">${b.nom}</span>`).join("")}
        ${bg.find((b) => !b.ok) ? `<span class="badge prochain">prochain : ${bg.find((b) => !b.ok).nom}</span>` : ""}</div>
      </div>`;
    remplirRegularite(s);
  }

  async function remplirRegularite(s) {
    const p = etat.profil, auj = aujourdhui(), lundi = lundiDe(auj), joursSport = p.jours_sport || [1, 3, 5];
    const debutCal = ajouterJours(lundi, -84);
    const peseeAujourdhui = prochainePesee() === auj && !etat.pesees.some((x) => x.date === auj);
    let repas = [], sansRepas = false;
    try { repas = await DB.repasPeriode(debutCal); } catch (e) { sansRepas = true; }
    if (!ecran.querySelector("#calendrier")) return;
    const kcalJour = {}, repasJour = {};
    repas.forEach((r) => { kcalJour[r.date] = (kcalJour[r.date] || 0) + Number(r.kcal || 0); (repasJour[r.date] ||= new Set()).add(r.repas); });
    const objectifKcal = window.Calories.objectif(p, s.actuel).valeur;
    const semaine = (l) => [...Array(7)].map((_, i) => ajouterJours(l, i));
    const sem = semaine(lundi);
    const moy = (js) => { const v = js.filter((j) => kcalJour[j] > 0 && j < auj).map((j) => kcalJour[j]); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const mS = moy(sem);

    // ---- Barres calories de la semaine
    if (sansRepas) $("#barres-kcal").textContent = "Suivi des repas à activer (mise à jour SQL).";
    else {
      const max = Math.max(objectifKcal * 1.15, ...sem.map((j) => kcalJour[j] || 0));
      const yv = (v) => 130 - (v / max) * 110;
      const lettres = ["L", "M", "M", "J", "V", "S", "D"];
      const barres = sem.map((j, i) => {
        const v = kcalJour[j] || 0, hh = Math.max(v ? 3 : 0, 130 - yv(v));
        const coul = v > objectifKcal ? "#e08a00" : "var(--principal)";
        return `<rect x="${8 + i * 46}" y="${130 - hh}" width="32" height="${hh}" rx="6" fill="${coul}" ${j === auj ? "" : 'opacity=".35"'}/>${j === auj ? `<circle cx="${24 + i * 46}" cy="157" r="3.5" fill="var(--accent)"/>` : ""}
          <text x="${24 + i * 46}" y="148" text-anchor="middle" font-size="12" fill="var(--doux)" ${j === auj ? 'font-weight="600"' : ""}>${lettres[i]}</text>`;
      }).join("");
      const dessus = sem.filter((j) => j < auj && kcalJour[j] > objectifKcal).length;
      $("#barres-kcal").innerHTML = `<svg viewBox="0 0 330 162" class="svg-large" role="img" aria-label="Calories mangées chaque jour de la semaine">
        <line x1="0" y1="${yv(objectifKcal)}" x2="330" y2="${yv(objectifKcal)}" stroke="var(--doux)" stroke-width="1.5" stroke-dasharray="4 4"/>
        <text x="328" y="${yv(objectifKcal) - 5}" text-anchor="end" font-size="11" fill="var(--doux)">objectif ${objectifKcal.toLocaleString("fr-FR")}</text>${barres}</svg>
        <div class="doux">${mS == null ? "Note tes repas pour voir ta semaine." : `Moyenne ${Math.round(mS).toLocaleString("fr-FR")} kcal/jour · ${dessus} jour${dessus > 1 ? "s" : ""} au-dessus de l'objectif`}</div>`;
    }

    // ---- Calendrier de régularité (13 semaines)
    const niveaux = ["", "n1", "n2", "n3"];
    let cases = "";
    for (let i = 0; i < 91; i++) {
      const j = ajouterJours(debutCal, i);
      const n = j > auj ? -1 : (repasJour[j] ? 1 : 0) + (sportFait(j) ? 2 : 0);
      cases += `<i class="${n < 0 ? "futur" : niveaux[n]}${j === auj ? " auj" : ""}" title="${dateFr(j, { day: "numeric", month: "short" })}"></i>`;
    }
    $("#calendrier").innerHTML = `<div class="calendrier">${cases}</div>
      <div class="legende"><span><i class="n1"></i>repas notés</span><span><i class="n2"></i>sport</span><span><i class="n3"></i>les deux</span></div>`;

    // ---- Séries
    const seancesSem = sem.filter((j) => etat.seances.some((x) => x.date === j && x.terminee)).length;
    let serieRepas = 0;
    for (let j = repasJour[auj] ? auj : ajouterJours(auj, -1); repasJour[j]; j = ajouterJours(j, -1)) serieRepas++;
    let serieSport = 0;
    for (let l = ajouterJours(lundi, -7); ; l = ajouterJours(l, -7)) {
      const n = semaine(l).filter((j) => etat.seances.some((x) => x.date === j && x.terminee)).length;
      if (n < joursSport.length || l < lundiDe(p.date_depart)) break; serieSport++;
    }
    if (seancesSem >= joursSport.length) serieSport++;
    let seriePesee = 0;
    const datesPesee = new Set(etat.pesees.map((x) => x.date));
    for (let j = peseeAujourdhui ? ajouterJours(auj, -1) : auj; datesPesee.has(j); j = ajouterJours(j, -1)) seriePesee++;
    const ligne = (t, v) => `<div class="serie"><span>${t}</span><b>${v}</b></div>`;
    $("#series").innerHTML = (sansRepas ? "" : ligne("Repas notés d'affilée", `${serieRepas} jour${serieRepas > 1 ? "s" : ""}`)) +
      ligne("Semaines de sport complètes", serieSport) + ligne("Pesées d'affilée", `${seriePesee} jour${seriePesee > 1 ? "s" : ""}`);
  }

  // ================================================================
  //  POIDS
  // ================================================================
  function ecranPoids() {
    const p = etat.profil, s = stats();
    // historique : les 10 dernières pesées, le reste sur demande
    const cache = (i) => !etat.histTout && s.pts.length > 12 && i < s.pts.length - 10;
    const lignes = s.pts.map((pt, i) => {
      const prec = s.pts[i - 1];
      const sem = Math.floor(joursEntre(p.date_depart, pt.date) / 7);
      const dSem = prec ? pt.poids - prec.poids : 0;
      const dDep = pt.poids - s.depart;
      return `<tr${cache(i) ? " hidden" : ""}>
        <td>${pt.depart ? "Départ" : "S" + sem}<br><span class="doux">${dateFr(pt.date, { day: "2-digit", month: "2-digit", year: "2-digit" })}</span></td>
        <td><b>${nb(pt.poids)}</b>${pt.tour_taille ? `<br><span class="doux">${nb(pt.tour_taille, 0)} cm</span>` : ""}</td>
        <td class="${dSem < 0 ? "vert" : dSem > 0 ? "rouge" : ""}">${prec ? signe(dSem) : "—"}</td>
        <td class="${dDep < 0 ? "vert" : dDep > 0 ? "rouge" : ""}">${pt.depart ? "—" : signe(dDep) + `<br><span class="doux">${signe((dDep / s.depart) * 100)} %</span>`}</td>
        <td>${nb(P.imc(pt.poids, p.taille_cm))}</td>
        <td>${pt.depart ? "" : `<button class="lien" data-suppr="${pt.id}" aria-label="Supprimer">${I("trash", 18)}</button>`}</td>
      </tr>`;
    }).reverse().join("");

    const etape = prochaineEtape(s);
    ecran.innerHTML = `
      <div class="carte mise-en-avant">
        <div class="doux">Perdu depuis le ${dateFr(p.date_depart)}</div>
        <div class="grand">${s.perdu >= 0 ? "−" : "+"}${nb(Math.abs(s.perdu))} kg</div>
        <div>${nb(s.actuel)} kg${s.moy7 != null ? ` · moyenne 7 j : <b>${nb(s.moy7)} kg</b>` : ""} · IMC ${nb(s.imc)} · ${s.rythme == null ? "rythme à venir" : signe(-s.rythme, 2) + " kg/sem." + (s.debutRythme ? ` depuis le ${dateFr(s.debutRythme, { day: "numeric", month: "short" })}` : "")}</div>
        <div class="barre"><div style="width:${s.progression}%"></div></div>
        <div class="doux">${nb(s.progression, 0)} % du chemin vers ${nb(s.objectif)} kg${s.dateObjectif ? ` · à ce rythme : ${dateFr(s.dateObjectif, { month: "long", year: "numeric" })}` : ""}</div>
        ${etape ? `<div class="etape">Prochaine étape : <b>${etape.nom}</b> · encore <b>${nb(s.actuel - etape.poids)} kg</b>${s.rythme > 0.05 ? `, vers le ${dateFr(ajouterJours(s.dernier.date, Math.round(((s.actuel - etape.poids) / s.rythme) * 7)), { day: "numeric", month: "long" })}` : ""}</div>` : ""}
      </div>

      <h2>Courbe</h2>
      <div class="carte"><div class="graphe"><canvas id="g-poids" role="img" aria-label="Courbe de poids en kilos, moyenne sur 7 jours"></canvas></div>
        <div class="graphe-legende"><span><i></i>Moyenne 7 jours</span><span><i class="point"></i>Pesées</span><span><i class="auj"></i>Aujourd'hui</span><span><i class="but"></i>Objectif ${nb(s.objectif)} kg</span></div></div>

      <h2>Nouvelle pesée</h2>
      <form class="carte" id="f-pesee">
        <div class="ligne">
          <div><label>Date</label><input type="date" name="date" value="${aujourdhui()}" max="${aujourdhui()}" required></div>
          <div><label>Poids (kg)</label><input type="number" name="poids" step="0.1" min="30" max="400" inputmode="decimal" required placeholder="${nb(s.actuel)}"></div>
        </div>
        <label>Tour de taille (cm), facultatif</label>
        <input type="number" name="tour_taille" step="0.5" min="40" max="250" inputmode="decimal">
        <button class="bouton">Enregistrer</button>
        <p class="doux" style="margin-bottom:0">Pèse-toi chaque matin, à jeun après être passé aux toilettes. D'un jour à l'autre le poids peut bouger de ±1 kg (eau, sel, repas de la veille) : c'est la moyenne sur 7 jours qui montre la vraie tendance.</p>
      </form>

      <h2>Historique des pesées</h2>
      <div class="carte tableau">
        <table>
          <thead><tr><th>Sem.</th><th>Poids</th><th>vs pesée<br>préc.</th><th>vs<br>départ</th><th>IMC</th><th></th></tr></thead>
          <tbody>${lignes}</tbody>
        </table>
        ${cache(0) ? `<button class="bouton secondaire" id="hist-tout">Voir les ${s.pts.length} pesées</button>` : ""}
      </div>`;
    dessinerGraphe("g-poids", s);
    $("#hist-tout") && ($("#hist-tout").onclick = () => { etat.histTout = true; $("#hist-tout").remove(); $$("tr[hidden]").forEach((l) => (l.hidden = false)); });

    $("#f-pesee").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const d = { date: f.get("date"), poids: Number(f.get("poids")) };
      if (f.get("tour_taille")) d.tour_taille = Number(f.get("tour_taille"));
      try {
        await DB.ajouterPesee(d);
        etat.pesees = await DB.listerPesees();
        const ecart = s.actuel - d.poids;
        toast(ecart > 0 ? `Pesée enregistrée : −${nb(ecart)} kg depuis la dernière` : ecart < 0 ? "Pesée enregistrée. Un jour ne fait pas la tendance (eau, sel) : c'est la moyenne sur 7 jours qui compte." : "Pesée enregistrée.");
        router();
      } catch (err) { toast("Erreur : " + err.message); }
    };
    $$("[data-suppr]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Supprimer cette pesée ?")) return;
      await DB.supprimerPesee(b.dataset.suppr);
      etat.pesees = await DB.listerPesees(); router();
    }));
  }

  // Courbe : le trait = moyenne sur 7 jours (la vraie tendance), les petits points = chaque pesée,
  // le point corail = aujourd'hui (dernière moyenne)
  function dessinerGraphe(id, s) {
    if (!window.Chart) return;
    const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
    const coul = v("--principal-texte"), doux = v("--doux"), bord = v("--bord"), accent = v("--accent"), carte = v("--carte");
    const x = (d) => new Date(d + "T12:00:00").getTime();
    const pesees = s.pts.map((p) => ({ x: x(p.date), y: p.poids }));
    const moyenne = s.pts.map((p) => {
      if (p.depart) return { x: x(p.date), y: p.poids };
      const f = s.pts.filter((q) => !q.depart && q.date <= p.date && q.date > ajouterJours(p.date, -7));
      return { x: x(p.date), y: f.reduce((t, q) => t + q.poids, 0) / f.length };
    });
    const debut = pesees[0].x, der = moyenne[moyenne.length - 1];
    const fin = Math.max(der.x, s.dateObjectif ? Math.min(x(s.dateObjectif), der.x + 120 * 864e5) : 0);
    const trait = { pointRadius: 0, pointHitRadius: 0 };
    const datasets = [
      { label: "Aujourd'hui", data: [der], pointRadius: 6, pointBackgroundColor: accent, pointBorderColor: carte, pointBorderWidth: 2, pointHitRadius: 0 },
      { label: "Moyenne 7 jours", data: moyenne, borderColor: coul, borderWidth: 3, tension: 0.3, borderCapStyle: "round", borderJoinStyle: "round", pointRadius: 0, pointHitRadius: 12 },
      { label: "Pesée", data: pesees, showLine: false, pointRadius: 2, pointBackgroundColor: doux + "80", pointBorderWidth: 0, pointHitRadius: 12 },
      { label: "Objectif", data: [{ x: debut, y: s.objectif }, { x: fin, y: s.objectif }], borderColor: doux, borderDash: [6, 6], borderWidth: 1.5, ...trait },
    ];
    if (s.rythme > 0.05 && fin > der.x) datasets.push({ label: "Tendance", data: [der, { x: fin, y: der.y - s.rythme * ((fin - der.x) / (7 * 864e5)) }], borderColor: coul + "80", borderDash: [2, 5], borderWidth: 2, ...trait });
    const police = { family: "Manrope, system-ui, sans-serif", size: 12 };
    const g = new Chart(Page.mesurable(document.getElementById(id)), {
      type: "line",
      data: { datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        animation: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 400 },
        interaction: { mode: "x", intersect: false },
        plugins: { legend: { display: false }, tooltip: { titleFont: police, bodyFont: police, displayColors: false, filter: (it) => it.datasetIndex === 1 || it.datasetIndex === 2, callbacks: { title: (it) => it.length ? new Date(it[0].parsed.x).toLocaleDateString("fr-FR") : "", label: (it) => `${it.dataset.label} : ${nb(it.parsed.y)} kg` } } },
        scales: {
          x: { type: "linear", min: debut, max: fin, border: { display: false }, grid: { display: false }, ticks: { color: doux, font: police, maxTicksLimit: 4, maxRotation: 0, callback: (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) } },
          y: { border: { display: false }, grid: { color: bord }, ticks: { color: doux, font: police, maxTicksLimit: 6, includeBounds: false, callback: (t) => nb(t, t % 1 ? 1 : 0) }, min: Math.min(s.objectif, ...pesees.map((q) => q.y)) - 1 },
        },
      },
    });
    etat.graphes.push(g);
  }


  // ---------------- Choix d'exercices du jour (changer / remplacer / revenir) ----------------
  // Historique gardé sur l'appareil : [{ variante, remplacements }, ...]
  function choixDuJour(date, lieu) {
    const cle = `choix_${date}_${lieu}`;
    let pile = [];
    try { pile = JSON.parse(localStorage.getItem(cle) || "[]"); } catch (e) {}
    const actuel = pile[pile.length - 1] || { variante: 0, remplacements: {} };
    return {
      actuel,
      historique: pile,
      enregistrer(n) { pile.push(n); localStorage.setItem(cle, JSON.stringify(pile.slice(-30))); },
      annuler() { pile.pop(); pile.length ? localStorage.setItem(cle, JSON.stringify(pile)) : localStorage.removeItem(cle); },
    };
  }


  // ---------------- Séances libres (activités ajoutées par la personne) ----------------
  async function chargerActivites() {
    try { return await DB.listerActivites(ajouterJours(aujourdhui(), -70)); }
    catch (e) { etat.activitesIndispo = true; return []; }
  }
  async function chargerSante() {
    try { return await DB.listerSante(ajouterJours(aujourdhui(), -70)); }
    catch (e) { return []; }
  }
  async function rafraichirActivites() { [etat.activites, etat.sante] = await Promise.all([chargerActivites(), chargerSante()]); }
  const activitesDu = (date) => (etat.activites || []).filter((a) => a.date === date);
  // activités retenues du jour (la montre ou les saisies, sans double comptage)
  const activitesRetenuesDu = (date) => window.Calories.activitesRetenues(activitesDu(date), etat.seances.find((x) => x.date === date && x.terminee)?.duree_min);
  // Séance libre de renforcement (musculation, circuit…) déjà faite ce jour-là
  function renfoFait(date) {
    const r = activitesDu(date).filter(window.Calories.estRenfo);
    return r.length ? { libelle: r.map((a) => `${a.nom.toLowerCase()} ${a.minutes} min`).join(" + ") } : null;
  }
  // Minutes d'endurance "équivalent effort modéré" (OMS : 1 min soutenue = 2 min modérées)
  function cardioFait(date) {
    const cardio = activitesRetenuesDu(date).filter(window.Calories.estCardio);
    if (!cardio.length) return null;
    const minutes = cardio.reduce((t, a) => t + Number(a.minutes) * (Number(a.met) >= 6 ? 2 : 1), 0);
    return { minutes, libelle: cardio.map((a) => `${a.type === "montre" ? "montre" : a.nom.toLowerCase()} ${a.minutes} min`).join(" + ") };
  }

  // ---------------- Carnet de progression (js/progression.js) ----------------
  const PG = window.Progression;
  const seanceEnreg = (date) => etat.seances.find((x) => x.date === date);
  // Sous un exercice de renforcement : la dernière fois, ce qui est noté, et la saisie
  function perfHTML(it, notes, saisie) {
    const o = it.objectif, note = PG.nettoyer(notes)[it.id];
    if (!saisie) return note ? `<div class="perf"><div class="perf-ligne"><span>${I("check", 16)} Fait : <b>${esc(PG.texte(note, it.id))}</b></span></div></div>` : "";
    const dern = o?.derniere && `Dernière fois (${dateFr(o.derniere.date, { day: "numeric", month: "short" })}) : ${PG.texte(o.derniere, it.id)}.`;
    return `<div class="perf" data-perf="${it.id}">
      ${dern ? `<div class="doux">${esc(dern)} ${esc(o.raison || "")}</div>` : ""}
      ${o?.plusDur ? `<button type="button" class="lien perf-dur" data-plus-dur="${o.plusDur}" data-origine="${it.origine || it.id}" hidden></button>` : ""}
      <div class="perf-ligne">${note ? `<span>${I("check", 16)} Noté : <b>${esc(PG.texte(note, it.id))}</b></span>` : ""}
        <button type="button" class="puce-btn petit" data-noter>${I("pencil", 16)} ${note ? "Modifier" : "Noter ce que j'ai fait"}</button></div>
    </div>`;
  }
  function saisiePerf(it, tours, notes) {
    const o = it.objectif, note = notes[it.id], temps = it.mesure === "temps";
    const n = Math.max(tours, note?.series?.length || 0);
    const vals = [...Array(n)].map((_, i) => (note ? note.series[i] ?? "" : o?.series?.[i] ?? o?.bas ?? ""));
    const kg = note ? note.kg : o?.kg;
    return `<div class="perf-saisie">
      <div class="doux">${temps ? "Secondes tenues" : "Répétitions"} à chaque tour${window.EXERCICES.find((e) => e.id === it.id)?.cotes ? ", par côté" : ""}. Laisse vide un tour non fait.</div>
      <div class="perf-cases">${vals.map((v, i) => `<label>Tour ${i + 1}<input data-tour type="text" inputmode="numeric" maxlength="3" value="${v}"></label>`).join("")}
        ${PG.aCharge(it.id) ? `<label>Kilos<input data-kg type="text" inputmode="decimal" maxlength="6" value="${kg ? String(kg).replace(".", ",") : ""}" placeholder="kg"></label>` : ""}</div>
      <div class="ligne"><button type="button" class="bouton petit" data-garder>Enregistrer</button><button type="button" class="bouton petit secondaire" data-fermer>Annuler</button>${note ? `<button type="button" class="bouton petit secondaire" data-effacer>Effacer</button>` : ""}</div>
    </div>`;
  }

  function ecranCarnet() {
    const liste = PG.carnet(etat.seances);
    ecran.innerHTML = `
      <div class="ligne" style="margin:8px 0 4px"><a class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" href="#sport" style="flex:none">‹ Séance</a><span></span></div>
      <h2 class="titre-ico">${I("history", 24)} Carnet de progression</h2>
      ${liste.length ? `<p class="doux">Touche un exercice pour voir toutes tes séances.</p>` + liste.map((x) => {
        const h = x.historique, prem = h[h.length - 1];
        return `<details class="carte carnet"><summary><b>${esc(x.nom)}</b>
          <span class="doux">Dernière fois : ${esc(PG.texte(h[0], x.id))}</span>
          <span class="doux">${h.length > 1 ? `Au début : ${esc(PG.texte(prem, x.id))}` : "Noté une fois"}</span></summary>
          <div class="doux" style="margin-top:8px">Meilleur tour : ${esc(PG.texte(x.meilleur, x.id))} le ${dateFr(x.meilleur.date)}</div>
          ${h.map((s) => `<div class="entree"><span style="flex:1">${esc(PG.texte(s, x.id))}${s.leger ? `<span class="doux"> · semaine allégée</span>` : ""}</span><span class="doux" style="flex:none">${dateFr(s.date, { day: "numeric", month: "short" })}</span></div>`).join("")}
        </details>`;
      }).join("") : `<div class="carte"><p style="margin:0">Rien de noté pour l'instant. Pendant ta prochaine séance, touche « Noter ce que j'ai fait » sous un exercice, ou note chaque tour pendant la séance guidée. La fois d'après, l'appli te dira quoi viser.</p></div>`}`;
  }

  // ================================================================
  //  SPORT
  // ================================================================
  // Pas de la semaine (montre / iPhone), sous forme de barres
  function cartePas(jours, auj) {
    const p = etat.profil, obj = C.objectifPas || OBJECTIF_PAS;
    const pas = jours.map((j) => Number((etat.sante || []).find((x) => x.date === j)?.pas || 0));
    const lien = montreReliee(p) ? `<a data-synchro href="${LIEN_SYNCHRO}">Synchroniser</a>` : `<a href="#profil-appareils">Relier ma montre</a>`;
    if (!pas.some(Boolean)) return `<div class="titre-section"><h2>Pas de la semaine</h2>${lien}</div>
      <div class="carte doux">Aucun pas reçu cette semaine. ${montreReliee(p) ? "Lance la synchronisation de ta montre." : "Relie Garmin Connect ou l'app Santé de l'iPhone (Profil)."}</div>`;
    const max = Math.max(obj * 1.2, ...pas), yv = (v) => 128 - (v / max) * 108;
    const lettres = ["L", "M", "M", "J", "V", "S", "D"];
    const moy = pas.filter((v, i) => v && jours[i] <= auj);
    const barres = pas.map((v, i) => {
      const h = 128 - yv(v), x = 8 + i * 46;
      return `<rect x="${x}" y="${128 - h}" width="32" height="${h}" rx="6" fill="var(--principal)" ${jours[i] === auj ? "" : 'opacity=".35"'}/>
        ${v ? `<text x="${x + 16}" y="${128 - h - 5}" text-anchor="middle" font-size="9.5" font-weight="600" fill="currentColor">${(v / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}k</text>` : ""}
        <text x="${x + 16}" y="146" text-anchor="middle" font-size="12" fill="var(--doux)" ${jours[i] === auj ? 'font-weight="600"' : ""}>${lettres[i]}</text>`;
    }).join("");
    return `<div class="titre-section"><h2>Pas de la semaine</h2>${lien}</div>
      <div class="carte"><svg viewBox="0 0 330 152" class="svg-large" role="img" aria-label="Pas de chaque jour de la semaine">
        <line x1="0" y1="${yv(obj)}" x2="330" y2="${yv(obj)}" stroke="var(--doux)" stroke-width="1.5" stroke-dasharray="5 4"/>${barres}</svg>
        <div class="doux">Objectif ${obj.toLocaleString("fr-FR")} pas par jour${moy.length ? ` · moyenne ${Math.round(moy.reduce((a, b) => a + b, 0) / moy.length).toLocaleString("fr-FR")}` : ""}</div></div>`;
  }

  function ecranSport() {
    const p = etat.profil, s = stats();
    etat.dateSport ||= aujourdhui();
    etat.lieuSport ||= sessionStorage.getItem("lieuSport") || p.lieu || "maison";
    const date = etat.dateSport, auj = aujourdhui();
    const enreg = etat.seances.find((x) => x.date === date);
    const choix = choixDuJour(date, etat.lieuSport);
    // séance rouverte avec « Modifier » : on garde les mêmes exercices, sinon les notes n'iraient plus avec
    const rouverte = enreg?.contenu && !enreg.terminee && sessionStorage.getItem("rouverte_" + date) === etat.lieuSport + choix.historique.length;
    const seance = enreg?.contenu && (enreg.terminee || rouverte) ? enreg.contenu : PG.preparer(P.seanceDuJour(p, date, s.actuel, etat.lieuSport, { ...choix.actuel, cardioFait: cardioFait(date), renfoFait: renfoFait(date) }), etat.seances);
    const modifiable = seance.type !== "repos" && !enreg?.terminee;

    // Semaine (lundi -> dimanche) contenant la date choisie
    const d = new Date(date + "T12:00:00"), decal = (d.getDay() + 6) % 7;
    const lundi = ajouterJours(date, -decal);
    const jours = [...Array(7)].map((_, i) => ajouterJours(lundi, i));
    const joursSport = p.jours_sport || [1, 3, 5];
    const faitesSemaine = etat.seances.filter((x) => x.terminee && x.date >= lundi && x.date <= jours[6]);
    const libresSemaine = jours.flatMap((j) => activitesRetenuesDu(j));
    const minutesSemaine = faitesSemaine.reduce((t, x) => t + (x.duree_min || 0), 0) + libresSemaine.reduce((t, a) => t + Number(a.minutes || 0), 0);
    const cocheKey = "coches_" + date;
    const notes = enreg?.terminee ? seance.perf || {} : PG.lireNotes(date, enreg);
    const saisiePossible = seance.type !== "repos" && !enreg?.terminee && date <= auj;
    const detailVise = (it) => (!enreg?.terminee && it.objectif?.series ? "Vise " + PG.texte(it.objectif, it.id) : it.detail);
    const coches = new Set(JSON.parse(localStorage.getItem(cocheKey) || "[]"));
    let n = 0;

    ecran.innerHTML = `
      <div class="segment">
        <button data-lieu="maison" class="${etat.lieuSport === "maison" ? "actif" : ""}">${I("home", 18)} Maison</button>
        <button data-lieu="salle" class="${etat.lieuSport === "salle" ? "actif" : ""}">${I("barbell", 18)} Salle</button>
      </div>

      <div class="ligne" style="margin:12px 0 8px">
        <button class="bouton petit secondaire" data-sem="-7" style="flex:none">‹</button>
        <div class="centre doux">Semaine du ${dateFr(lundi, { day: "numeric", month: "long" })}</div>
        <button class="bouton petit secondaire" data-sem="7" style="flex:none">›</button>
      </div>
      <div class="semaine">${jours.map((j) => {
        const jd = new Date(j + "T12:00:00").getDay();
        const fait = etat.seances.some((x) => x.date === j && x.terminee) || activitesDu(j).length > 0;
        return `<div class="jour ${j === auj ? "aujourdhui" : ""} ${j === date ? "choisi" : ""} ${fait ? "fait" : ""}" data-jour="${j}">
          ${JOURS_COURTS[jd]}<b>${joursSport.includes(jd) ? I("barbell", 16) : "·"}</b></div>`;
      }).join("")}</div>
      <p class="doux centre">${faitesSemaine.length}/${joursSport.length} séances${libresSemaine.length ? ` + ${libresSemaine.length} libre${libresSemaine.length > 1 ? "s" : ""}` : ""} · ${minutesSemaine} min cette semaine</p>

      <div class="carte">
        <h3>${esc(seance.titre)}</h3><div class="doux debut-maj">${dateFr(date, { weekday: "long", day: "numeric", month: "long" })}</div>
        <div class="doux">${seance.type === "repos" ? "Jour de récupération" : `≈ ${seance.dureeEstimee} min · niveau ${seance.nomNiveau} · semaine ${seance.semaine}`}</div>
        ${(seance.conseils || []).map((c) => `<div class="info" style="margin:12px 0 0">${esc(c)}</div>`).join("")}
        ${modifiable ? `<div class="ligne" style="margin-top:12px">
          <button class="bouton petit secondaire" id="changer" type="button">${I("arrows-shuffle", 18)} Changer la séance</button>
          ${choix.historique.length ? `<button class="bouton petit secondaire" id="annuler" type="button">${I("arrow-back-up", 18)} Revenir en arrière</button>` : ""}
        </div>` : ""}
        ${seance.type !== "repos" ? `<button class="bouton" id="guidee">${I("player-play", 20)} Lancer la séance guidée (chrono)</button>` : ""}
        <a class="bouton secondaire" href="#chrono" style="margin-top:8px">${I("stopwatch", 20)} Minuteur libre (intervalles)</a>
        <a class="bouton secondaire" href="#carnet" style="margin-top:8px">${I("history", 20)} Carnet de progression</a>
      </div>

      ${seance.blocs.map((b) => `
        <div class="carte">
          <h3>${esc(b.titre).replace(" — ", " · ")}</h3>
          ${b.items.map((it) => { const k = "e" + n++; return `
            <div class="exo ${coches.has(k) ? "coche" : ""}">
              ${seance.type !== "repos" ? `<input type="checkbox" data-k="${k}" ${coches.has(k) ? "checked" : ""}>` : ""}
              <div style="flex:1"><div class="nom">${esc(it.nom)}</div><div class="detail">${esc(detailVise(it))}</div></div>
              ${window.Gestes?.existe(it.id) ? `<button type="button" class="geste-mini" data-zoom-geste aria-label="Agrandir l'animation de ${esc(it.nom)}">${window.Gestes.figure(it.id, 92)}</button>` : ""}
              ${modifiable && it.id ? `<button class="echanger" type="button" data-swap="${it.id}" data-origine="${it.origine || it.id}" aria-label="Remplacer cet exercice">${I("arrows-shuffle", 18)}</button>` : ""}
              ${it.consigne ? `<div class="consigne">${esc(it.consigne)}</div>` : ""}
              ${b.type === "circuit" && it.id ? perfHTML(it, notes, saisiePossible) : ""}
            </div>${circuitHTML(it.id)}`; }).join("")}
          ${b.note ? `<p class="doux" style="margin-bottom:0">${I("bulb", 16)} ${esc(b.note)}</p>` : ""}
        </div>`).join("")}

      ${seance.type === "repos" ? "" : enreg?.terminee ? `
        <div class="carte centre"><p class="vert"><b>${I("circle-check", 18)} Séance validée</b></p>
        <p class="doux">Ressenti : ${["", "trop facile", "facile", "bien", "dur", "trop dur"][enreg.ressenti] || "—"} · ${enreg.duree_min || "?"} min</p>
        <button class="lien" id="refaire">Modifier</button></div>` : date > auj ? "" : `
        <form class="carte" id="f-fin">
          <h3>Terminer la séance</h3>
          <label>Comment c'était ?</label>
          <div class="ressenti">${[["zzz", "Trop facile"], ["mood-smile", "Facile"], ["mood-happy", "Bien"], ["mood-nervous", "Dur"], ["mood-sick", "Trop dur"]].map(([ic, t], i) => `<button type="button" data-r="${i + 1}" aria-label="${t}">${I(ic, 26)}<small>${t}</small></button>`).join("")}</div>
          <label class="puce" style="margin-top:12px"><input type="checkbox" name="douleur"><span>${I("alert-triangle", 18)} J'ai ressenti une douleur articulaire</span></label>
          <div class="ligne">
            <div><label>Durée réelle (min)</label><input type="number" name="duree" value="${etat.dureeChrono?.date === date ? etat.dureeChrono.min : seance.dureeEstimee}" min="1" max="300" inputmode="numeric"></div>
          </div>
          <label>Note (facultatif)</label><input name="note" placeholder="Ex : bien dormi, bonne énergie">
          <button class="bouton">Valider la séance</button>
        </form>`}

      ${date <= auj ? `<div class="carte">
        <div class="ligne"><h3 style="margin:0" class="titre-ico">${I("plus")} Séance libre</h3>${montreReliee(p) ? `<a class="bouton petit secondaire" style="flex:none" data-synchro href="${LIEN_SYNCHRO}">${I("refresh", 18)} Synchroniser</a>` : ""}</div>
        <p class="doux" style="margin-top:0">Marche, course, vélo… faite en plus du programme. Si elle couvre l'endurance du jour, le cardio prévu est raccourci ou retiré.</p>
        ${activitesDu(date).map((a) => `<div class="entree"><div style="flex:1"><div>${a.type === "montre" ? I("device-watch", 16) + " " : ""}${esc(a.nom)}</div><div class="doux">${a.minutes} min${Number(a.met) >= 6 ? " · effort soutenu (compte double)" : ""}${a.type === "montre" ? " · " + ((m) => m ? `dont ${m.minutes} min comptées en plus de la séance et des séances libres` : "rien en plus : déjà couvert par tes saisies")(activitesRetenuesDu(date).find((x) => x.type === "montre")) : ""}${window.Garmin.details(a) ? " · " + window.Garmin.details(a) : ""}${a.source === "garmin" && a.type !== "montre" && !activitesRetenuesDu(date).some((x) => x.id === a.id) ? " · c'est ta séance du programme, pas comptée en plus" : ""}</div></div>
          ${a.source === "garmin" ? `<span class="doux" style="flex:none;font-size:.75rem">Garmin</span>` : `<button class="echanger" type="button" data-suppr-libre="${a.id}" aria-label="Supprimer ${esc(a.nom)}">${I("x", 18)}</button>`}</div>`).join("")}
        ${etat.activitesIndispo && !DB.modeDemo ? `<p class="doux">Demande la mise à jour SQL <b>installation.sql</b>.</p>` : `
        <form id="f-libre" style="margin-top:8px">
          <select name="act" aria-label="Activité">${window.Calories.ACTIVITES_LIBRES.filter((a) => !a.cache).map((a) => `<option value="${a.id}">${a.nom}</option>`).join("")}</select>
          <div class="ligne" style="margin-top:8px">
            <input name="min" type="number" min="1" max="600" value="30" inputmode="numeric" aria-label="Durée en minutes"><span style="flex:none">min</span>
            <button class="bouton petit" style="flex:none">Ajouter</button>
          </div>
        </form>`}
      </div>` : ""}

      ${cartePas(jours, auj)}

      <div class="alerte">
        <b>Sécurité :</b> arrête immédiatement et consulte en cas de douleur dans la poitrine, malaise, vertige, palpitations ou essoufflement inhabituel.
        Avec un IMC ≥ 35, la HAS conseille un avis médical avant les efforts intenses.
      </div>`;

    $$("[data-lieu]").forEach((b) => (b.onclick = () => { etat.lieuSport = b.dataset.lieu; sessionStorage.setItem("lieuSport", b.dataset.lieu); router(); }));
    $$("[data-jour]").forEach((b) => (b.onclick = () => { etat.dateSport = b.dataset.jour; router(); }));
    $$("[data-sem]").forEach((b) => (b.onclick = () => { etat.dateSport = ajouterJours(date, Number(b.dataset.sem)); router(); }));
    $$("[data-k]").forEach((c) => (c.onchange = () => {
      c.checked ? coches.add(c.dataset.k) : coches.delete(c.dataset.k);
      localStorage.setItem(cocheKey, JSON.stringify([...coches]));
      c.closest(".exo").classList.toggle("coche", c.checked);
    }));
    $("#guidee") && ($("#guidee").onclick = () => { etat.seanceGuidee = seance; location.hash = "#guidee"; });
    $("#f-libre") && ($("#f-libre").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target), act = window.Calories.ACTIVITES_LIBRES.find((x) => x.id === fd.get("act"));
      try {
        await DB.ajouterActivite({ date, type: act.id, nom: act.nom, minutes: Number(fd.get("min")) || 30, met: act.met });
        await rafraichirActivites();
        const cf = cardioFait(date);
        toast(cf ? `Séance libre ajoutée (${cf.minutes} min d'endurance comptées)` : "Activité ajoutée", 4000);
        router();
      } catch (err) { toast("Erreur : " + err.message, 5000); }
    });
    $$("[data-suppr-libre]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Supprimer cette séance libre ?")) return;
      await DB.supprimerActivite(b.dataset.supprLibre); await rafraichirActivites(); router();
    }));
    // Carnet : ouvrir la saisie sous l'exercice, sans redessiner toute la page
    const items = seance.blocs.filter((b) => b.type === "circuit").flatMap((b) => b.items.map((it) => ({ it, tours: b.tours || 2 })));
    const garderPerf = (zone, it) => {
      const series = [...zone.querySelectorAll("[data-tour]")].map((x) => PG.nombre(x.value));
      const perf = PG.nettoyer({ [it.id]: { unite: it.mesure === "temps" ? "temps" : "reps", series, kg: PG.nombre(zone.querySelector("[data-kg]")?.value), leger: it.objectif?.leger } })[it.id];
      if (perf) PG.noter(date, enreg, it.id, perf);
      return perf;
    };
    const brancherPerf = (zone) => {
      const { it, tours } = items.find((x) => x.it.id === zone.dataset.perf);
      const redessiner = () => { zone.outerHTML = perfHTML(it, PG.lireNotes(date, enreg), true); brancherPerf($(`[data-perf="${it.id}"]`)); };
      const dur = zone.querySelector("[data-plus-dur]");
      const cible = dur && modifiable && P.alternatives(p, seance, it.id, s.actuel).find((e) => e.id === dur.dataset.plusDur);
      if (cible) { dur.hidden = false; dur.textContent = `Passer à « ${cible.nom} »`; dur.onclick = () => appliquerChoix({ ...choix.actuel, remplacements: { ...choix.actuel.remplacements, [dur.dataset.origine]: cible.id } }); }
      zone.querySelector("[data-noter]").onclick = () => {
        zone.innerHTML = saisiePerf(it, tours, PG.lireNotes(date, enreg));
        zone.querySelectorAll("input").forEach((x) => { x.oninput = () => (zone.dataset.touche = "1"); x.onfocus = () => x.select(); });
        zone.querySelector("[data-garder]").onclick = () => {
          if (!garderPerf(zone, it)) return toast("Indique au moins un tour");
          const c = zone.closest(".exo").querySelector("[data-k]");
          if (c && !c.checked) { c.checked = true; c.onchange(); }
          redessiner();
        };
        zone.querySelector("[data-fermer]").onclick = redessiner;
        const eff = zone.querySelector("[data-effacer]");
        if (eff) eff.onclick = () => { PG.noter(date, enreg, it.id, null); redessiner(); };
      };
    };
    $$("[data-perf]").forEach(brancherPerf);
    const appliquerChoix = (nouveau) => { choix.enregistrer(nouveau); localStorage.removeItem(cocheKey); router(); };
    $("#changer") && ($("#changer").onclick = () => appliquerChoix({ variante: (choix.actuel.variante || 0) + 1, remplacements: {} }));
    $("#annuler") && ($("#annuler").onclick = () => { choix.annuler(); localStorage.removeItem(cocheKey); router(); });
    $$("[data-zoom-geste]").forEach((b) => (b.onclick = () => b.closest(".exo").classList.toggle("zoom")));
    $$("[data-swap]").forEach((b) => (b.onclick = () => {
      const alt = P.alternatives(p, seance, b.dataset.swap, s.actuel);
      if (!alt.length) return toast("Pas d'autre exercice de ce type compatible avec ton matériel.");
      const e = alt[Math.floor(Math.random() * alt.length)];
      appliquerChoix({ ...choix.actuel, remplacements: { ...choix.actuel.remplacements, [b.dataset.origine]: e.id } });
      toast(`Remplacé par : ${e.nom}`);
    }));
    $("#refaire") && ($("#refaire").onclick = async () => {
      etat.lieuSport = enreg.lieu || etat.lieuSport;
      sessionStorage.setItem("rouverte_" + date, etat.lieuSport + choixDuJour(date, etat.lieuSport).historique.length);
      await DB.enregistrerSeance({ ...enreg, terminee: false });
      etat.seances = await DB.listerSeances(); router();
    });

    const f = $("#f-fin");
    if (f) {
      let ressenti = null;
      $$("[data-r]").forEach((b) => (b.onclick = () => { ressenti = Number(b.dataset.r); $$("[data-r]").forEach((x) => x.classList.toggle("actif", x === b)); }));
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!ressenti) return toast("Choisis ton ressenti");
        const fd = new FormData(f);
        const { id, user_id, ...base } = enreg || {};
        // une saisie commencée mais pas enregistrée compte aussi
        $$("[data-perf][data-touche]").forEach((z) => z.querySelector("[data-tour]") && garderPerf(z, items.find((x) => x.it.id === z.dataset.perf).it));
        const perf = PG.nettoyer(PG.lireNotes(date, enreg));
        await DB.enregistrerSeance({ ...base, date, lieu: etat.lieuSport, type: seance.type, contenu: { ...seance, perf }, terminee: true, ressenti, douleur: !!fd.get("douleur"), duree_min: Number(fd.get("duree")) || null, note: fd.get("note") || null });
        etat.seances = await DB.listerSeances();
        localStorage.removeItem(cocheKey);
        PG.oublierNotes(date);
        await ajusterNiveau(date, !!fd.get("douleur"));
        router();
      };
    }
  }

  async function ajusterNiveau(date, douleur) {
    const p = etat.profil;
    const delta = P.ajustementPalier(etat.seances, p);
    const avant = P.niveauEffectif(p);
    if (delta) {
      const nouveau = { ...p, palier: (p.palier || 0) + delta, palier_maj: date };
      if (P.niveauEffectif(nouveau) !== avant) {
        etat.profil = await DB.enregistrerProfil({ palier: nouveau.palier, palier_maj: date });
        return toast(delta > 0 ? `Tu progresses : passage au niveau « ${P.NOMS_NIVEAU[avant + 1]} ».` : `On lève le pied : niveau « ${P.NOMS_NIVEAU[avant - 1]} » pour récupérer.`, 4500);
      }
    }
    toast(douleur ? "Séance enregistrée. Si la douleur persiste, parles-en à un médecin ou kiné." : "Séance enregistrée");
  }

  // ================================================================
  //  PROFIL (sert aussi de 1re connexion)
  // ================================================================
  // Raccourci iPhone qui envoie les données de l'app Santé
  const NOM_RACCOURCI = "Bascule Santé";
  const LIEN_SYNCHRO = "shortcuts://run-shortcut?name=" + encodeURIComponent(NOM_RACCOURCI);
  // Raccourci Santé utilisable (clé créée et pas désactivé dans Profil › Montre & app Santé)
  const santeActif = (p) => !!p?.cle_sante && p.raccourci_sante !== false;
  const montreReliee = (p) => santeActif(p) || !!p?.garmin_relie;

  // Menu du profil : une page par thème
  const SECTIONS_PROFIL = [
    { id: "objectifs", lien: "#objectifs", icone: "check", titre: "Mes objectifs", resume: (p) => MODULES.filter((m) => mod(m.id, p)).map((m) => ({ poids: "poids", sport: "sport", repas: "menus", cal: "calories" })[m.id]).join(", ") },
    { id: "infos", icone: "user", titre: "Mes informations", resume: (p) => [p.prenom, P.age(p.date_naissance) ? P.age(p.date_naissance) + " ans" : null, p.taille_cm ? p.taille_cm + " cm" : null].filter(Boolean).join(" · ") },
    { id: "poids", icone: "scale", titre: "Poids & objectif", resume: (p) => `Objectif ${nb(p.poids_objectif)} kg · pesée chaque matin` },
    { id: "programme", icone: "barbell", titre: "Programme sportif", resume: (p) => `${(p.jours_sport || []).length} jours/semaine · ${p.lieu === "salle" ? "salle" : "maison"} · ${P.NOMS_NIVEAU[P.niveauEffectif(p)]}` },
    { id: "calories", icone: "tools-kitchen-2", titre: "Calories", resume: (p) => ("objectif_kcal" in p || DB.modeDemo) ? `Objectif ${window.Calories.objectif(p, stats().actuel).valeur} kcal/jour` + (p.objectif_kcal ? " (perso)" : p.rythme_perte ? ` · ${String(p.rythme_perte).replace(".", ",")} kg/sem.` : " (auto)") : "À activer (mise à jour SQL)" },
    { id: "menus", icone: "chef-hat", titre: "Repas & goûts", resume: () => window.EcranMenus.resume() },
    { id: "appareils", icone: "device-watch", titre: "Appareils connectés", resume: (p) => [p.garmin_relie ? "Garmin relié" : null, santeActif(p) ? "raccourci Santé" : null].filter(Boolean).join(" · ") || "Aucun appareil relié", page: true },
    { id: "garmin", cache: true, icone: "refresh", titre: "Garmin Connect", resume: (p) => p.garmin_relie ? `Relié · synchro ${p.garmin_synchro ? dateFr(p.garmin_synchro.slice(0, 10), { day: "numeric", month: "short" }) : "à venir"}` : "Non relié" },
    { id: "montre", cache: true, icone: "device-watch", titre: "Montre & app Santé", resume: (p) => {
      if (!p.cle_sante) return "Non configurée";
      if (p.raccourci_sante === false) return "Raccourci désactivé";
      const der = (etat.sante || []).slice(-1)[0];
      return der ? `Dernière synchro : ${dateFr(der.date, { day: "numeric", month: "short" })}` : "Clé créée · en attente de la 1re synchro";
    } },
    { id: "rappels", icone: "bell", titre: "Rappels & notifications", resume: (p) => [p.rappel_sport && "sport", p.rappel_pesee && "pesée", (p.rappel_pdj || p.rappel_dej || p.rappel_din) && "repas"].filter(Boolean).join(", ") || "Aucun rappel actif" },
    { id: "compte", icone: "lock", titre: "Mon compte", resume: () => etat.user.email },
  ];

  // ================================================================
  //  MES OBJECTIFS : ce que l'appli affiche (onglets, cartes, bouton +)
  // ================================================================
  function ecranObjectifs(depuisProfil) {
    const p = etat.profil, premiereFois = !Array.isArray(p.modules);
    const choix = new Set(modulesChoisis(p));
    document.getElementById("onglets").hidden = premiereFois;
    document.body.classList.remove("sans-entete");
    majEntete("profil");
    document.getElementById("titre-appli").textContent = "Mes objectifs";
    document.getElementById("sous-onglets").hidden = true;
    if (premiereFois) document.getElementById("sur-titre").textContent = "Une seule question";
    const dessiner = () => {
      ecran.innerHTML = `
        ${premiereFois ? "" : `<div class="ligne" style="margin:8px 0 4px"><a href="#profil" class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" style="flex:none">‹ Profil</a></div>`}
        <h2 style="margin:12px 4px 4px">Que veux-tu suivre ?</h2>
        <p class="doux" style="margin:0 4px">L'appli n'affiche que ce que tu coches : onglets, cartes d'Aujourd'hui et bouton +. Tes données restent toutes enregistrées, même décochées, et tout reste modifiable ici.</p>
        <div class="objectifs">${MODULES.map((m) => `
          <button type="button" class="objectif" data-module="${m.id}" aria-pressed="${choix.has(m.id)}">
            <span class="ico-tuile ${m.t}">${I(m.icone, 22)}</span>
            <span><b>${m.titre}</b><br><span class="doux">${m.info}</span></span>
            <span class="coche" aria-hidden="true">${choix.has(m.id) ? I("check", 16) : ""}</span>
          </button>`).join("")}
        </div>
        <button class="bouton" id="valider-objectifs" ${choix.size ? "" : "disabled"}>${premiereFois ? "C'est parti" : "Enregistrer"}</button>
        ${choix.size ? "" : `<p class="doux centre">Coche au moins un objectif.</p>`}`;
      $$("[data-module]").forEach((b) => (b.onclick = () => {
        const id = b.dataset.module;
        if (choix.has(id)) choix.delete(id); else choix.add(id);
        dessiner();
      }));
      $("#valider-objectifs").onclick = async () => {
        $("#valider-objectifs").disabled = true;
        const modules = MODULES.map((m) => m.id).filter((id) => choix.has(id));
        try {
          etat.profil = await DB.enregistrerProfil({ modules });
          toast("Objectifs enregistrés");
        } catch (e) {
          // base pas encore à jour : on n'insiste pas pendant cette session
          sessionStorage.setItem("objectifs_plus_tard", "1");
          toast("Impossible d'enregistrer : " + e.message);
        }
        const dest = depuisProfil && !premiereFois ? "#profil" : "#accueil";
        if (location.hash === dest) router(); else location.hash = dest;
      };
    };
    dessiner();
  }

  function ecranAppareils() {
    const p = etat.profil;
    const ligne = (sct) => `<a href="#profil-${sct.id}" class="menu-ligne">
        <span class="menu-icone" aria-hidden="true">${I(sct.icone, 22)}</span>
        <span style="flex:1"><b>${sct.titre}</b><br><span class="doux">${esc(sct.resume(p))}</span></span>
        <span aria-hidden="true" class="doux">›</span></a>`;
    ecran.innerHTML = `<div class="ligne" style="margin:8px 0 4px"><a href="#profil" class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" style="flex:none">‹ Profil</a></div>
      <h2>Appareils connectés</h2>
      <p class="doux" style="margin:0 4px 12px">Ta montre envoie tes pas et tes activités. Garmin Connect est synchronisé tout seul chaque soir ; le raccourci Santé de l'iPhone sert de solution de secours.</p>
      <nav class="menu-profil">${SECTIONS_PROFIL.filter((x) => x.id === "garmin" || x.id === "montre").map(ligne).join("")}</nav>`;
  }

  // ================================================================
  //  BOUGER › ACTIVITÉ : pas, activités de la montre et saisies, sur 7 jours
  // ================================================================
  function ecranActivite() {
    const p = etat.profil, auj = aujourdhui(), objPas = C.objectifPas || OBJECTIF_PAS;
    const jours = [...Array(7)].map((_, i) => ajouterJours(auj, -i));
    const sante = (d) => (etat.sante || []).find((x) => x.date === d) || {};
    const sa = sante(auj), maxPas = Math.max(objPas, ...jours.map((d) => Number(sante(d).pas) || 0));
    const lettres = ["D", "L", "M", "M", "J", "V", "S"];
    const barres = jours.slice().reverse().map((d, i) => {
      const v = Number(sante(d).pas) || 0, h = Math.round((v / maxPas) * 100);
      return `<rect x="${6 + i * 46}" y="${110 - h}" width="32" height="${Math.max(v ? 3 : 0, h)}" rx="6" fill="var(--principal)" ${d === auj ? "" : 'opacity=".35"'}/>${d === auj ? `<circle cx="${22 + i * 46}" cy="137" r="3.5" fill="var(--accent)"/>` : ""}
        <text x="${22 + i * 46}" y="128" text-anchor="middle" font-size="12" fill="var(--doux)" ${d === auj ? 'font-weight="600"' : ""}>${lettres[new Date(d + "T12:00:00").getDay()]}</text>`;
    }).join("");
    const yObj = 110 - Math.round((objPas / maxPas) * 100);
    const liste = jours.map((d) => {
      const acts = (etat.activites || []).filter((a) => a.date === d && a.type !== "montre");
      const seance = etat.seances.find((x) => x.date === d && x.terminee);
      if (!acts.length && !seance) return "";
      return `<div class="titre-section" style="margin-top:16px"><h3 style="margin:0">${d === auj ? "Aujourd'hui" : dateFr(d, { weekday: "long", day: "numeric", month: "short" })}</h3></div>
        <div class="carte">${seance ? `<div class="entree"><div style="flex:1"><div>${I("barbell", 16)} Séance « ${esc(seance.contenu?.titre || "du programme")} »</div><div class="doux">${seance.duree_min || "?"} min</div></div></div>` : ""}
        ${acts.map((a) => `<div class="entree"><div style="flex:1"><div>${a.source === "garmin" ? I("device-watch", 16) + " " : ""}${esc(a.nom)}</div><div class="doux">${a.minutes} min${Number(a.kcal) > 0 ? ` · ${Math.round(a.kcal)} kcal montre` : ""}${a.distance_m ? ` · ${(a.distance_m / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km` : ""}</div></div></div>`).join("")}</div>`;
    }).join("");
    ecran.innerHTML = `
      <div class="carte mise-en-avant">
        <div class="doux">Pas aujourd'hui</div>
        <div class="grand">${sa.pas ? Number(sa.pas).toLocaleString("fr-FR") : "—"}</div>
        <div class="barre"><div style="width:${Math.min(100, ((Number(sa.pas) || 0) / objPas) * 100)}%"></div></div>
        <div class="kcal-ligne"><span><b>${objPas.toLocaleString("fr-FR")}</b><br>objectif</span><span><b>${sa.minutes_exercice ?? "—"}</b><br>min intensives</span><span><b>${sa.kcal_actives ?? "—"}</b><br>kcal actives</span></div>
      </div>
      <div class="ligne" style="gap:8px;margin:12px 0">
        <button class="bouton petit" id="act-ajout">${I("plus", 16)} Activité</button>
        <button class="bouton petit secondaire" id="act-pas">${I("walk", 16)} Pas</button>
        ${montreReliee(p) ? `<a class="bouton petit secondaire" data-synchro href="${LIEN_SYNCHRO}">${I("refresh", 16)} Synchro</a>` : `<a class="bouton petit secondaire" href="#profil-appareils">${I("device-watch", 16)} Relier</a>`}
      </div>
      <div class="carte"><h3 style="margin-top:0">Mes pas sur 7 jours</h3>
        <svg viewBox="0 0 330 142" class="svg-large" role="img" aria-label="Pas des 7 derniers jours">
          <line x1="0" x2="330" y1="${yObj}" y2="${yObj}" stroke="var(--doux)" stroke-dasharray="4 4" stroke-width="1.5"/>${barres}</svg>
        <div class="doux">Ligne pointillée : objectif de ${objPas.toLocaleString("fr-FR")} pas.</div></div>
      ${liste || `<p class="doux centre" style="margin-top:20px">Aucune activité cette semaine. Relie ta montre ou ajoute une marche avec le bouton « Activité ».</p>`}`;
    $("#act-ajout").onclick = () => window.Ajout.activite();
    $("#act-pas").onclick = () => window.Ajout.pas();
  }

  function menuProfil() {
    const p = etat.profil;
    ecran.innerHTML = `
      <div class="carte profil-carte">
        <div class="avatar">${esc((p.prenom || "?").trim().charAt(0).toUpperCase())}</div>
        <div class="moyen">${esc(p.prenom || "Mon profil")}</div>
        <div class="doux">${esc(etat.user.email)}${DB.modeDemo ? " · mode démo" : ""}</div>
        <div class="profil-chiffres">
          <div><b>${window.Calories.objectif(p, stats().actuel).valeur.toLocaleString("fr-FR")}</b><div class="doux">kcal / jour</div></div>
          <div><b>${nb(p.poids_objectif)} kg</b><div class="doux">objectif</div></div>
          <div><b>${(p.jours_sport || []).length}</b><div class="doux">séances / sem.</div></div>
        </div>
      </div>
      <nav class="menu-profil">${SECTIONS_PROFIL.filter((sct) => !sct.cache).filter((sct) => !({ programme: "sport", menus: "repas" })[sct.id] || mod(({ programme: "sport", menus: "repas" })[sct.id])).map((sct) => `
        <a href="${sct.lien || "#profil-" + sct.id}" class="menu-ligne">
          <span class="menu-icone" aria-hidden="true">${I(sct.icone, 22)}</span>
          <span style="flex:1"><b>${sct.titre}</b><br><span class="doux">${esc(sct.resume(p))}</span></span>
          <span aria-hidden="true" class="doux">›</span>
        </a>`).join("")}
      </nav>`;
  }

  function ecranProfil(premiere, section) {
    if (!premiere && !section) return menuProfil();
    if (section === "appareils") return ecranAppareils();
    const p = etat.profil || { jour_pesee: 1, niveau: "sedentaire", lieu: "maison", jours_sport: [1, 3, 5], duree_seance: 45, limitations: [], materiel_maison: ["chaise", "exterieur"], materiel_salle: ["velo", "tapis_course", "elliptique", "presse", "chest_press", "tirage_vertical", "rowing_machine", "halteres", "exterieur"] };
    document.getElementById("onglets").hidden = premiere;
    const voir = (k) => premiere || section === k;
    const sct = SECTIONS_PROFIL.find((x) => x.id === section);
    if (!premiere && !sct) { location.hash = "#profil"; return; }
    const avecCalories = DB.modeDemo || (etat.profil && "objectif_kcal" in etat.profil);
    const avecRappels = DB.modeDemo || (etat.profil && "rappel_sport" in etat.profil);
    const avecRappelsRepas = DB.modeDemo || (etat.profil && "rappel_pdj" in etat.profil);
    const coche = (liste, v) => ((liste || []).includes(v) ? "checked" : "");
    const puces = (nom, options, valeurs, type = "checkbox") => `<div class="puces">${options.map(([v, l]) =>
      `<label class="puce"><input type="${type}" name="${nom}" value="${v}" ${type === "radio" ? (String(valeurs) === String(v) ? "checked" : "") : coche(valeurs, v)}><span>${l}</span></label>`).join("")}</div><input type="hidden" name="_groupe" value="${nom}">`;
    const matos = (lieu, valeurs) => puces("materiel_" + lieu, window.MATERIEL.filter((m) => m.lieux.includes(lieu)).map((m) => [m.id, m.nom]), valeurs);
    const ordreJours = [1, 2, 3, 4, 5, 6, 0];
    // heure du rappel de pesée pour un jour (0 = dimanche) : réglage par jour, sinon l'heure unique d'avant
    const heurePesee = (p, j) => { const h = p.rappel_pesee_heures; return h && j in h ? (h[j] || "") : (p.rappel_pesee_heure || "08:00"); };
    const rappel = (nom, label, heureNom, heureDefaut) => `
      <div class="rappel-ligne">
        <label class="puce" style="flex:1"><input type="checkbox" name="${nom}" ${p[nom] ? "checked" : ""}><span>${label}</span></label>
        <input type="time" name="${heureNom}" value="${p[heureNom] || heureDefaut}" aria-label="Heure ${label}" style="width:110px;flex:none">
      </div><input type="hidden" name="_bool" value="${nom}">`;

    const formulaire = `
      ${voir("infos") ? `<div class="carte">
        <h3 class="titre-ico">${I("user")} Moi</h3>
        <label>Prénom</label><input name="prenom" value="${esc(p.prenom)}" required>
        <div class="ligne">
          <div><label>Sexe</label><select name="sexe"><option value="homme" ${p.sexe === "homme" ? "selected" : ""}>Homme</option><option value="femme" ${p.sexe === "femme" ? "selected" : ""}>Femme</option></select></div>
          <div><label>Date de naissance</label><input type="date" name="date_naissance" value="${p.date_naissance || ""}"></div>
        </div>
        <label>Taille (cm)</label><input type="number" name="taille_cm" min="100" max="250" value="${p.taille_cm || ""}" inputmode="numeric" required>
      </div>` : ""}

      ${voir("poids") ? `<div class="carte">
        <h3 class="titre-ico">${I("scale")} Poids</h3>
        <div class="ligne">
          <div><label>Poids au départ (kg)</label><input type="number" name="poids_depart" step="0.1" value="${p.poids_depart || ""}" inputmode="decimal" required></div>
          <div><label>Date de départ</label><input type="date" name="date_depart" value="${p.date_depart || aujourdhui()}" max="${aujourdhui()}" required></div>
        </div>
        ${premiere ? `<label>Poids actuel (kg), si tu as déjà commencé</label><input type="number" name="poids_actuel" step="0.1" inputmode="decimal">` : ""}
        <label>Objectif de poids (kg)</label><input type="number" name="poids_objectif" step="0.1" value="${p.poids_objectif || ""}" inputmode="decimal" required>
        <p class="doux" id="aide-objectif"></p>
        <p class="doux" style="margin-bottom:0">Pesée conseillée : chaque matin, à jeun. L'appli suit la moyenne sur 7 jours pour lisser les variations d'eau.</p>
      </div>` : ""}

      ${voir("programme") ? `<div class="carte">
        <h3 class="titre-ico">${I("run")} Condition physique</h3>
        <label>Niveau actuel</label>
        <select name="niveau">${Object.entries(NIVEAUX).map(([v, l]) => `<option value="${v}" ${p.niveau === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        <label>Zones sensibles / douleurs (le programme les ménage)</label>
        ${puces("limitations", Object.entries(LIMITATIONS), p.limitations)}
      </div>
      <div class="carte">
        <h3 class="titre-ico">${I("calendar")} Organisation</h3>
        <label>Lieu habituel</label>
        ${puces("lieu", [["maison", "Maison"], ["salle", "Salle"]], p.lieu, "radio")}
        <label>Jours de sport</label>
        ${puces("jours_sport", ordreJours.map((j) => [j, JOURS_COURTS[j]]), p.jours_sport)}
        <label>Durée maximale d'une séance</label>
        ${puces("duree_seance", [[30, "30 min"], [45, "45 min"], [60, "60 min"], [75, "75 min"]], p.duree_seance, "radio")}
      </div>
      <div class="carte"><h3 class="titre-ico">${I("home")} Matériel à la maison</h3>${matos("maison", p.materiel_maison)}</div>
      <div class="carte"><h3 class="titre-ico">${I("barbell")} Matériel en salle</h3>${matos("salle", p.materiel_salle)}</div>` : ""}

      ${voir("calories") && !premiere ? (avecCalories ? `<div class="carte">
        <h3 class="titre-ico">${I("tools-kitchen-2")} Calories</h3>
        <label>Ta journée, hors sport</label>
        <select name="activite_quotidienne">${Object.entries(window.Calories.R.activites).map(([v, o]) => `<option value="${v}" ${(p.activite_quotidienne || "assis") === v ? "selected" : ""}>${o.nom}</option>`).join("")}</select>
        ${"rythme_perte" in p || DB.modeDemo ? `<label>Rythme de perte visé</label>
        <select name="rythme_perte">${Object.entries(window.Calories.R.rythmes).map(([v, o]) => `<option value="${v}" ${String(Number(p.rythme_perte || 0.5)) === v ? "selected" : ""}>${o.nom}</option>`).join("")}</select>
        <label>Calories du sport ajoutées à ton budget</label>
        <select name="part_sport">${Object.entries(window.Calories.R.partsSport).map(([v, t]) => `<option value="${v}" ${String(p.part_sport ?? 100) === v ? "selected" : ""}>${t}</option>`).join("")}</select>
        <p class="doux">Les montres et les calculs surestiment souvent le sport : n'en compter que la moitié aide à perdre au rythme prévu.</p>` : `<div class="alerte">Pour choisir ton rythme de perte, lance la mise à jour SQL <b>installation.sql</b>.</div>`}
        ${window.Calories.objectif(p, stats().actuel).auPlancher ? `<div class="alerte">Avec ce rythme, le calcul descend sous ${window.Calories.R.plancher[p.sexe === "femme" ? "femme" : "homme"]} kcal : l'objectif est bloqué à ce minimum, donc la perte sera un peu moins rapide.</div>` : ""}
        <label>Objectif par jour (kcal), laisse vide pour le calcul automatique</label>
        <input type="number" name="objectif_kcal" min="1000" max="5000" step="10" inputmode="numeric" value="${p.objectif_kcal || ""}" placeholder="${window.Calories.objectif(p, stats().actuel).objectif} (calcul auto)">
        <p class="doux" style="margin-bottom:0">Calcul auto : métabolisme de base (Mifflin-St Jeor) × activité − ${window.Calories.deficitDe(p)} kcal selon ton rythme, jamais sous ${window.Calories.R.plancher[p.sexe === "femme" ? "femme" : "homme"]} kcal. Les calories du sport s'ajoutent à ton budget du jour. À valider avec ton médecin ou un diététicien.</p>
      </div>` : `<div class="alerte">Le suivi des calories demande la mise à jour SQL <b>installation.sql</b> dans Supabase.</div>`) : ""}

      ${voir("rappels") && !premiere ? (avecRappels ? `<div class="carte">
        <h3 class="titre-ico">${I("barbell")} Sport</h3>
        <label class="puce"><input type="checkbox" name="rappel_sport" ${p.rappel_sport ? "checked" : ""}><span>Me rappeler ma séance (jours de sport)</span></label><input type="hidden" name="_bool" value="rappel_sport">
        <div class="ligne">
          <div><label>En semaine à</label><input type="time" name="rappel_sport_semaine" value="${p.rappel_sport_semaine || "17:15"}"></div>
          <div><label>Le week-end à</label><input type="time" name="rappel_sport_weekend" value="${p.rappel_sport_weekend || "09:00"}"></div>
        </div>
      </div>
      <div class="carte">
        <h3 class="titre-ico">${I("scale")} Pesée</h3>
        <label class="puce"><input type="checkbox" name="rappel_pesee" ${p.rappel_pesee ? "checked" : ""}><span>Me rappeler de me peser chaque matin</span></label><input type="hidden" name="_bool" value="rappel_pesee">
        <p class="doux" style="margin:8px 0 4px">Une heure pour chaque jour. Laisse vide un jour sans rappel.</p>
        ${ordreJours.map((j) => `<div class="rappel-ligne">
          <span style="flex:1">${JOURS[j]}</span>
          <input type="time" name="rappel_pesee_h${j}" value="${heurePesee(p, j)}" aria-label="Heure de pesée le ${JOURS[j].toLowerCase()}" style="width:110px;flex:none">
        </div>`).join("")}
        <button type="button" class="lien" id="pesee-meme-heure" style="margin-top:8px">Mettre l'heure du lundi tous les jours</button>
      </div>
      <div class="carte">
        <h3 class="titre-ico">${I("tools-kitchen-2")} Repas</h3>
        ${avecRappelsRepas ? `
          ${rappel("rappel_pdj", "Petit-déjeuner", "rappel_pdj_heure", "08:30")}
          ${rappel("rappel_dej", "Déjeuner", "rappel_dej_heure", "13:00")}
          ${rappel("rappel_din", "Dîner", "rappel_din_heure", "20:00")}
          <p class="doux" style="margin-bottom:0">Le rappel n'est envoyé que si le repas n'est pas encore noté.</p>`
          : `<p class="doux">Demande la mise à jour SQL <b>installation.sql</b>.</p>`}
      </div>
      <p class="doux" style="margin:0 4px 12px">Pas de rappel si la séance est déjà faite ou la pesée déjà notée.</p>` : `<div class="alerte">Les rappels demandent la mise à jour SQL <b>installation.sql</b>.</div>`) : ""}`;

    if (section === "montre") return pageMontre(p, sct);
    if (section === "garmin") return window.Garmin.page(p, sct);
    if (section === "menus") return window.EcranMenus.questionnaire(true);
    const aFormulaire = section !== "compte";
    ecran.innerHTML = `
      ${premiere ? `<h2>Bienvenue</h2><p class="doux" style="margin:0 4px 12px">Quelques informations pour personnaliser ton suivi et ton programme. Tout reste modifiable ensuite.</p>`
        : `<div class="ligne" style="margin:8px 0 4px"><a class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" href="#profil" style="flex:none">‹ Profil</a><span></span></div><h2 class="titre-ico">${I(sct.icone, 24)} ${sct.titre}</h2>`}
      ${aFormulaire ? `<form id="f-profil">${formulaire}${premiere ? `<button class="bouton">Créer mon profil</button>` : ""}</form>` : ""}
      ${voir("rappels") && !premiere ? `<h2 class="titre-ico">${I("device-mobile", 24)} Notifications sur cet appareil</h2><div class="carte" id="bloc-notif"><p class="doux">Vérification…</p></div>` : ""}
      ${premiere ? `<button class="lien" id="deco">Se déconnecter</button>` : ""}
      ${section === "compte" ? `
        <div class="carte">
          <div class="doux">Connecté : <b>${esc(etat.user.email)}</b>${DB.modeDemo ? " (mode démo)" : ""}</div>
          <div class="doux">Niveau du programme : <b>${P.NOMS_NIVEAU[P.niveauEffectif(p)]}</b> (s'ajuste à ton ressenti)</div>
        </div>
        <div class="carte">
          <h3 class="titre-ico">${I("key")} Mot de passe</h3>
          <label>Nouveau mot de passe</label><input type="password" id="nv-mdp" minlength="6" autocomplete="new-password">
          <label class="voir-mdp"><input type="checkbox" class="afficher-mdp"> Afficher le mot de passe</label>
          <button class="bouton secondaire" id="chg-mdp">Changer le mot de passe</button>
        </div>
        <div class="carte">
          <h3 class="titre-ico">${I("download")} Mes données</h3>
          <button class="bouton secondaire" id="export">Exporter mes pesées (CSV)</button>
        </div>
        <div class="carte"><button class="bouton danger" id="deco">Se déconnecter</button></div>` : ""}`;

    if ($("#aide-objectif")) {
      const majAide = () => {
        const t = Number($("[name=taille_cm]")?.value || p.taille_cm), d = Number($("[name=poids_depart]").value);
        if (!t || !d) return ($("#aide-objectif").textContent = "");
        const pour = (imc) => nb(imc * (t / 100) ** 2);
        $("#aide-objectif").innerHTML = `Repères : −10 % du départ = <b>${nb(d * 0.9)} kg</b> (1re étape conseillée) · IMC 30 = <b>${pour(30)} kg</b> · IMC 25 = <b>${pour(25)} kg</b>`;
      };
      ["taille_cm", "poids_depart"].forEach((n) => $(`[name=${n}]`)?.addEventListener("input", majAide));
      majAide();
    }
    if (voir("rappels") && !premiere) blocNotifications();
    $("#pesee-meme-heure") && ($("#pesee-meme-heure").onclick = () => {
      const h = $("[name=rappel_pesee_h1]").value;
      for (let j = 0; j < 7; j++) $(`[name=rappel_pesee_h${j}]`).value = h;
      toast(h ? `Rappel de pesée à ${h} tous les jours. Pense à enregistrer.` : "Rappels de pesée vidés. Pense à enregistrer.");
    });

    const form = $("#f-profil");
    if (form) boutonEnregistrer("f-profil", premiere ? "Créer mon profil" : "Enregistrer");
    if (form) form.onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const present = (n) => form.querySelector(`[name="${n}"]`) !== null;
      const groupes = new Set(f.getAll("_groupe")), bools = new Set(f.getAll("_bool"));
      const d = {};
      // champs simples présents sur la page
      for (const n of ["prenom", "sexe", "date_naissance", "date_depart", "niveau", "activite_quotidienne",
        "rappel_sport_semaine", "rappel_sport_weekend", "rappel_pesee_heure", "rappel_pdj_heure", "rappel_dej_heure", "rappel_din_heure"]) {
        if (present(n)) d[n] = (f.get(n) || "").trim() || null;
      }
      for (const n of ["taille_cm", "poids_depart", "poids_objectif"]) if (present(n)) d[n] = Number(f.get(n));
      if (present("rythme_perte")) d.rythme_perte = Number(f.get("rythme_perte")) || 0.5;
      if (present("part_sport")) d.part_sport = Number(f.get("part_sport"));
      if (present("objectif_kcal")) d.objectif_kcal = Number(f.get("objectif_kcal")) || null;
      if (present("rappel_sport")) bools.add("rappel_sport");
      for (const n of bools) d[n] = !!f.get(n);
      // groupes de puces (cases et boutons radio)
      for (const g of groupes) {
        if (g === "lieu") d.lieu = f.get("lieu") || "maison";
        else if (g === "duree_seance") d.duree_seance = Number(f.get("duree_seance") || 45);
        else if (g === "jours_sport") d.jours_sport = f.getAll("jours_sport").map(Number);
        else d[g] = f.getAll(g);
      }
      if (d.jours_sport && !d.jours_sport.length) return toast("Choisis au moins un jour de sport.");
      const dep = d.poids_depart ?? Number(p.poids_depart), obj = d.poids_objectif ?? Number(p.poids_objectif);
      if (dep && obj && obj >= dep) return toast("L'objectif doit être inférieur au poids de départ.");
      if (avecRappels || premiere) d.fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris";
      if (present("rappel_pesee_h1")) {
        d.rappel_pesee_heures = {};
        for (let j = 0; j < 7; j++) d.rappel_pesee_heures[j] = (f.get("rappel_pesee_h" + j) || "").trim();
        d.rappel_pesee_heure = d.rappel_pesee_heures[1] || Object.values(d.rappel_pesee_heures).find(Boolean) || "08:00";
      }
      if (section === "rappels") {
        // un changement d'heure le jour même reste pris en compte
        Object.assign(d, { rappel_sport_envoye: null, rappel_pesee_envoye: null });
        if (avecRappelsRepas) Object.assign(d, { rappel_pdj_envoye: null, rappel_dej_envoye: null, rappel_din_envoye: null });
      }
      if (premiere) { d.programme_debut = aujourdhui(); d.palier = 0; if (!avecRappels) delete d.fuseau; }
      try {
        etat.profil = await DB.enregistrerProfil(d);
        const actuel = Number(f.get("poids_actuel"));
        if (premiere && actuel && d.date_depart !== aujourdhui()) await DB.ajouterPesee({ date: aujourdhui(), poids: actuel });
        await chargerDonnees();
        toast(premiere ? "Profil créé" : "Enregistré");
        if (premiere) { location.hash = "#objectifs"; return; }
        location.hash = "#profil"; router();
      } catch (err) { toast("Erreur : " + err.message, 5000); }
    };
    $("#deco") && ($("#deco").onclick = async () => { await DB.deconnexion(); Object.assign(etat, { user: null, profil: null, pesees: [], seances: [] }); location.hash = ""; router(); });
    $("#chg-mdp") && ($("#chg-mdp").onclick = async () => {
      const v = $("#nv-mdp").value;
      if (v.length < 6) return toast("6 caractères minimum.");
      try { await DB.changerMotDePasse(v); $("#nv-mdp").value = ""; toast("Mot de passe modifié"); } catch (err) { toast(err.message); }
    });
    $("#export") && ($("#export").onclick = () => {
      const csv = "date;poids;tour_taille\n" + points().map((x) => `${x.date};${String(x.poids).replace(".", ",")};${x.tour_taille ?? ""}`).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
      a.download = "mes-pesees.csv"; a.click();
    });
  }



  // ================================================================
  //  CHRONO : affichage commun (séance guidée + intervalles libres)
  //  Le minuteur vit en dehors des écrans : il continue quand on
  //  change d'onglet (barre en bas pour y revenir).
  // ================================================================
  const CH = window.Chrono;
  const PHASES = { travail: "C'EST PARTI", repos: "RÉCUPÉRATION", prepa: "PRÉPARE-TOI" };
  const pageCourante = () => (location.hash || "#accueil").slice(1);

  function interrupteursSon() {
    return `<div class="ligne ch-options">
      <label class="puce"><input type="checkbox" id="opt-son" ${CH.Sons.actif ? "checked" : ""}><span>${I("bell", 18)} Bips</span></label>
      <label class="puce"><input type="checkbox" id="opt-voix" ${CH.Sons.voix ? "checked" : ""}><span>${I("message-2", 18)} Voix</span></label>
      <label class="puce"><input type="checkbox" id="opt-ecran" ${CH.Sons.ecran ? "checked" : ""}><span>${I("sun", 18)} Écran allumé</span></label>
      <button type="button" class="puce-btn" id="opt-test">${I("volume", 18)} Tester</button>
    </div>`;
  }
  function brancherInterrupteurs() {
    $("#opt-son").onchange = (e) => { CH.Sons.actif = e.target.checked; };
    $("#opt-voix").onchange = (e) => { CH.Sons.voix = e.target.checked; };
    $("#opt-ecran").onchange = (e) => { CH.Sons.ecran = e.target.checked; };
    $("#opt-test").onclick = () => CH.Sons.tester();
  }

  // Barre flottante quand le chrono tourne sur un autre onglet
  CH.majBarre = (m) => {
    const barre = document.getElementById("mini-chrono");
    if (!m || !etat.user || pageCourante() === m.infos.route) { barre.hidden = true; return; }
    barre.hidden = false;
    barre.className = "mini-chrono phase-" + (m.etape.actif ? "travail" : m.etape.phase);
    barre.innerHTML = `<span>${I(m.enPause ? "player-pause" : "stopwatch", 18)} <b>${esc(m.etape.nom)}</b></span><span class="mc-temps">${CH.format(m.restantEtape)}</span><span>›</span>`;
  };
  document.getElementById("mini-chrono").onclick = () => { if (CH.actif) location.hash = "#" + CH.actif.infos.route; };

  CH.surFin = (m, total) => {
    const minutes = Math.max(1, Math.round(total / 60));
    if (m.infos.route === "guidee") etat.dureeChrono = { date: m.infos.date, min: minutes };
    if (pageCourante() !== m.infos.route) return toast(`${m.infos.titre} terminée (${minutes} min) !`, 5000);
    ecran.innerHTML = `<div class="carte centre" style="margin-top:32px">
      <div class="fin-ico">${I("trophy", 56)}</div><h2>${esc(m.infos.titre)} terminée</h2>
      <p class="doux">${minutes} min d'effort</p>
      ${m.infos.route === "guidee" ? `<button class="bouton" id="fin-ok">Valider et donner mon ressenti</button>` : ""}
      <button class="bouton secondaire" id="fin-retour">${m.infos.route === "guidee" ? "Retour au programme" : "Nouveau chrono"}</button></div>`;
    const versSport = () => { etat.dateSport = m.infos.date; location.hash = "#sport"; setTimeout(() => document.getElementById("f-fin")?.scrollIntoView({ behavior: "smooth" }), 300); };
    $("#fin-ok") && ($("#fin-ok").onclick = versSport);
    $("#fin-retour").onclick = () => (m.infos.route === "guidee" ? versSport() : router());
  };

  function lancerChrono(etapes, infos) {
    if (CH.actif) {
      if (!confirm("Un chrono est déjà en cours. L'arrêter et en lancer un nouveau ?")) return;
      CH.actif.arreter();
    }
    const m = new CH.Minuteur(etapes, infos);
    CH.actif = m;
    afficherChrono(m);
    m.demarrer();
  }

  function afficherChrono(m) {
    const R = 120, CIRC = 2 * Math.PI * R;
    ecran.innerHTML = `
      <div class="chrono" id="ch">
        <div class="ch-haut"><span id="ch-bloc"></span><span id="ch-info"></span></div>
        <div class="ch-phase" id="ch-phase"></div>
        <div class="ch-nom" id="ch-nom"></div>
        <div class="ch-detail" id="ch-detail"></div>
        <div class="ch-perf" id="ch-perf" hidden></div>
        <div class="ch-anneau" id="ch-anneau">
          <div class="ch-temps-haut" id="ch-temps-haut"></div>
          <div class="ch-cercle">
            <svg viewBox="0 0 280 280"><circle cx="140" cy="140" r="${R}" class="ch-fond" fill="none"/><circle cx="140" cy="140" r="${R}" class="ch-progres" id="ch-arc" fill="none" stroke-dasharray="${CIRC}" stroke-dashoffset="0"/></svg>
            <div class="ch-temps" id="ch-temps">0:00</div>
            <div class="ch-geste" id="ch-geste"></div>
          </div>
        </div>
        <button class="bouton ch-fait" id="ch-fait" hidden>${I("check", 20)} Fait, exercice suivant</button>
        <div class="ch-consigne" id="ch-consigne"></div>
        <div class="ch-suivant" id="ch-suivant"></div>
        <div class="ch-boutons">
          <button id="ch-prec" aria-label="Précédent">${I("player-skip-back", 26)}</button>
          <button id="ch-play" class="ch-play" aria-label="Lecture / pause">${I("player-play", 30)}</button>
          <button id="ch-suiv" aria-label="Suivant">${I("player-skip-forward", 26)}</button>
        </div>
        <div class="ch-global"><div class="ch-barre"><div id="ch-barre"></div></div>
          <div class="ligne doux"><span id="ch-ecoule"></span><span id="ch-restant" style="text-align:right"></span></div></div>
        ${interrupteursSon()}
        <button class="lien" id="ch-stop">Arrêter</button>
      </div>`;
    brancherInterrupteurs();
    Page.aller(0);
    const el = (id) => document.getElementById(id);

    // Pendant la récupération : noter le tour qui vient d'être fait
    let perfAffichee = -1;
    const majPerf = () => {
      const i = m.i;
      if (perfAffichee === i) return;
      perfAffichee = i;
      const fait = m.etapes[i].phase === "repos" ? m.etapes[i - 1] : null;
      const p = m.infos.route === "guidee" && fait?.perf && fait.cote !== "gauche" ? fait.perf : null;
      const zone = el("ch-perf");
      zone.hidden = !p;
      if (!p) return (zone.innerHTML = "");
      const enreg = seanceEnreg(m.infos.date), deja = PG.lireNotes(m.infos.date, enreg)[p.id];
      const pas = p.unite === "temps" ? PG.R.pasTemps : 1;
      let note = !!deja?.series?.[p.tour - 1], v = note ? deja.series[p.tour - 1] : p.valeur, kg = deja ? deja.kg : p.kg;
      const garder = () => { PG.noterTour(m.infos.date, enreg, p, v, kg); note = true; };
      const reglage = (nom, quoi, valeur) => `<div class="ligne ch-reglage"><span>${nom}</span>
        <div class="ch-compteur"><button type="button" data-${quoi}="-1" aria-label="${nom} : moins">−</button><b>${valeur}</b><button type="button" data-${quoi}="1" aria-label="${nom} : plus">+</button></div></div>`;
      const rendre = () => {
        zone.innerHTML = reglage(p.unite === "temps" ? "Secondes tenues" : "Répétitions faites", "v", v)
          + (PG.aCharge(p.id) ? reglage("Kilos", "kg", kg ? PG.kgFr(kg).replace(" kg", "") : "—") : "")
          + `<button type="button" class="bouton secondaire" data-garder ${note ? "disabled" : ""}>${note ? `${I("check", 18)} Tour noté` : "Noter ce tour"}</button>`;
        zone.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { v = Math.max(1, v + Number(b.dataset.v) * pas); if (note) garder(); rendre(); }));
        zone.querySelectorAll("[data-kg]").forEach((b) => (b.onclick = () => { kg = Math.max(0, (kg || 0) + Number(b.dataset.kg) * PG.pasCharge(p.id)) || null; if (note) garder(); rendre(); }));
        zone.querySelector("[data-garder]").onclick = () => { garder(); rendre(); };
      };
      rendre();
    };

    m.vue = () => {
      if (!el("ch")) { m.vue = null; return; }
      const e = m.etape, n = m.prochaine, reste = m.restantEtape;
      el("ch").className = "chrono phase-" + (e.actif ? "travail" : e.phase) + (m.enPause ? " en-pause" : "");
      el("ch-bloc").textContent = e.bloc || "";
      el("ch-info").textContent = e.info || "";
      el("ch-phase").textContent = m.enPause ? (m.repris ? "APPUIE SUR LECTURE POUR REPRENDRE" : "EN PAUSE") : PHASES[e.phase];
      if (!m.enPause) m.repris = false;
      el("ch-nom").textContent = e.nom;
      el("ch-detail").textContent = e.detail || "";
      el("ch-temps").textContent = el("ch-temps-haut").textContent = CH.format(reste);
      el("ch-arc").setAttribute("stroke-dashoffset", String(CIRC * (1 - reste / e.duree)));
      el("ch-consigne").textContent = e.consigne || "";
      // le geste dans le cercle (pendant l'exercice, ou le prochain pendant « Prépare-toi » et le repos)
      const cible = e.phase === "travail" ? e : n?.phase === "travail" ? n : null;
      const g = cible && window.Gestes?.existe(cible.id) ? cible.id : "";
      if (el("ch-geste").dataset.id !== g) { el("ch-geste").dataset.id = g; el("ch-geste").innerHTML = g ? window.Gestes.figure(g, 200) : ""; el("ch-anneau").classList.toggle("avec-geste", !!g); }
      el("ch-suivant").innerHTML = n ? `Ensuite : <b>${esc(n.nom)}</b>${n.phase === "travail" && n.detail && n.reps ? " · " + esc(n.detail) : ""}` : "Dernière étape";
      majPerf();
      el("ch-play").innerHTML = I(m.enPause ? "player-play" : "player-pause", 30);
      el("ch-fait").hidden = !(e.phase === "travail" && e.reps && !m.enPause);
      const tot = m.dureeTotale, fait = m.tempsTotal;
      el("ch-barre").style.width = (fait / tot) * 100 + "%";
      el("ch-ecoule").textContent = "Écoulé " + CH.format(fait);
      el("ch-restant").textContent = "Reste " + CH.format(tot - fait);
    };
    el("ch-play").onclick = () => m.basculer();
    el("ch-suiv").onclick = () => m.suivant();
    el("ch-fait").onclick = () => m.suivant();
    el("ch-prec").onclick = () => m.precedent();
    el("ch-stop").onclick = () => { if (confirm("Arrêter le chrono ?")) { m.arreter(); router(); } };
    m.vue();
  }

  // ---------------- Séance guidée (depuis l'onglet Sport) ----------------
  function ecranGuidee() {
    if (CH.actif?.infos.route === "guidee") return afficherChrono(CH.actif);
    const seance = etat.seanceGuidee;
    if (!seance) { location.hash = "#sport"; return; }
    const blocs = seance.blocs.filter((b) => CH.typeBloc(b) !== "info");
    const tours = {};
    blocs.forEach((b, i) => { if (CH.typeBloc(b) === "circuit") tours[i] = b.tours ?? 2; });
    const total = () => CH.construireEtapes(seance, { tours }).reduce((t, e) => t + e.duree, 0);

    const rendre = () => {
      ecran.innerHTML = `
        <h2 class="titre-ico">${I("player-play", 24)} Séance guidée</h2>
        <div class="carte">
          <h3>${esc(seance.titre)}</h3>
          <div class="doux">${dateFr(seance.date, { weekday: "long", day: "numeric", month: "long" })} · ${seance.lieu === "salle" ? "en salle" : "à la maison"}</div>
          <div class="grand" style="margin-top:8px">${CH.format(total())}</div><div class="doux">durée totale estimée</div>
        </div>
        ${blocs.map((b, i) => `<div class="carte">
          <h3>${esc(b.titre.split(" — ")[0])}</h3>
          <div class="doux">${b.items.map((it) => esc(it.nom)).join(" · ")}</div>
          ${tours[i] != null ? `<div class="ligne" style="margin-top:12px"><span>Nombre de tours</span>
            <div class="ch-compteur"><button type="button" data-moins="${i}">−</button><b>${tours[i]}</b><button type="button" data-plus="${i}">+</button></div></div>` : ""}
        </div>`).join("")}
        <div class="carte">${interrupteursSon()}
          <p class="doux" style="margin-bottom:0">Les bips sonnent même écran verrouillé et en mode silencieux (comme une musique) : tu peux verrouiller le téléphone pour économiser la batterie. La voix, elle, ne parle que quand l'écran est allumé. Pour les exercices en répétitions, appuie sur « Fait » dès que tu as fini.</p>
        </div>
        <button class="bouton" id="go">${I("player-play", 20)} Démarrer</button>
        <button class="bouton secondaire" id="retour">Retour au programme</button>`;
      brancherInterrupteurs();
      $$("[data-plus]").forEach((b) => (b.onclick = () => { tours[b.dataset.plus] = Math.min(6, tours[b.dataset.plus] + 1); rendre(); }));
      $$("[data-moins]").forEach((b) => (b.onclick = () => { tours[b.dataset.moins] = Math.max(1, tours[b.dataset.moins] - 1); rendre(); }));
      $("#retour").onclick = () => (location.hash = "#sport");
      $("#go").onclick = () => lancerChrono(CH.construireEtapes(seance, { tours }), { route: "guidee", titre: "Séance", date: seance.date });
    };
    rendre();
  }

  // ---------------- Onglet Chrono : intervalles libres ----------------
  function ecranChrono() {
    if (CH.actif?.infos.route === "chrono") return afficherChrono(CH.actif);
    const PRESETS = [
      { nom: "Doux 30/30", travail: 30, repos: 30, tours: 8 },
      { nom: "40/20", travail: 40, repos: 20, tours: 8 },
      { nom: "Gainage 20/40", travail: 20, repos: 40, tours: 6 },
      { nom: "1 min / 1 min", travail: 60, repos: 60, tours: 10 },
      { nom: "Marche 2/2 min", travail: 120, repos: 120, tours: 6 },
    ];
    const r = JSON.parse(localStorage.getItem("chrono_libre") || '{"travail":30,"repos":30,"tours":8,"nom":""}');
    const total = () => r.travail * r.tours + r.repos * Math.max(0, r.tours - 1) + CH.R.preparation;
    const champ = (cle, label, min, max, pas) => `<div class="ligne ch-reglage"><span>${label}</span>
      <div class="ch-compteur"><button type="button" data-cle="${cle}" data-pas="${-pas}" data-min="${min}" data-max="${max}">−</button>
      <b>${cle === "tours" ? r[cle] : CH.format(r[cle])}</b>
      <button type="button" data-cle="${cle}" data-pas="${pas}" data-min="${min}" data-max="${max}">+</button></div></div>`;
    const sauver = () => localStorage.setItem("chrono_libre", JSON.stringify(r));
    const rendre = () => {
      ecran.innerHTML = `
        <h2 class="titre-ico">${I("stopwatch", 24)} Minuteur d'intervalles</h2>
        <div class="carte">
          <label>Modèles rapides</label>
          <div class="puces">${PRESETS.map((p, i) => `<button type="button" class="badge" data-preset="${i}">${p.nom}</button>`).join("")}</div>
        </div>
        <div class="carte">
          ${champ("travail", "Effort", 5, 600, 5)}
          ${champ("repos", "Récupération", 0, 600, 5)}
          ${champ("tours", "Nombre de tours", 1, 50, 1)}
          <label>Nom de l'exercice (facultatif, annoncé à voix haute)</label>
          <input id="nom-exo" value="${esc(r.nom)}" placeholder="Ex : Vélo, Gainage…">
        </div>
        <div class="carte centre"><div class="grand">${CH.format(total())}</div><div class="doux">durée totale</div>${interrupteursSon()}</div>
        <button class="bouton" id="go">${I("player-play", 20)} Démarrer</button>`;
      brancherInterrupteurs();
      $$("[data-cle]").forEach((b) => (b.onclick = () => {
        const k = b.dataset.cle;
        r[k] = Math.min(Number(b.dataset.max), Math.max(Number(b.dataset.min), r[k] + Number(b.dataset.pas)));
        sauver(); rendre();
      }));
      $$("[data-preset]").forEach((b) => (b.onclick = () => { Object.assign(r, PRESETS[b.dataset.preset]); r.nom = $("#nom-exo").value; sauver(); rendre(); }));
      $("#nom-exo").oninput = (e) => { r.nom = e.target.value; sauver(); };
      $("#go").onclick = () => lancerChrono(CH.etapesIntervalles({ ...r, nom: r.nom || "Effort" }), { route: "chrono", titre: "Session" });
    };
    rendre();
  }


  // ---------------- Notifications (abonnement de l'appareil) ----------------
  const b64VersOctets = (b64) => {
    const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from([...s].map((c) => c.charCodeAt(0)));
  };
  async function blocNotifications() {
    const bloc = document.getElementById("bloc-notif");
    if (!bloc) return;
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    const installee = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
    const ecrire = (html) => { bloc.innerHTML = html; };
    if (DB.modeDemo) return ecrire(`<p class="doux">Les notifications fonctionnent uniquement avec Supabase (pas en mode démo).</p>`);
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      return ecrire(ios && !installee
        ? `<p>Pour recevoir les rappels sur iPhone, ouvre l'appli <b>depuis son icône sur l'écran d'accueil</b> (Safari → Partager → Sur l'écran d'accueil), puis reviens ici.</p>`
        : `<p class="doux">Ce navigateur ne gère pas les notifications.</p>`);
    }
    const nomAppareil = () => {
      const ua = navigator.userAgent;
      const type = /iPad/.test(ua) ? "iPad" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "PC Windows" : "Appareil";
      return `${type} (${installee ? "appli" : "navigateur"})`;
    };
    const autorise = Notification.permission === "granted";
    const reg = await navigator.serviceWorker.getRegistration();
    let abo = reg && (await reg.pushManager.getSubscription());
    // abonnement fait avec d'anciennes clés du serveur : à refaire
    const cleServeur = await DB.clePush().catch(() => null);
    if (abo && cleServeur && localStorage.getItem("cle_push") !== cleServeur) abo = null;
    const appareils = await DB.listerAbonnements().catch(() => []);
    const ici = abo?.endpoint;
    // nettoyage : un abonnement de CET appareil remplacé (même nom, plus ancien) ne sert plus
    if (ici) for (const a of appareils) {
      const type = nomAppareil().split(" (")[0];
      const memeAppareil = a.appareil?.startsWith(nomAppareil()) || (a.appareil?.startsWith(type + " · ")); // ancien format de nom
      if (a.endpoint !== ici && memeAppareil) await DB.supprimerAbonnement(a.id).catch(() => {});
    }
    const liste = (await DB.listerAbonnements().catch(() => appareils));
    const date = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

    ecrire(`
      <p style="margin-top:0">${abo && autorise ? I("circle-check", 18) + " Notifications activées sur cet appareil." : Notification.permission === "denied" ? I("ban", 18) + " Notifications refusées. Réautorise-les dans Réglages iPhone → Notifications → Bascule." : "Les rappels ne sont pas encore activés sur cet appareil."}</p>
      ${abo && autorise ? "" : `<button class="bouton" id="notif-on" type="button">${I("bell", 18)} Activer les notifications</button>`}
      <button class="bouton secondaire" id="notif-test" type="button" ${abo ? "" : "hidden"}>Envoyer une notification de test</button>
      <h3 style="margin:16px 0 4px">Appareils abonnés (${liste.length})</h3>
      ${liste.length ? liste.map((a) => `
        <div class="entree">
          <div style="flex:1"><div>${esc((a.appareil || "Appareil").split(" · ")[0])}${a.endpoint === ici ? ` <span class="badge gagne">cet appareil</span>` : ""}</div>
            <div class="doux">Activé le ${date(a.created_at)}</div></div>
          <button class="bouton petit secondaire" type="button" data-retirer="${a.id}" style="flex:none">Retirer</button>
        </div>`).join("") : `<p class="doux">Aucun appareil : les rappels ne peuvent pas t'arriver.</p>`}`);

    const on = document.getElementById("notif-on");
    if (on) on.onclick = async () => {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") throw new Error("Autorisation refusée.");
        const r = await navigator.serviceWorker.register("sw.js");
        await navigator.serviceWorker.ready;
        const cle = await DB.clePush();
        const ancien = await r.pushManager.getSubscription();
        if (ancien) {
          // l'ancien abonnement est retiré de l'iPhone ET de la base
          await DB.supprimerAbonnementEndpoint(ancien.endpoint).catch(() => {});
          await ancien.unsubscribe().catch(() => {});
        }
        const sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64VersOctets(cle) });
        localStorage.setItem("cle_push", cle);
        await DB.enregistrerAbonnement(sub.toJSON(), nomAppareil() + " · " + new Date().toLocaleDateString("fr-FR"));
        toast("Notifications activées");
        blocNotifications();
      } catch (err) { toast("Erreur : " + err.message, 5000); }
    };
    document.getElementById("notif-test").onclick = async () => {
      try {
        const r = await DB.notificationTest();
        toast(r?.appareils ? `Notification envoyée à ${r.appareils} appareil(s)` : "Échec : " + (r?.erreur || (r?.erreurs || []).join(" / ") || "aucun appareil abonné"), 8000);
      } catch (err) { toast("Erreur : " + err.message, 5000); }
    };
    bloc.querySelectorAll("[data-retirer]").forEach((b) => (b.onclick = async () => {
      const a = liste.find((x) => x.id === b.dataset.retirer);
      const cetAppareil = a?.endpoint === ici;
      if (!confirm(cetAppareil ? "Ne plus recevoir les rappels sur cet appareil ?" : "Retirer cet appareil ? Il ne recevra plus les rappels.")) return;
      try {
        await DB.supprimerAbonnement(a.id);
        if (cetAppareil) await abo.unsubscribe().catch(() => {});
        toast("Appareil retiré");
        blocNotifications();
      } catch (err) { toast("Erreur : " + err.message, 5000); }
    }));
  }


  // Case "Afficher le mot de passe" (fonctionne partout dans l'appli)
  document.addEventListener("change", (e) => {
    if (!e.target.classList?.contains("afficher-mdp")) return;
    const bloc = e.target.closest("form, .carte");
    bloc.querySelectorAll("input[type=password], input[data-mdp]").forEach((i) => {
      i.dataset.mdp = "1";
      i.type = e.target.checked ? "text" : "password";
    });
  });


  // ---------------- Profil › Montre & app Santé ----------------
  // Guide pour les autres téléphones, montres et systèmes (Android, Samsung, Garmin, ordinateur…)
  function guideAutres(url) {
    const json = `{"action":"sante","cle":"TA_CLÉ","date":"2026-12-08","pas":8500,"minutes":35,"kcal":420}`;
    const bloc = (ico, titre, corps) => `<details class="guide-bloc"><summary class="titre-ico">${I(ico, 20)} ${titre}</summary><div>${corps}</div></details>`;
    return `<div class="carte">
      <h3 class="titre-ico">${I("device-mobile")} Autres téléphones et montres</h3>
      <p class="doux" style="margin-top:0">Quel que soit l'appareil, le principe est le même : une appli d'automatisation lit tes données santé du jour et les envoie à l'<b>adresse d'envoi</b> ci-dessus, en <b>POST</b> et au format <b>JSON</b>, avec ta clé :</p>
      <pre class="code">${esc(json)}</pre>
      <p class="doux">Seuls <code>action</code> et <code>cle</code> sont obligatoires. <code>date</code> au format AAAA-MM-JJ (aujourd'hui si absent). Envoie le total des pas dans <code>pas</code>. Un nouvel envoi remplace celui du même jour.</p>
      ${bloc("device-watch", "iPhone avec une autre montre (Garmin, Withings, Huawei, Zepp/Amazfit, Polar…)", `
        <ol class="guide">
          <li>Dans l'appli de ta montre, active la synchronisation avec l'<b>app Santé d'Apple</b> (souvent dans Réglages › Applis connectées ou Santé).</li>
          <li>Vérifie dans l'app Santé que tes pas arrivent bien, et regarde le nom de la source (ex. « Garmin Connect »).</li>
          <li>Suis le guide iPhone ci-dessus : mets l'appli de ta montre en tête des sources des <b>Pas</b> dans Santé, et choisis-la dans les filtres <b>Source</b> des minutes et de l'énergie.</li>
        </ol>
        <p class="doux">Certaines marques n'envoient pas les minutes d'exercice à Santé : la valeur sera alors 0, les pas et calories passeront quand même.</p>`)}
      ${bloc("device-mobile", "Android (Google Pixel, Samsung, Xiaomi, Oppo, OnePlus…)", `
        <p style="margin-top:0">Android n'a pas d'appli Raccourcis : on passe par <b>Health Connect</b> (le carnet santé d'Android) et l'appli d'automatisation <b>Tasker</b> (payante, environ 4 €).</p>
        <ol class="guide">
          <li>Ouvre <b>Health Connect</b> : Paramètres › Sécurité et confidentialité › Confidentialité › Health Connect (Android 14 et plus), ou installe-le depuis le Play Store (Android 13 et moins).</li>
          <li>Dans l'appli de ta montre ou de santé (Samsung Health, Fitbit, Google Fit, Garmin Connect, Mi Fitness, Zepp…), active le partage vers <b>Health Connect</b>.</li>
          <li>Installe <b>Tasker</b> (Play Store) et le module gratuit <b>Tasker Health Connect</b> (fichier APK sur github.com/RafhaanShah/TaskerHealthConnect, ou via l'appli Obtainium).</li>
          <li>Dans Tasker, crée une tâche <b>Bascule Santé</b> : action <b>Plugin › Tasker Health Connect › Read aggregated health data</b>, pour les <b>pas</b> (Steps), les <b>minutes d'exercice</b> (ExerciseSession) et les <b>calories actives</b> (ActiveCaloriesBurned) d'aujourd'hui. Autorise l'accès quand Health Connect le demande.</li>
          <li>Ajoute l'action <b>Net › HTTP Request</b> : méthode <b>POST</b>, URL = l'adresse d'envoi, en-tête <code>Content-Type: application/json</code>, corps = le JSON ci-dessus en remplaçant les nombres par les variables lues à l'étape 4.</li>
          <li>Pour l'automatiser : <b>Profil › Heure</b> (par exemple 13 h, 19 h et 22 h) › tâche Bascule Santé.</li>
        </ol>
        <p class="doux">Tasker est puissant mais demande un peu de patience : fais un premier essai avec un corps fixe (des nombres tapés à la main) pour vérifier que Bascule reçoit bien les données, puis branche les variables.</p>`)}
      ${bloc("device-watch", "Samsung Galaxy Watch", `
        <p style="margin-top:0">Samsung Health › Paramètres › <b>Health Connect</b> : autorise Samsung Health à écrire les pas, l'exercice et les calories. Suis ensuite le guide Android.</p>`)}
      ${bloc("device-watch", "Huawei / Honor sans services Google", `
        <p style="margin-top:0">Huawei Santé ne partage pas ses données avec Health Connect sur ces téléphones : l'envoi automatique n'est pas possible. Ajoute tes séances à la main dans <b>Sport › Séance libre</b> (marche, vélo…), Bascule en tient compte pour la séance du jour et les calories.</p>`)}
      ${bloc("building", "Ordinateur (Windows, Mac, Linux) ou tablette", `
        <p style="margin-top:0">Bascule marche dans n'importe quel navigateur, mais un ordinateur n'a pas accès aux données de ta montre. Fais la synchronisation depuis ton téléphone (guides ci-dessus) : les données apparaissent ensuite partout où tu es connecté.</p>`)}
      ${bloc("tool", "Utilisateurs avancés (Home Assistant, scripts…)", `
        <p style="margin-top:0">Tout outil capable d'envoyer une requête HTTP POST convient. Exemple en ligne de commande :</p>
        <pre class="code">${esc(`curl -X POST "${url}" -H "Content-Type: application/json" -d '${json}'`)}</pre>
        <p class="doux">La réponse contient <code>"ok": true</code> et un message de confirmation.</p>`)}
    </div>`;
  }

  function pageMontre(p, sct) {
    const dispo = DB.modeDemo || "cle_sante" in p;
    const url = (C.SUPABASE_URL || "https://<ton-projet>.supabase.co") + "/functions/v1/rappels";
    const derniers = (etat.sante || []).slice(-7).reverse();
    const coupe = !!p.cle_sante && p.raccourci_sante === false;
    ecran.innerHTML = `
      <div class="ligne" style="margin:8px 0 4px"><a class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" href="#profil-appareils" style="flex:none">‹ Appareils</a><span></span></div>
      <h2 class="titre-ico">${I(sct.icone, 24)} ${sct.titre}</h2>
      ${!dispo ? `<div class="alerte">Relance le script <b>supabase/installation.sql</b> dans Supabase (SQL Editor) pour activer cette page.</div>` : coupe ? `
      <div class="carte">
        <h3 class="titre-ico" style="margin-top:0">${I("ban")} Raccourci Santé désactivé</h3>
        <p>Bascule n'ouvre plus le raccourci et refuse ce qu'il envoie${p.garmin_relie ? " : tes données arrivent par Garmin Connect" : ""}.</p>
        <p class="doux">Sur l'iPhone, supprime aussi les automatisations : app <b>Raccourcis</b> › <b>Automatisation</b> › glisse vers la gauche chaque ligne « ${NOM_RACCOURCI} » › <b>Supprimer</b>. Tu peux garder le raccourci lui-même, au cas où.</p>
        <button class="bouton secondaire" id="raccourci-on" type="button">${I("refresh", 18)} Réactiver le raccourci Santé</button>
      </div>` : `
      <div class="carte">
        ${p.garmin_relie ? `<p class="doux" style="margin-top:0">${I("circle-check", 16)} Garmin Connect est relié : il l'emporte sur ce raccourci, qui reste en secours.</p>` : `<p class="doux" style="margin-top:0">Tu as une montre Garmin ? Plus simple : <a href="#profil-garmin">relie Garmin Connect</a> (synchro directe, sans raccourci).</p>`}
        <p style="margin-top:0">Ta montre envoie à Bascule tes <b>pas</b>, tes <b>minutes d'exercice</b> et tes <b>calories actives</b>, grâce à un raccourci iPhone. Pour Android, les autres montres ou un ordinateur, vois le guide plus bas.</p>
        ${p.cle_sante ? `
          <label>Ta clé personnelle (à coller dans le raccourci)</label>
          <div class="ligne"><input id="cle" readonly value="${esc(p.cle_sante)}"><button class="bouton petit" type="button" data-copier="cle" style="flex:none">Copier</button></div>
          <label>Adresse d'envoi</label>
          <div class="ligne"><input id="url-sante" readonly value="${esc(url)}"><button class="bouton petit" type="button" data-copier="url-sante" style="flex:none">Copier</button></div>
          <a class="bouton" href="${LIEN_SYNCHRO}">${I("refresh", 18)} Lancer la synchronisation</a>
          <button class="lien" id="nouvelle-cle" type="button">Créer une nouvelle clé (l'ancienne ne marchera plus)</button>
          <button class="lien" id="raccourci-off" type="button">Désactiver le raccourci Santé (je n'en ai plus besoin)</button>`
        : `<button class="bouton" id="creer-cle" type="button">${I("key", 18)} Créer ma clé personnelle</button>`}
      </div>
      ${p.cle_sante ? `<div class="carte">
        <h3 class="titre-ico">${I("inbox")} Dernières données reçues</h3>
        ${derniers.length ? `<div class="tableau"><table><thead><tr><th>Jour</th><th>Pas</th><th>Exercice</th><th>Actives</th></tr></thead><tbody>
          ${derniers.map((d) => `<tr><td>${dateFr(d.date, { weekday: "short", day: "numeric", month: "short" })}</td><td>${(d.pas ?? 0).toLocaleString("fr-FR")}${d.pas_ajoutes ? `<br><span class="doux">dont ${d.pas_ajoutes.toLocaleString("fr-FR")} à la main</span>` : ""}</td><td>${d.minutes_exercice ?? 0} min</td><td>${d.kcal_actives ?? 0} kcal</td></tr>`).join("")}
        </tbody></table></div>` : `<p class="doux">Rien reçu pour l'instant. Crée le raccourci (guide ci-dessous) puis lance-le une fois.</p>`}
      </div>
      <div class="carte">
        <h3 class="titre-ico">${I("tool")} Créer le raccourci « ${NOM_RACCOURCI} »</h3>
        <ol class="guide">
          <li>App <b>Raccourcis</b> › <b>+</b> › renomme-le exactement <b>${NOM_RACCOURCI}</b>.</li>
          <li>Dans l'app <b>Santé</b> : Parcourir › Activité › <b>Pas</b> › <b>Sources de données et accès</b> › <b>Modifier</b>, et mets l'appli de ta montre (ex. « Connect ») <b>tout en haut</b>. Quand la montre et l'iPhone comptent les mêmes pas, Santé ne garde ainsi que ceux de la montre.</li>
          <li>Ajoute <b>Rechercher des échantillons de l'app Santé</b> : type <b>Pas</b>, filtre <b>Date de début</b> › <b>est aujourd'hui</b>, <b>sans filtre Source</b>. Touche <b>Afficher plus</b> et règle <b>Regrouper par</b> › <b>Jour</b> (indispensable : sans ce réglage, l'iPhone additionne les pas de la montre et ceux du téléphone, et tu as le double). Puis <b>Calculer des statistiques</b> › <b>Somme</b>. Vérifie une fois que le nombre obtenu est le même que dans l'app Santé › Pas.</li>
          <li>Pour <b>Minutes d'exercice</b> : <b>une seule</b> recherche, filtres <b>Date de début</b> › <b>est aujourd'hui</b> et <b>Source</b> › <b>est</b> › <b>ta montre</b> (important : sans ce filtre, les marches enregistrées aussi par Strava ou une autre app sont comptées deux fois), puis <b>Calculer des statistiques</b> › <b>Somme</b>. Fais pareil pour <b>Énergie active</b>.</li>
          <li>Ajoute <b>Date actuelle</b>, puis <b>Formater la date</b> › format <b>Personnalisé</b> : <code>yyyy-MM-dd</code>.</li>
          <li>Ajoute <b>Obtenir le contenu de l'URL</b> : colle l'adresse d'envoi, méthode <b>POST</b>, corps <b>JSON</b> avec les champs :
            <br><code>action</code> = <code>sante</code> · <code>cle</code> = ta clé · <code>date</code> = la date formatée · <code>pas</code> = la somme des pas (si ton raccourci envoie encore <code>pas_montre</code> et <code>pas_iphone</code>, supprime ces 2 champs) · <code>minutes</code> et <code>kcal</code> = les sommes des minutes d'exercice et de l'énergie active.</li>
          <li>Optionnel : <b>Afficher la notification</b> avec le <b>Contenu de l'URL</b> pour voir la confirmation.</li>
          <li>Lance-le une fois et autorise l'accès à Santé.</li>
        </ol>
        <h3 class="titre-ico">${I("alarm")} Le rendre automatique</h3>
        <p class="doux" style="margin-top:0">Raccourcis › <b>Automatisation</b> › <b>+</b> › <b>Heure de la journée</b> (par exemple 13 h, 19 h et 22 h) › <b>Exécuter immédiatement</b> › choisis ${NOM_RACCOURCI}. Chaque envoi remplace celui du même jour. L'iPhone doit être déverrouillé pour lire Santé : si un envoi échoue, le suivant rattrapera.</p>
      </div>
      ${guideAutres(url)}` : ""}
      <div class="info">Pour éviter de compter deux fois : ta séance validée et tes séances libres sont comptées, et la montre n'ajoute que les minutes mesurées en plus.</div>`}`;
    const cle = () => { const b = crypto.getRandomValues(new Uint8Array(24)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_"); };
    const creer = async () => {
      try { etat.profil = await DB.enregistrerProfil({ cle_sante: cle() }); toast("Clé créée"); pageMontre(etat.profil, sct); }
      catch (err) { toast("Erreur : " + err.message, 5000); }
    };
    $("#creer-cle") && ($("#creer-cle").onclick = creer);
    const basculer = async (actif) => {
      try { etat.profil = await DB.enregistrerProfil({ raccourci_sante: actif }); toast(actif ? "Raccourci Santé réactivé" : "Raccourci Santé désactivé"); pageMontre(etat.profil, sct); }
      catch (err) { toast("Erreur : " + err.message, 5000); }
    };
    $("#raccourci-off") && ($("#raccourci-off").onclick = () => { if (confirm("Désactiver le raccourci Santé ? Bascule ne l'ouvrira plus et refusera ses envois. Tu pourras le réactiver ici.")) basculer(false); });
    $("#raccourci-on") && ($("#raccourci-on").onclick = () => basculer(true));
    $("#nouvelle-cle") && ($("#nouvelle-cle").onclick = () => { if (confirm("Créer une nouvelle clé ? Il faudra la recoller dans le raccourci.")) creer(); });
    $$("[data-copier]").forEach((b) => (b.onclick = async () => {
      const champ = document.getElementById(b.dataset.copier);
      try { await navigator.clipboard.writeText(champ.value); } catch (e) { champ.select(); document.execCommand("copy"); }
      toast("Copié");
    }));
  }

  // Outils partagés avec l'écran Repas (js/repas.js)
  window.AppAPI = { boutonEnregistrer, restaurerDefil, lundiDe, joursEntre, points, etat, ecran, $, $$, esc, nb, aujourdhui, dateFr, ajouterJours, toast, router, stats, DB, P, C, rafraichirActivites, LIEN_SYNCHRO, santeActif, montreReliee, mod, modulesChoisis, MODULES };
  // Retour dans l'appli (par ex. après la synchro de la montre) : on recharge les activités
  let dernierRetour = 0;
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || !etat.user || !etat.profil || Date.now() - dernierRetour < 15000) return;
    dernierRetour = Date.now();
    await rafraichirActivites().catch(() => {});
    const page = (location.hash || "#accueil").slice(1);
    if (page === "accueil" || page === "sport" || (page === "repas" && window.EcranRepas?.vue === "jour")) router();
  });

  // ---------------- Démarrage ----------------
  async function demarrer() {
    document.getElementById("titre-appli").textContent = C.nomAppli;
    document.title = C.nomAppli;
    document.getElementById("badge-demo").hidden = !DB.modeDemo;
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
    DB.surChangementAuth((evt) => {
      if (evt === "PASSWORD_RECOVERY") { location.hash = "#profil-compte"; setTimeout(() => toast("Choisis ton nouveau mot de passe ci-dessous.", 5000), 500); }
    });
    try {
      etat.user = await DB.utilisateur();
      if (etat.user) await chargerDonnees();
    } catch (err) { console.error(err); toast("Connexion impossible : " + err.message, 5000); }
    if (/access_token|type=recovery/.test(location.hash)) history.replaceState(null, "", location.pathname + "#profil-compte");
    router();
  }
  demarrer();
})();

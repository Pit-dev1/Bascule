// =====================================================================
//  ONGLET MENUS : questionnaire de préférences, puis (étapes suivantes)
//  planning de la semaine, placard et liste de courses.
//  Les réponses sont rangées dans profils.pref_repas (un seul champ).
// =====================================================================

(function () {
  const A = () => window.AppAPI;

  // ---------------- Listes du questionnaire ----------------
  const REGIMES = [
    ["tout", "Je mange de tout"],
    ["flexi", "Peu de viande"],
    ["pesco", "Poisson mais pas de viande"],
    ["vegetarien", "Végétarien"],
    ["vegan", "Végétalien (vegan)"],
  ];
  const EXCLUSIONS = [["porc", "Sans porc"], ["alcool", "Sans alcool (même en cuisine)"], ["halal", "Viande halal"], ["boeuf", "Sans bœuf"]];
  // Les 14 allergènes à déclaration obligatoire (règlement européen INCO)
  const ALLERGIES = [
    ["gluten", "Gluten"], ["lait", "Lait / lactose"], ["oeufs", "Œufs"], ["arachides", "Arachides"],
    ["fruits_coque", "Fruits à coque"], ["soja", "Soja"], ["poissons", "Poissons"], ["crustaces", "Crustacés"],
    ["mollusques", "Mollusques"], ["celeri", "Céleri"], ["moutarde", "Moutarde"], ["sesame", "Sésame"],
    ["sulfites", "Sulfites"], ["lupin", "Lupin"],
  ];
  const DEGOUTS = [
    ["poisson", "Poisson"], ["fruits_mer", "Fruits de mer"], ["abats", "Abats"], ["champignons", "Champignons"],
    ["poivrons", "Poivrons"], ["oignons", "Oignons"], ["ail", "Ail"], ["courgettes", "Courgettes"],
    ["aubergines", "Aubergines"], ["brocolis", "Brocolis"], ["chou_fleur", "Chou-fleur"], ["choux", "Choux / choux de Bruxelles"],
    ["epinards", "Épinards"], ["betterave", "Betterave"], ["legumineuses", "Lentilles, pois chiches, haricots"],
    ["tofu", "Tofu"], ["fromage_fort", "Fromages forts"], ["olives", "Olives"], ["avocat", "Avocat"],
    ["coriandre", "Coriandre"], ["piment", "Plats épicés"], ["quinoa", "Quinoa / boulgour"],
  ];
  const CUISINES = [
    ["francaise", "Française / familiale"], ["italienne", "Italienne"], ["mediterraneenne", "Méditerranéenne"],
    ["orientale", "Orientale / maghrébine"], ["asiatique", "Asiatique"], ["indienne", "Indienne"],
    ["mexicaine", "Mexicaine"], ["americaine", "Burgers / américaine"],
  ];
  const PETIT_DEJ = [["sucre", "Sucré"], ["sale", "Salé"], ["les_deux", "Les deux"], ["aucun", "Je n'en prends pas"]];
  // le midi, jour par jour (lundi = 0) : on cuisine sur place, on emporte une gamelle, ou on mange dehors
  const MIDIS = [["cuisine", "Je cuisine"], ["gamelle", "Gamelle"], ["dehors", "Cantine / resto"]];
  // réglage du midi pour le jour i (0 = lundi). Sans réglage par jour : l'ancien choix « le midi en semaine »
  function midi(pr, i) {
    const v = Array.isArray(pr?.midis) ? pr.midis[i] : null;
    if (v) return v;
    if (i >= 5) return "cuisine";
    return pr?.dejeuner === "gamelle" || pr?.dejeuner === "dehors" ? pr.dejeuner : "cuisine";
  }
  // « Gamelle : lun., mar., mer., jeu. · Je cuisine : ven., sam., dim. »
  function resumeMidis(pr) {
    const jours = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
    return MIDIS.map(([v, l]) => [l, jours.filter((_, i) => midi(pr, i) === v)]).filter(([, d]) => d.length)
      .map(([l, d]) => `${l} : ${d.length === 7 ? "tous les jours" : d.join(", ")}`).join(" · ");
  }
  const indexJour = (date) => (new Date(date + "T12:00:00").getDay() + 6) % 7;
  const TEMPS = [[15, "15 min"], [30, "30 min"], [45, "45 min"], [60, "1 h et +"]];
  const NIVEAUX = [["debutant", "Débutant"], ["alaise", "À l'aise"], ["passionne", "Passionné"]];
  const MATERIEL = [
    ["plaques", "Plaques"], ["four", "Four"], ["micro_ondes", "Micro-ondes"], ["airfryer", "Airfryer"],
    ["multicuiseur", "Multicuiseur (Cookeo…)"], ["mixeur", "Mixeur / blender"], ["barbecue", "Barbecue / plancha"],
  ];
  const PAR_DEFAUT = {
    regime: "tout", exclusions: [], allergies: [], degouts: [], degouts_autres: "", cuisines: ["francaise", "italienne"],
    aime_autres: "", petit_dej: "sucre", dejeuner: "maison", collation: true, restes: true,
    temps_semaine: 30, temps_weekend: 60, niveau: "alaise", materiel: ["plaques", "four", "micro_ondes"],
    personnes: 1, budget: null, perte: true, batch: { actif: false, jours: [6, 2], plats: 2 },
    desserts: { fruit: ["petit_dej", "dejeuner", "diner"], laitage: ["petit_dej", "dejeuner", "diner"] },
  };
  const REPAS_DESSERT = [["petit_dej", "Petit-déj"], ["dejeuner", "Déjeuner"], ["diner", "Dîner"], ["collation", "Collation"]];
  // Part de l'objectif du jour pour chaque repas (repères courants : 25 / 35 / 30 / 10 %)
  // Pain préféré (sortes et formes définies dans recettes.js)
  const PAIN_SORTES = [["", "Peu importe"], ...Object.entries(window.RECETTES.SORTES_PAIN).map(([k, v]) => [k, v[0]])];
  const PAIN_FORMES = [["", "Peu importe"], ...Object.entries(window.RECETTES.FORMES_PAIN).map(([k, v]) => [k, v[0]])];
  const PARTS = { petit_dej: 25, dejeuner: 35, diner: 30, collation: 10 };
  // pour perdre du poids : dîner plus léger (sans féculent), le midi plus copieux
  const PARTS_PERTE = { petit_dej: 25, dejeuner: 40, diner: 25, collation: 10 };
  // menus axés perte de poids (coché d'office : l'appli sert à ça)
  const perte = (pr) => pr?.perte !== false;
  const parts = (pr) => (perte(pr) ? PARTS_PERTE : PARTS);
  // cuisine en grande quantité certains jours (batch cooking)
  const JOURS_CUISINE = [[0, "Lun"], [1, "Mar"], [2, "Mer"], [3, "Jeu"], [4, "Ven"], [5, "Sam"], [6, "Dim"]];
  const batchOn = (pr) => !!(pr?.batch?.actif && Array.isArray(pr.batch.jours) && pr.batch.jours.length);
  const joursCuisine = (pr) => {
    const l = [...new Set(pr.batch.jours.map(Number))].sort((a, b) => a - b).map((i) => JOURS_L[i].toLowerCase());
    return l.length > 1 ? l.slice(0, -1).join(", ") + " et " + l[l.length - 1] : l[0];
  };
  const nbPlats = (pr) => Math.min(3, Math.max(1, Number(pr?.batch?.plats) || 2));
  const NOMS_REPAS = { petit_dej: "Petit-déjeuner", dejeuner: "Déjeuner", diner: "Dîner", collation: "Collation" };

  const libelle = (liste, v) => (liste.find(([k]) => String(k) === String(v)) || [, v])[1];
  const libelles = (liste, vals) => (vals || []).map((v) => libelle(liste, v));
  const dispo = () => A().DB.modeDemo || (A().etat.profil && "pref_repas" in A().etat.profil);
  const prefs = () => A().etat.profil?.pref_repas || null;
  // « céleri, navets et petits pois » → ["céleri", "navets", "petits pois"]
  const decouper = (t) => String(t || "").split(/[,;/\n]+| et /).map((m) => m.trim()).filter((m) => m.length > 1)
    .filter((m, i, l) => l.findIndex((x) => x.toLowerCase() === m.toLowerCase()) === i);
  // fruit et laitage en fin de repas (anciens profils : à chaque repas principal)
  const desserts = (pr) => pr?.desserts || PAR_DEFAUT.desserts;

  // ---------------- Répartition des calories ----------------
  function repasPrevus(pr) {
    const l = [];
    if (pr.petit_dej !== "aucun") l.push("petit_dej");
    l.push("dejeuner", "diner");
    if (pr.collation) l.push("collation");
    return l;
  }
  function repartition(pr) {
    const { etat, stats } = A();
    const total = window.Calories.objectif(etat.profil, stats().actuel).valeur;
    const l = repasPrevus(pr);
    const P = parts(pr), somme = l.reduce((s, r) => s + P[r], 0);
    // sans petit-déj ou sans collation, leur part est redistribuée sur les autres repas
    return { total, repas: l.map((r) => ({ id: r, nom: NOMS_REPAS[r], kcal: Math.round((total * P[r]) / somme / 10) * 10 })) };
  }

  // ---------------- Écran principal ----------------
  function afficher() {
    const { ecran, esc, nb } = A();
    if (!dispo()) {
      ecran.innerHTML = `<div class="alerte">Les menus demandent la mise à jour SQL : relance <b>installation.sql</b> dans Supabase (SQL Editor › New query › Run), puis recharge l'appli.</div>`;
      return;
    }
    const pr = prefs();
    if (!pr) {
      ecran.innerHTML = `<div class="carte">
          <h3 style="margin-top:0">Des menus pour toute la semaine</h3>
          <p>L'appli va te proposer chaque repas de la semaine, à la bonne quantité de calories, avec ce que tu aimes et ce que tu as déjà chez toi. Elle fera aussi la liste de courses avec un budget.</p>
          <p class="doux">Pour commencer, quelques questions sur tes goûts (2 minutes). Tout reste modifiable ensuite.</p>
          <a class="bouton" href="#menus-questionnaire">Répondre au questionnaire</a>
        </div>
        ${blocsAVenir()}`;
      return;
    }
    const rep = repartition(pr);
    const contraintes = [
      libelle(REGIMES, pr.regime),
      ...libelles(EXCLUSIONS, pr.exclusions),
      pr.allergies?.length ? "Allergies : " + libelles(ALLERGIES, pr.allergies).join(", ") : null,
    ].filter(Boolean);
    const degouts = [...libelles(DEGOUTS, pr.degouts), pr.degouts_autres].filter(Boolean);
    ecran.innerHTML = `<h2 class="titre-ico" style="margin-top:4px">${I("chef-hat", 24)} Mes goûts et calories</h2>
      ${lienSemaine()}
      <div class="carte">
        <h3 class="titre-ico" style="margin-top:0">${I("flame")} Tes calories par repas</h3>
        <p class="doux" style="margin-top:0">Objectif du jour : <b>${nb(rep.total, 0)} kcal</b> (hors sport). Les menus seront calés sur ces repères :</p>
        ${rep.repas.map((r) => `<div class="ligne-sb" style="margin:4px 0"><span>${r.nom}</span><b>≈ ${nb(r.kcal, 0)} kcal</b></div>`).join("")}
        ${perte(pr) ? `<p class="doux" style="margin-bottom:0">Perte de poids : le soir, pas de féculents (remplacés par des légumes), et un dîner plus léger.</p>` : ""}
        ${batchOn(pr) ? `<p class="doux" style="margin-bottom:0">Les jours de cuisine, tu prépares de quoi tenir jusqu'à la session suivante (dîners et gamelles).</p>`
          : pr.restes && [0, 1, 2, 3, 4, 5, 6].some((i) => midi(pr, i) === "gamelle") ? `<p class="doux" style="margin-bottom:0">La veille d'une gamelle, le dîner pourra être cuisiné en double pour l'emporter le lendemain midi.</p>` : ""}
      </div>
      <div class="carte">
        <div class="ligne-sb" style="align-items:center">
          <h3 class="titre-ico" style="margin:0">${I("settings")} Mes préférences</h3>
          <a class="bouton petit secondaire" href="#menus-questionnaire" style="flex:none">Modifier</a>
        </div>
        <p style="margin-bottom:4px"><b>Régime :</b> ${esc(contraintes.join(" · "))}</p>
        <p style="margin:4px 0"><b>J'évite :</b> ${degouts.length ? esc(degouts.join(", ")) : "rien de spécial"}</p>
        <p style="margin:4px 0"><b>J'aime :</b> ${esc([...libelles(CUISINES, pr.cuisines), pr.aime_autres].filter(Boolean).join(", ") || "—")}</p>
        <p style="margin:4px 0"><b>Le midi :</b> ${esc(resumeMidis(pr))}</p>
        <p style="margin:4px 0"><b>Objectif :</b> ${perte(pr) ? "perte de poids, pas de féculents le soir" : "équilibré, sans règle pour le soir"}</p>
        <p style="margin:4px 0"><b>Je cuisine :</b> ${batchOn(pr) ? `en grande quantité le ${esc(joursCuisine(pr))} (${nbPlats(pr)} plat${nbPlats(pr) > 1 ? "s" : ""} à chaque fois)` : "chaque jour"}</p>
        <p style="margin:4px 0"><b>Cuisine :</b> ${libelle(TEMPS, pr.temps_semaine)} en semaine, ${libelle(TEMPS, pr.temps_weekend)} le week-end · ${esc(libelles(MATERIEL, pr.materiel).join(", ") || "pas de matériel")}</p>
        <p style="margin:4px 0 0"><b>Foyer :</b> ${pr.personnes} personne${pr.personnes > 1 ? "s" : ""}${pr.budget ? ` · budget ${nb(pr.budget, 0)} € par semaine` : " · pas de budget fixé"}</p>
      </div>
      ${blocsAVenir()}`;
  }

  function lienSemaine() {
    return `<nav class="menu-profil" style="margin-bottom:12px">
        <a href="#menus-semaine" class="menu-ligne">
          <span class="menu-icone" aria-hidden="true">${I("calendar-week", 22)}</span>
          <span style="flex:1"><b>Ma semaine</b><br><span class="doux">Tous les repas de la semaine, aux bonnes calories</span></span>
          <span aria-hidden="true" class="doux">›</span>
        </a></nav>`;
  }

  function blocsAVenir() {
    const lien = (href, ico, titre, texte) => `<a href="${href}" class="menu-ligne">
        <span class="menu-icone" aria-hidden="true">${I(ico, 22)}</span>
        <span style="flex:1"><b>${titre}</b><br><span class="doux">${texte}</span></span>
        <span aria-hidden="true" class="doux">›</span>
      </a>`;
    return `<nav class="menu-profil" style="margin-top:12px">
        ${lien("#placard", "fridge", "Mon placard", "Ce que tu as déjà à la maison")}
        ${lien("#courses", "shopping-cart", "Mes courses", "La liste par rayon, avec le prix estimé")}
      </nav>`;
  }

  // ---------------- Questionnaire ----------------
  // depuis Menus : une question par page (Suivant / Précédent)
  // depuis Profil : tout sur une page
  function questionnaire(depuisProfil) {
    const { ecran, $, $$, esc, toast, DB, etat } = A();
    if (!dispo()) { location.hash = "#menus"; return; }
    const pr = { ...PAR_DEFAUT, ...(prefs() || {}) };
    const des = desserts(pr);
    // aliments écrits à la main : affichés comme des puces cochées (décocher = retirer)
    const libres = (nom, texte) => decouper(texte).map((m) =>
      `<label class="puce"><input type="checkbox" name="${nom}" value="${esc(m)}" checked><span>${esc(m)}</span></label>`).join("");
    const ajoutLibre = (cle, exemple) => `<div class="ligne" style="gap:8px;align-items:center">
        <input id="saisie-${cle}" placeholder="${exemple}" enterkeyhint="done" autocomplete="off">
        <button type="button" class="bouton petit" data-ajout="${cle}" style="flex:none">Ajouter</button></div>`;
    // plats notés depuis Ma semaine (J'aime / Je n'aime pas) : décocher = oublier la note
    const platsNotes = (n, nom, titre) => {
      const ids = Object.entries(pr.notes || {}).filter(([id, v]) => v === n && window.RECETTES?.RECETTES.some((r) => r.id === id)).map(([id]) => id);
      if (!ids.length) return "";
      return `<label>${titre}</label><div class="puces">${ids.map((id) =>
        `<label class="puce"><input type="checkbox" name="${nom}" value="${esc(id)}" checked><span>${esc(window.RECETTES.RECETTES.find((r) => r.id === id).nom)}</span></label>`).join("")}</div>
        <p class="doux" style="margin:4px 0 0">Décoche un plat pour oublier ta note.</p>`;
    };
    const coche = (vals, v) => ((vals || []).map(String).includes(String(v)) ? "checked" : "");
    const puces = (nom, options, valeurs, type = "checkbox") => `<div class="puces">${options.map(([v, l]) =>
      `<label class="puce"><input type="${type}" name="${nom}" value="${v}" ${type === "radio" ? (String(valeurs) === String(v) ? "checked" : "") : coche(valeurs, v)}><span>${l}</span></label>`).join("")}</div>`;

    const etapes = [
      { ico: "chef-hat", titre: "Ton alimentation", html: `
        <label>Ce que tu manges</label>${puces("regime", REGIMES, pr.regime, "radio")}
        <label>Autres règles</label>${puces("exclusions", EXCLUSIONS, pr.exclusions)}
        <label>Ton objectif</label>
        <label class="puce" style="display:block"><input type="checkbox" name="perte" ${perte(pr) ? "checked" : ""}><span>Menus pour perdre du poids : pas de féculents le soir</span></label>
        <p class="doux" style="margin-bottom:0">Le soir, le riz, les pâtes, les pommes de terre, le pain ou les lentilles sont remplacés par des légumes. Le dîner est un peu plus léger, le midi un peu plus copieux.</p>` },
      { ico: "alert-triangle", titre: "Allergies et intolérances", html: `
        <p class="doux" style="margin-top:0">Ce que tu ne peux <b>pas</b> manger. Ces aliments ne seront jamais proposés.</p>
        ${puces("allergies", ALLERGIES, pr.allergies)}` },
      { ico: "thumb-down", titre: "Ce que tu n'aimes pas", html: `
        <p class="doux" style="margin-top:0">Les plats qui en contiennent ne seront plus proposés.</p>
        ${puces("degouts", DEGOUTS, pr.degouts).replace("</div>", libres("degouts_libres", pr.degouts_autres) + "</div>")}
        <label>Autre chose ?</label>${ajoutLibre("degouts", "ex. : céleri, navets, petits pois")}
        ${platsNotes(-1, "plats_non", "Plats que tu n'aimes pas")}` },
      { ico: "star", titre: "Ce que tu aimes", html: `
        <label>Les cuisines que tu aimes</label>${puces("cuisines", CUISINES, pr.cuisines)}
        <label>Des plats ou aliments préférés ?</label>
        <div class="puces" id="puces-aime">${libres("aime_libres", pr.aime_autres)}</div>
        ${ajoutLibre("aime", "ex. : poulet, gratins, pâtes, curry")}
        ${platsNotes(1, "plats_oui", "Plats que tu as aimés (proposés plus souvent)")}
        <label>Au petit-déjeuner</label>${puces("petit_dej", PETIT_DEJ, pr.petit_dej, "radio")}
        <label>Ton pain préféré</label>${puces("pain_sorte", PAIN_SORTES, pr.pain?.sorte || "", "radio")}
        <label>Plutôt en…</label>${puces("pain_forme", PAIN_FORMES, pr.pain?.forme || "", "radio")}
        <p class="doux" style="margin-bottom:0">Ce pain remplace celui des recettes (tartines, soupes, omelettes…) : calories et liste de courses suivent.</p>` },
      { ico: "calendar", titre: "Ton organisation", html: `
        <label>Le midi, jour par jour</label>
        <p class="doux" style="margin-top:0">« Je cuisine » : un plat préparé sur place à midi. « Gamelle » : un plat qui se transporte et se réchauffe, de préférence les restes du dîner de la veille. « Cantine / resto » : rien à préparer.</p>
        <div class="midis">${JOURS_L.map((nom, i) => `<div class="midi-jour"><span class="midi-nom">${nom}</span>${puces("midi_" + i, MIDIS, midi(pr, i), "radio")}</div>`).join("")}</div>
        <label>Quand cuisines-tu ?</label>
        ${puces("batch_mode", [["jour", "Chaque jour"], ["lots", "En grande quantité, certains jours"]], batchOn(pr) ? "lots" : "jour", "radio")}
        <div id="batch-reglages" ${batchOn(pr) ? "" : "hidden"}>
          <label>Mes jours de cuisine</label>${puces("batch_jours", JOURS_CUISINE, pr.batch?.jours || PAR_DEFAUT.batch.jours)}
          <label>Plats différents à chaque fois</label>${puces("batch_plats", [[1, "1 plat"], [2, "2 plats"], [3, "3 plats"]], nbPlats(pr), "radio")}
          <p class="doux" style="margin-bottom:0">Chaque jour de cuisine couvre tous les dîners et toutes les gamelles jusqu'au suivant. Avec 2 plats, tu alternes au lieu de manger le même 4 jours de suite. Les midis « Je cuisine » restent cuisinés sur place. Une boîte mangée plus de 3 jours après est à congeler.</p>
        </div>
        <label class="puce" id="ligne-restes" style="margin-top:12px;display:${batchOn(pr) ? "none" : "block"}"><input type="checkbox" name="restes" ${pr.restes ? "checked" : ""}><span>Les jours de gamelle, cuisiner le dîner de la veille en double</span></label>
        <label class="puce" style="margin-top:8px;display:block"><input type="checkbox" name="collation" ${pr.collation ? "checked" : ""}><span>Prévoir une collation dans la journée</span></label>
        <label>Un fruit en fin de repas, au…</label>${puces("fruit_repas", REPAS_DESSERT, des.fruit)}
        <label>Un laitage (yaourt, fromage blanc, fromage…), au…</label>${puces("laitage_repas", REPAS_DESSERT, des.laitage)}
        <p class="doux" style="margin-bottom:0">Ils sont comptés dans les calories du repas (le plat est un peu réduit) et ajoutés à la liste de courses.</p>
        <label>Temps pour cuisiner un repas, en semaine</label>${puces("temps_semaine", TEMPS, pr.temps_semaine, "radio")}
        <label>Et le week-end</label>${puces("temps_weekend", TEMPS, pr.temps_weekend, "radio")}` },
      { ico: "tool", titre: "Ta cuisine", html: `
        <label>Ton niveau</label>${puces("niveau", NIVEAUX, pr.niveau, "radio")}
        <label>Ton matériel</label>${puces("materiel", MATERIEL, pr.materiel)}` },
      { ico: "shopping-cart", titre: "Foyer et budget", html: `
        <div class="ligne">
          <div><label>Nombre de personnes</label><input type="number" name="personnes" min="1" max="10" inputmode="numeric" value="${pr.personnes}"></div>
          <div><label>Budget courses (€ / semaine)</label><input type="number" name="budget" min="0" step="5" inputmode="numeric" value="${pr.budget ?? ""}" placeholder="pas de limite"></div>
        </div>
        <p class="doux" style="margin-bottom:0">Les calories sont calculées pour toi ; les quantités des courses seront multipliées par le nombre de personnes. Le budget sert à estimer la liste de courses (prix moyens, à ajuster).</p>` },
      window.Coach.etapeReglages(pr),
    ];

    const n = etapes.length;
    let i = 0;
    const entete = depuisProfil
      ? `<div class="ligne" style="margin:8px 0 4px"><a class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" href="#profil" style="flex:none">‹ Profil</a><span></span></div><h2 class="titre-ico">${I("chef-hat", 24)} Repas & goûts</h2>`
      : `<div class="ligne" style="margin:8px 0 4px"><a class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" href="#menus" style="flex:none">‹ Menus</a><span></span></div><h2 class="titre-ico">${I("chef-hat", 24)} Mes goûts</h2>
         <div class="q-progres"><div class="ch-barre"><div id="q-barre"></div></div><span class="doux" id="q-num"></span></div>`;
    ecran.innerHTML = `${entete}
      <form id="f-menus">
        ${etapes.map((e, k) => `<div class="carte q-etape" data-k="${k}"><h3 class="titre-ico" style="margin-top:0">${I(e.ico)} ${e.titre}</h3>${e.html}</div>`).join("")}
        <div class="ligne" id="q-nav">
          ${depuisProfil ? "" : `<button type="button" class="bouton secondaire" id="q-prec">Précédent</button><button type="button" class="bouton" id="q-suiv">Suivant</button>`}
          ${depuisProfil ? "" : `<button class="bouton" id="q-fin">Enregistrer</button>`}
        </div>
      </form>`;

    function montrer() {
      if (depuisProfil) return;
      $$(".q-etape").forEach((el) => (el.hidden = Number(el.dataset.k) !== i));
      $("#q-prec").hidden = i === 0;
      $("#q-suiv").hidden = i === n - 1;
      $("#q-fin").hidden = i !== n - 1;
      $("#q-barre").style.width = ((i + 1) / n) * 100 + "%";
      $("#q-num").textContent = `${i + 1} / ${n}`;
      window.scrollTo(0, 0);
    }
    if (!depuisProfil) {
      $("#q-prec").onclick = () => { i = Math.max(0, i - 1); montrer(); };
      $("#q-suiv").onclick = () => { i = Math.min(n - 1, i + 1); montrer(); };
    }
    montrer();

    // « Ajouter » : le mot rejoint la liste de puces au-dessus
    function ajouter(cle) {
      const champ = $("#saisie-" + cle);
      const zone = cle === "degouts" ? champ.closest(".q-etape").querySelector(".puces") : $("#puces-aime");
      const nom = cle + "_libres";
      decouper(champ.value).forEach((m) => {
        const n = norm(m).replace(/s$/, "");
        // déjà dans la liste (proposée ou ajoutée) : on la coche
        const existe = [...zone.querySelectorAll("input")].find((c) => {
          const t = norm(c.nextElementSibling.textContent);
          return t === norm(m) || t.replace(/s$/, "") === n || (c.name === "degouts" && t.split(/[ ,/]+/).some((w) => w.replace(/s$/, "") === n));
        });
        if (existe) { existe.checked = true; return; }
        zone.insertAdjacentHTML("beforeend", `<label class="puce"><input type="checkbox" name="${nom}" value="${esc(m)}" checked><span>${esc(m)}</span></label>`);
      });
      champ.value = "";
      champ.focus();
    }
    $$("[data-ajout]").forEach((b) => (b.onclick = () => ajouter(b.dataset.ajout)));
    // « En grande quantité » : on montre les jours de cuisine
    $$('[name="batch_mode"]').forEach((c) => (c.onchange = () => {
      const lots = $('[name="batch_mode"]:checked')?.value === "lots";
      $("#batch-reglages").hidden = !lots;
      $("#ligne-restes").style.display = lots ? "none" : "block";
    }));
    ["degouts", "aime"].forEach((cle) => ($("#saisie-" + cle).onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); ajouter(cle); } }));

    // depuis le Profil : « Enregistrer » est en haut, dans l'en-tête, toujours visible
    if (depuisProfil) A().boutonEnregistrer("f-menus");
    $("#f-menus").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const d = {
        regime: f.get("regime") || "tout",
        exclusions: f.getAll("exclusions"),
        allergies: f.getAll("allergies"),
        degouts: f.getAll("degouts"),
        degouts_autres: [...f.getAll("degouts_libres"), ...decouper($("#saisie-degouts").value)].join(", "),
        cuisines: f.getAll("cuisines"),
        aime_autres: [...f.getAll("aime_libres"), ...decouper($("#saisie-aime").value)].join(", "),
        petit_dej: f.get("petit_dej") || "sucre",
        pain: { sorte: f.get("pain_sorte") || "", forme: f.get("pain_forme") || "" },
        midis: JOURS_L.map((_, i) => f.get("midi_" + i) || midi(pr, i)),
        dejeuner: f.get("midi_0") === "cuisine" ? "maison" : f.get("midi_0") || "maison",
        restes: !!f.get("restes"),
        perte: !!f.get("perte"),
        batch: { actif: f.get("batch_mode") === "lots" && f.getAll("batch_jours").length > 0, jours: f.getAll("batch_jours").map(Number), plats: Number(f.get("batch_plats")) || 2 },
        collation: !!f.get("collation"),
        desserts: { fruit: f.getAll("fruit_repas"), laitage: f.getAll("laitage_repas") },
        temps_semaine: Number(f.get("temps_semaine") || 30),
        temps_weekend: Number(f.get("temps_weekend") || 60),
        niveau: f.get("niveau") || "alaise",
        materiel: f.getAll("materiel"),
        personnes: Math.min(10, Math.max(1, Number(f.get("personnes")) || 1)),
        budget: Number(f.get("budget")) > 0 ? Number(f.get("budget")) : null,
        coach: window.Coach.lireReglages(f),
        // notes des plats : un plat décoché ici est oublié, les autres notes restent
        notes: Object.fromEntries(Object.entries(pr.notes || {}).filter(([id, v]) =>
          !$$(`[name="${v === 1 ? "plats_oui" : "plats_non"}"]`).some((c) => c.value === id) || f.getAll(v === 1 ? "plats_oui" : "plats_non").includes(id))),
        maj: new Date().toISOString(),
      };
      try {
        if (f.get("batch_mode") === "lots" && !d.batch.actif) toast("Choisis au moins un jour de cuisine.", 4000);
        const avant = JSON.stringify([pr.degouts, pr.degouts_autres, pr.allergies, pr.regime, pr.exclusions, pr.notes, JOURS_L.map((_, i) => midi(pr, i)), perte(pr), batchOn(pr) && pr.batch]);
        etat.profil = await DB.enregistrerProfil({ pref_repas: d });
        const change = prefs() && avant !== JSON.stringify([d.degouts, d.degouts_autres, d.allergies, d.regime, d.exclusions, d.notes, d.midis, d.perte, d.batch.actif && d.batch]);
        const organisation = perte(pr) !== d.perte || JSON.stringify(batchOn(pr) && pr.batch) !== JSON.stringify(d.batch.actif && d.batch);
        toast(organisation ? "Préférences enregistrées. Dans « Ma semaine », touche « Refaire la semaine » pour appliquer ta nouvelle organisation."
          : change ? "Préférences enregistrées. Va dans « Ma semaine » pour mettre tes menus à jour." : "Préférences enregistrées", change ? 7000 : 3000);
        location.hash = depuisProfil ? "#profil" : "#menus";
      } catch (err) { toast("Erreur : " + err.message, 5000); }
    };
  }

  // Résumé pour le menu du Profil
  function resume() {
    if (!dispo()) return "À activer (mise à jour SQL)";
    const pr = prefs();
    if (!pr) return "Questionnaire à remplir";
    return [libelle(REGIMES, pr.regime), pr.allergies?.length ? pr.allergies.length + " allergie" + (pr.allergies.length > 1 ? "s" : "") : null,
      pr.budget ? pr.budget + " €/sem." : null].filter(Boolean).join(" · ");
  }


  // =================================================================
  //  PLANNING DE LA SEMAINE
  // =================================================================
  const RC = () => window.RECETTES;
  const ORDRE = ["petit_dej", "dejeuner", "diner", "collation"];
  const NIVEAU_MAX = { debutant: 1, alaise: 2, passionne: 3 };
  const NOM_NIVEAU = { 1: "facile", 2: "moyen", 3: "élaboré" };
  const JOURS_C = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
  const JOURS_L = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe");
  let ciqMap = null;
  const sem = { decal: 0, jour: null, plan: null, lundi: null, detail: null };

  async function chargerCiqual() {
    if (ciqMap) return ciqMap;
    const d = await window.EcranRepas.ciqual();
    ciqMap = {};
    d.liste.forEach((a) => (ciqMap[a.code] = a));
    return ciqMap;
  }
  const recette = (id) => RC().RECETTES.find((r) => r.id === id);
  // valeurs d'une recette pour un facteur de portion f
  function nutri(r, f = 1) {
    const t = { kcal: 0, proteines: 0, glucides: 0, lipides: 0, g: 0 };
    for (const [id, g] of Object.entries(r.ing)) {
      const al = ciqMap[String(RC().INGREDIENTS[id][1])];
      if (!al) continue;
      const q = (g * f) / 100;
      t.kcal += (al.kcal100 || 0) * q; t.proteines += (al.prot100 || 0) * q; t.glucides += (al.gluc100 || 0) * q; t.lipides += (al.lip100 || 0) * q; t.g += g * f;
    }
    return t;
  }
  function etiquettes(r) {
    const s = new Set((r.tags || "").split(" ").filter(Boolean));
    Object.keys(r.ing).forEach((id) => RC().INGREDIENTS[id][4].split(" ").filter(Boolean).forEach((t) => s.add(t)));
    return s;
  }
  // Ce qui est interdit (jamais proposé) : allergies, régime, matériel, niveau
  function interdit(r, pr, t) {
    if ((pr.allergies || []).some((a) => t.has(a))) return true;
    const viande = t.has("viande"), poisson = t.has("poisson") || t.has("fruits_mer");
    if (pr.regime === "vegetarien" && (viande || poisson)) return true;
    if (pr.regime === "pesco" && viande) return true;
    if (pr.regime === "vegan" && (viande || poisson || t.has("lait") || t.has("oeufs") || t.has("miel"))) return true;
    const ex = pr.exclusions || [];
    if ((ex.includes("porc") || ex.includes("halal")) && t.has("porc")) return true;
    if (ex.includes("boeuf") && t.has("boeuf")) return true;
    if (ex.includes("alcool") && t.has("alcool")) return true;
    if (r.materiel.some((m) => !(pr.materiel || []).includes(m))) return true;
    if (r.niveau > (NIVEAU_MAX[pr.niveau] || 2)) return true;
    return false;
  }
  // « Flocons d’avoine » → ["flocon", "avoine"] : sans accents, sans apostrophes (’ de l'iPhone ou '),
  // sans petits mots, au singulier. Sert à comparer ce que tu écris aux noms des ingrédients.
  const PETITS_MOTS = new Set(["de", "du", "des", "la", "le", "les", "au", "aux", "en", "et", "avec", "sans", "un", "une"]);
  // expressions gardées en un seul mot : « pomme » ne doit pas trouver « pomme de terre », ni « fruit » « fruits de mer »
  const EXPRESSIONS = [[/pommes? de terre/g, "pdt"], [/fruits? de mer/g, "fruitsdemer"], [/fruits? a coque/g, "fruitsacoque"], [/noix de coco/g, "coco"], [/legumes? secs?/g, "legumineuse"], [/produits? laitiers?/g, "laitage"]];
  const mots = (t) => EXPRESSIONS.reduce((x, [re, v]) => x.replace(re, v), norm(t).replace(/[^a-z0-9]+/g, " ")).split(" ")
    .filter((w) => w.length > 1 && !PETITS_MOTS.has(w)).map((w) => (w.length > 3 ? w.replace(/[sx]$/, "") : w));
  // chaque aliment écrit à la main → sa liste de mots
  const listeMots = (texte) => decouper(texte).map(mots).filter((l) => l.length);
  // tous les mots de l'aliment se trouvent dans le texte ? (« avoine » trouve « Flocons d'avoine »)
  const trouve = (l, motsTexte) => l.every((w) => motsTexte.has(w));
  // Mots « cachés » d'un ingrédient : sa famille et ce qu'il contient, pour qu'un aliment écrit à la main
  // soit retrouvé partout (« fromage » → mozzarella, feta… ; « avoine » → muesli ; « poisson » → saumon, thon…)
  const MOTS_ETIQUETTE = { poisson: "poisson", viande: "viande", volaille: "volaille viande", porc: "porc cochon viande", boeuf: "boeuf viande",
    fruits_mer: "fruit de mer", crustaces: "crustace fruit de mer", lait: "laitage produit laitier", oeufs: "oeuf", fruits_coque: "fruit a coque",
    legumineuses: "legumineuse legume sec", gluten: "gluten", soja: "soja", arachides: "arachide cacahuete", sesame: "sesame", fromage_fort: "fromage fort" };
  const MOTS_INGREDIENT = { muesli: "flocon avoine cereale", petales_mais: "cereale corn flake", galette_riz: "riz", vermicelles_riz: "riz",
    pesto: "basilic parmesan fromage ail pignon", houmous: "pois chiche sesame", compote: "pomme", gnocchi: "pomme de terre", pdt: "patate",
    beurre_cacahuete: "arachide", tortilla: "ble", lait_coco: "coco noix de coco", yaourt: "laitage", yaourt_grec: "laitage", fromage_blanc: "laitage", skyr: "laitage",
    petit_suisse: "laitage", camembert: "fromage", emmental: "fromage", mozzarella: "fromage", feta: "fromage", chevre: "fromage", parmesan: "fromage",
    raclette: "fromage", ricotta: "fromage", fromage_tartiner: "fromage", creme_legere: "creme laitage", jambon: "charcuterie porc", lardons: "charcuterie porc",
    saucisse: "saucisse charcuterie porc", poulet_cuisse: "poulet", blanc_dinde: "charcuterie" };
  const motsIng = (id) => { const x = RC().INGREDIENTS[id]; return mots(x[0] + " " + x[4].split(" ").map((t) => MOTS_ETIQUETTE[t] || "").join(" ") + " " + (MOTS_INGREDIENT[id] || "") + (id.startsWith("pain") ? " pain" : "")); };
  const motsRecette = (r) => new Set([...mots(r.nom), ...Object.keys(r.ing).flatMap(motsIng)]);
  const notes = (pr) => pr?.notes || {};
  // Ce que tu n'aimes pas (puces, aliments écrits à la main, plats notés « je n'aime pas ») : jamais proposé,
  // sauf s'il n'existe vraiment aucune autre recette pour ce repas.
  function evite(r, pr, t = etiquettes(r)) {
    if (notes(pr)[r.id] === -1) return true;
    if ((pr.degouts || []).some((d) => t.has(d))) return true;
    const l = listeMots(pr.degouts_autres);
    if (!l.length) return false;
    const m = motsRecette(r);
    return l.some((x) => trouve(x, m));
  }
  // ce qui, dans la recette, déplaît (pour l'expliquer)
  function pourquoiEvite(r, pr) {
    if (notes(pr)[r.id] === -1) return "tu as dit ne pas aimer ce plat";
    const t = etiquettes(r);
    const d = (pr.degouts || []).filter((x) => t.has(x)).map((x) => libelle(DEGOUTS, x));
    const m = motsRecette(r);
    return [...d, ...decouper(pr.degouts_autres).filter((x) => { const l = mots(x); return l.length && trouve(l, m); })].join(", ");
  }
  function aime(r, pr) {
    let s = (pr.cuisines || []).includes(r.cuisine) ? 3 : 0;
    const m = motsRecette(r);
    listeMots(pr.aime_autres).forEach((x) => { if (trouve(x, m)) s += 2; });
    if (notes(pr)[r.id] === 1) s += 8;
    return s;
  }
  // Petit générateur aléatoire reproductible (même graine = même semaine)
  function hasard(graine) {
    let a = graine >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function facteur(r, cible, type) {
    const k = nutri(r).kcal || 1;
    const [mini, maxi] = type === "petit_dej" || type === "collation" ? [0.5, 2] : [0.6, 2];
    return Math.round(Math.min(maxi, Math.max(mini, cible / k)) * 20) / 20;
  }

  // ---------------- Fruit et laitage en fin de repas ----------------
  // [quantité en g, libellé d'une portion]
  const FRUITS = { pomme: [150, "1 pomme"], banane: [120, "1 banane"], orange: [150, "1 orange"], kiwi: [150, "2 kiwis"], poire: [170, "1 poire"], clementine: [120, "2 clémentines"] };
  const LAITAGES = { yaourt: [125, "1 yaourt nature"], fromage_blanc: [100, "1 fromage blanc (100 g)"], petit_suisse: [120, "2 petits-suisses"], yaourt_grec: [125, "1 yaourt à la grecque"], skyr: [150, "1 skyr nature"], camembert: [30, "1 part de camembert (30 g)"] };
  // la recette en contient déjà : on n'en rajoute pas
  const DEJA_FRUIT = new Set([...Object.keys(FRUITS), "fruits_rouges", "compote"]);
  const DEJA_LAIT = new Set(["yaourt", "skyr", "fromage_blanc", "petit_suisse", "yaourt_grec", "lait"]);
  const sigDesserts = (pr) => JSON.stringify(desserts(pr)) + (pr.degouts || []).join() + (pr.degouts_autres || "") + (pr.allergies || []).join() + pr.regime;
  // un fruit ou un laitage possible pour ces préférences ?
  function permis(id, pr) {
    const [nom, , , , tags] = RC().INGREDIENTS[id];
    const t = new Set(tags.split(" ").filter(Boolean));
    if ((pr.allergies || []).some((a) => t.has(a))) return false;
    if (pr.regime === "vegan" && t.has("lait")) return false;
    if ((pr.degouts || []).some((d) => t.has(d) || (d === "fromage_fort" && id === "camembert"))) return false;
    const m = new Set(motsIng(id));
    return !listeMots(pr.degouts_autres).some((x) => trouve(x, m));
  }
  function choisirDessert(liste, pr, ctx, sauf) {
    let meilleur = null, score = -Infinity;
    for (const id of Object.keys(liste)) {
      if (id === sauf || !permis(id, pr)) continue;
      const st = stock(ctx), reste = st[id];
      const aLaMaison = reste === Infinity || (reste !== undefined && reste >= liste[id][0] * 0.5);
      const s = ctx.rnd() * 2 + (aLaMaison ? (ctx.placardSeul ? 20 : 4) : 0) - (ctx.desserts[id] || 0) * 1.5;
      if (s > score) { score = s; meilleur = id; }
    }
    if (meilleur) { ctx.desserts[meilleur] = (ctx.desserts[meilleur] || 0) + 1; consommer(ctx, { [meilleur]: liste[meilleur][0] }); }
    return meilleur;
  }
  // kcal du fruit + laitage d'un repas
  const kcalDesserts = (m) => [m.fruit && [m.fruit, FRUITS[m.fruit]?.[0]], m.laitage && [m.laitage, LAITAGES[m.laitage]?.[0]]]
    .filter((x) => x && x[1]).reduce((s, [id, g]) => s + ((ciqMap[String(RC().INGREDIENTS[id][1])]?.kcal100 || 0) * g) / 100, 0);
  // ajoute (ou retire) fruit et laitage, puis recalcule la portion du plat pour rester dans les calories du repas
  function garnir(m, type, pr, ctx) {
    if (!m || !m.r || m.mange) return m;
    const r = plat(m, pr);
    if (!r) return m;
    const d = desserts(pr), ing = Object.keys(r.ing);
    const veut = (cle, deja) => d[cle].includes(type) && !ing.some((id) => deja.has(id));
    m.fruit = veut("fruit", DEJA_FRUIT) ? (m.fruit && FRUITS[m.fruit] && permis(m.fruit, pr) ? m.fruit : choisirDessert(FRUITS, pr, ctx)) || undefined : undefined;
    m.laitage = veut("laitage", DEJA_LAIT) ? (m.laitage && LAITAGES[m.laitage] && permis(m.laitage, pr) ? m.laitage : choisirDessert(LAITAGES, pr, ctx)) || undefined : undefined;
    if (!m.fruit) delete m.fruit;
    if (!m.laitage) delete m.laitage;
    const cible = repartition(pr).repas.find((x) => x.id === type)?.kcal;
    if (cible) m.f = facteur(r, Math.max(cible * 0.45, cible - kcalDesserts(m)), type);
    return m;
  }
  // semaine enregistrée avant cette version (ou goûts modifiés) : on complète les repas à venir
  function garnirPlan(plan, pr, depuis) {
    if (!plan || plan.dsig === sigDesserts(pr)) return false;
    const ctx = { rnd: Math.random, desserts: {}, pl: placard() };
    for (const [date, j] of Object.entries(plan.jours)) {
      if (date < depuis) continue;
      ORDRE.forEach((t) => garnir(j[t], t, pr, ctx));
    }
    plan.dsig = sigDesserts(pr);
    return true;
  }
  // tous les ingrédients d'un repas (plat × portion + fruit + laitage), en g
  function contenuRepas(m) {
    const r = plat(m), out = {};
    if (r) for (const [id, g] of Object.entries(r.ing)) out[id] = g * m.f;
    if (m.fruit && FRUITS[m.fruit]) out[m.fruit] = (out[m.fruit] || 0) + FRUITS[m.fruit][0];
    if (m.laitage && LAITAGES[m.laitage]) out[m.laitage] = (out[m.laitage] || 0) + LAITAGES[m.laitage][0];
    return out;
  }
  function nutriAliment(id, g) {
    const al = ciqMap[String(RC().INGREDIENTS[id][1])] || {}, q = g / 100;
    return { kcal: (al.kcal100 || 0) * q, proteines: (al.prot100 || 0) * q, glucides: (al.gluc100 || 0) * q, lipides: (al.lip100 || 0) * q, g, al };
  }
  // valeurs du repas complet
  function nutriRepas(m) {
    const v = nutri(plat(m), m.f);
    [[m.fruit, FRUITS], [m.laitage, LAITAGES]].forEach(([id, l]) => {
      if (!id || !l[id]) return;
      const x = nutriAliment(id, l[id][0]);
      ["kcal", "proteines", "glucides", "lipides", "g"].forEach((k) => (v[k] += x[k]));
    });
    return v;
  }
  // ---------------- Le soir sans féculent ----------------
  const FECULENTS = new Set(["pates", "pates_completes", "riz", "semoule", "quinoa", "boulgour", "vermicelles_riz", "gnocchi", "tortilla",
    "galette_sarrasin", "pate_pizza", "pate_brisee", "pdt", "patate_douce", "lentilles", "lentilles_corail", "pois_chiches", "haricots_rouges",
    "flocons_avoine", "muesli", "petales_mais"]);
  const estFeculent = (id) => FECULENTS.has(id) || id.startsWith("pain");
  // légumes qu'on peut servir en plus quand on retire le féculent (pas les aromates ni les fruits)
  const PAS_ACCOMPAGNEMENT = new Set(["oignon", "ail", "citron", "persil", "basilic", "gingembre", "avocat", "mais", "petits_pois", "fruits_rouges", "pomme", "banane", "orange", "kiwi", "poire", "clementine"]);
  function estLegume(id) {
    const x = RC().INGREDIENTS[id];
    return !!x && (x[2] === "fruits_legumes" || x[2] === "surgeles") && !estFeculent(id) && !PAS_ACCOMPAGNEMENT.has(id) && !/viande|poisson|fruits_mer/.test(x[4]);
  }
  const LEGUMES_EN_PLUS = ["haricots_verts", "brocoli", "courgette", "epinards", "carotte", "poivron", "salade"];
  const PLUS_LEGUMES = 150;   // g de légumes en plus à la place du féculent
  const aFeculent = (r) => Object.keys(r.ing).some(estFeculent);
  // proposable le soir quand on veut perdre du poids ?
  const soirPossible = (r) => !aFeculent(r) || RC().SOIR_SANS_FECULENT.has(r.id);
  const cacheSoir = {};
  // la recette sans son féculent, avec plus de légumes (ceux du plat, ou des haricots verts…)
  function sansFeculent(r, pr) {
    const cle = r.id + "|" + JSON.stringify([pr.degouts, pr.degouts_autres, pr.allergies, pr.pain]);
    if (cacheSoir[cle]) return cacheSoir[cle];
    const ing = {}, retires = [], ajout = {};
    for (const [id, g] of Object.entries(r.ing)) if (estFeculent(id)) retires.push(id); else ing[id] = g;
    const legumes = Object.keys(ing).filter(estLegume);
    if (legumes.length) {
      const tot = legumes.reduce((x, id) => x + ing[id], 0);
      legumes.forEach((id) => { ajout[id] = (PLUS_LEGUMES * ing[id]) / tot; ing[id] += ajout[id]; });
    } else {
      const v = LEGUMES_EN_PLUS.find((id) => permis(id, pr));
      if (v) { ing[v] = PLUS_LEGUMES; ajout[v] = PLUS_LEGUMES; }
    }
    return (cacheSoir[cle] = { ...r, nom: RC().SOIR_SANS_FECULENT.get(r.id) || r.nom + " (sans féculent)", ing, ss: true, retires, ajout });
  }
  // la recette telle qu'elle est servie pour ce repas (sans féculent le soir si besoin)
  function plat(m, pr = prefs()) {
    const r = m?.r ? recette(m.r) : null;
    return r && m.ss && pr ? sansFeculent(r, pr) : r;
  }
  // ce repas doit-il être servi sans féculent ?
  const servirSansFeculent = (r, type, pr) => type === "diner" && perte(pr) && aFeculent(r) && RC().SOIR_SANS_FECULENT.has(r.id);
  // le repas prévu : recette, portion, et version du soir
  function repasPour(r, type, pr, cible, extra = {}) {
    const ss = servirSansFeculent(r, type, pr);
    return { r: r.id, f: facteur(ss ? sansFeculent(r, pr) : r, cible, type), ...(ss ? { ss: true } : {}), ...extra };
  }

  // ---------------- Cuisine en grande quantité ----------------
  // repas couverts par les jours de cuisine : tous les dîners, et les midis « gamelle »
  const couvert = (pr, i, type) => type === "diner" || (type === "dejeuner" && midi(pr, i) === "gamelle");
  // jour de cuisine (date) dont vient ce repas : le dernier avant lui (le jour même pour le dîner),
  // éventuellement dans la semaine d'avant
  function lotDe(pr, lundi, i, type) {
    const D = [...new Set(pr.batch.jours.map(Number))].sort((a, b) => a - b);
    let d = null;
    for (const x of D) if (x < i || (x === i && type === "diner")) d = x;
    if (d === null) d = D[D.length - 1] - 7;
    return A().ajouterJours(lundi, d);
  }
  const ecartJours = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
  const CONSERVATION = 3;   // jours au frigo ; au-delà : congeler
  const aCongeler = (date, lot) => ecartJours(lot, date) > CONSERVATION;
  // tous les repas d'un jour de cuisine (dans cette semaine et les semaines voisines chargées)
  function repasDuLot(lot, rid) {
    const plans = [sem.plan, ...Object.values(sem.voisins || {})].filter(Boolean);
    const vus = new Set(), l = [];
    for (const p of plans) for (const [date, j] of Object.entries(p.jours || {})) for (const t of ["dejeuner", "diner"]) {
      const m = j[t];
      if (!m?.lot || m.lot !== lot || (rid && m.r !== rid) || vus.has(date + t)) continue;
      vus.add(date + t); l.push({ date, type: t, m, plan: p });
    }
    return l.sort((a, b) => (a.date + (a.type === "diner" ? 1 : 0)).localeCompare(b.date + (b.type === "diner" ? 1 : 0)));
  }
  // semaines d'avant et d'après (un jour de cuisine peut préparer la semaine suivante)
  async function voisinsDe(lundi) {
    const { DB, ajouterJours } = A(), v = {};
    for (const d of [ajouterJours(lundi, -7), ajouterJours(lundi, 7)]) { try { const p = await DB.lireMenu(d); if (p) v[d] = p; } catch (e) { /* pas grave */ } }
    return v;
  }
  const jourCourt = (date) => A().dateFr(date, { weekday: "long" });

  const libDesserts = (m) => [m.fruit && FRUITS[m.fruit]?.[1], m.laitage && LAITAGES[m.laitage]?.[1]].filter(Boolean);

  // ---------------- Placard et budget ----------------
  // Basiques supposés à la maison tant que le placard n'a jamais été rempli
  const BASIQUES = ["huile_olive", "huile_colza", "vinaigre", "moutarde", "bouillon", "curry", "paprika", "cumin", "sucre", "farine"];
  // profils.placard = liste des produits cochés (texte), suivie au besoin d'un objet
  // { qte: { produit: { q, u } }, codes: { codeBarres: produit } } : quantités
  // indiquées (u = "g", "ml" ou "pc" pour des pièces) et codes-barres déjà scannés
  function placard() {
    const l = A().etat.profil?.placard;
    return new Set(Array.isArray(l) ? l.filter((x) => typeof x === "string") : BASIQUES);
  }
  function placardInfos() {
    const l = A().etat.profil?.placard;
    const o = Array.isArray(l) ? l.find((x) => x && typeof x === "object") : null;
    return { qte: { ...(o?.qte || {}) }, codes: { ...(o?.codes || {}) } };
  }
  // ce qu'on enregistre : la liste + les quantités des produits encore présents
  function placardAEnregistrer(liste, infos = placardInfos()) {
    const l = [...new Set(liste)], garde = new Set(l), qte = {};
    for (const [k, v] of Object.entries(infos.qte || {})) if (garde.has(k) && v && v.q > 0) qte[k] = v;
    const codes = infos.codes || {};
    return Object.keys(qte).length || Object.keys(codes).length ? [...l, { qte, codes }] : l;
  }
  // Prix estimé d'une portion (facteur f), sans ce qui est déjà au placard
  function cout(r, f = 1, pl = placard()) {
    let e = 0;
    for (const [id, g] of Object.entries(r.ing)) if (!pl.has(id)) e += ((g * f) / 1000) * RC().INGREDIENTS[id][3];
    return e;
  }
  // mode = "placard" : la semaine se fait avec ce qu'il y a à la maison (on évite d'acheter)
  function contexte(pr, rnd, utilise, economie = 3, mode = sem.plan?.mode) {
    const cibles = {};
    repartition(pr).repas.forEach((x) => (cibles[x.id] = x.kcal));
    return { rnd, utilise, cibles, pl: placard(), economie, desserts: {}, personnes: pr.personnes || 1, placardSeul: mode === "placard" };
  }

  // ---------------- Équivalences (semaine « avec mon placard ») ----------------
  // Produits qui se remplacent l'un l'autre dans une recette : si la recette demande des
  // pâtes complètes et qu'il y a des pâtes au placard, on prend les pâtes.
  const EQUIVALENTS = [
    ["pates", "pates_completes"], ["lentilles", "lentilles_corail"], ["tomates_concassees", "coulis_tomate"],
    ["poulet", "poulet_cuisse", "dinde"], ["cabillaud", "merlu"], ["fromage_blanc", "skyr"], ["yaourt", "yaourt_grec"],
    ["tomate", "tomate_cerise"], ["huile_olive", "huile_colza"], ["emmental", "parmesan"], ["jambon", "blanc_dinde"],
  ];
  const familleDe = (id) => /^pain(_|$)/.test(id) && !/^pain_(burger|pita)$/.test(id) ? "pain" : EQUIVALENTS.findIndex((g) => g.includes(id));
  // un produit du placard qui peut remplacer id (ou null)
  function equivalent(id, pl) {
    const f = familleDe(id);
    if (f === -1) return null;
    for (const x of pl) if (x !== id && RC().INGREDIENTS[x] && familleDe(x) === f) return x;
    return null;
  }

  // ---------------- Priorité au placard ----------------
  // Stock restant pendant qu'on prépare la semaine : { ingrédient: g ou ml }.
  // Infinity = au placard sans quantité indiquée (« j'en ai »). Les basiques
  // (huile, épices…) ne comptent pas : ils ne doivent pas orienter le choix.
  function stock(ctx) {
    if (ctx.stock) return ctx.stock;
    const pl = ctx.pl || placard(), qte = placardInfos().qte, ING = RC().INGREDIENTS, st = {};
    const enBase = window.EcranCourses?.enBase;
    for (const id of pl) {
      if (!ING[id] || BASIQUES.includes(id)) continue;
      const g = qte[id] && enBase ? enBase(qte[id], id) : null;
      st[id] = g == null ? Infinity : g;
    }
    ctx.stock = st; ctx.pris = {}; ctx.achete = {};
    return st;
  }
  // l'ingrédient tel qu'on le prend : lui-même, ou (semaine placard) son équivalent au placard
  function source(ctx, id) {
    const st = stock(ctx);
    if (!ctx.placardSeul || st[id] !== undefined) return id;
    const e = equivalent(id, Object.keys(st));
    return e && st[e] !== undefined ? e : id;
  }
  // un repas prévu « utilise » ce qu'il prend dans le placard (quantités pour tout le foyer)
  function consommer(ctx, contenu) {
    const st = stock(ctx), k = ctx.personnes || 1;
    for (const [id0, g] of Object.entries(contenu)) {
      const id = source(ctx, id0);
      // semaine placard : ce qu'on doit acheter pour un repas servira aussi aux suivants
      if (st[id] === undefined) { if (ctx.placardSeul && !BASIQUES.includes(id)) ctx.achete[id] = true; continue; }
      ctx.pris[id] = (ctx.pris[id] || 0) + 1;
      if (st[id] !== Infinity) st[id] = Math.max(0, st[id] - g * k);
    }
  }
  // Part de la recette couverte par le placard : { bonus, manque (€ à acheter), ids }
  function partPlacard(r, f, ctx) {
    const st = stock(ctx), k = ctx.personnes || 1, ING = RC().INGREDIENTS;
    let total = 0, couvert = 0, nb = 0, manque = 0, nbManque = 0, coutManque = 0;
    const ids = [];
    for (const [id, g] of Object.entries(r.ing)) {
      const besoin = g * f * k, prix = (besoin / 1000) * ING[id][3];
      if (BASIQUES.includes(id)) continue;
      total += prix;
      const reste = st[source(ctx, id)];
      // sans quantité : on suppose qu'il y en a, mais de moins en moins à chaque repas qui l'utilise
      const c = reste === undefined ? 0 : reste === Infinity ? 1 / (1 + (ctx.pris[id] || 0)) : Math.min(1, reste / besoin);
      if (c > 0) { couvert += prix * c; nb += c; ids.push(id); }
      manque += reste === Infinity ? 0 : prix * (1 - c);
      // ce qu'il faudrait acheter (« j'en ai » sans quantité = on en a assez)
      // (déjà acheté pour un autre repas de la semaine : ça compte beaucoup moins)
      const m = (reste === undefined ? 1 : reste === Infinity ? 0 : 1 - c) * (ctx.achete?.[id] ? 0.3 : 1);
      if (m > 0.05) { nbManque += m; coutManque += prix * m; }
    }
    const part = total > 0 ? couvert / total : 0;
    return { bonus: Math.min(8, nb * 3) + part * 6, manque: manque / k, ids, nbManque, partManque: total > 0 ? coutManque / total : 0 };
  }

  // Choisit la meilleure recette pour un repas
  function choisir(type, pr, ctx, opts = {}) {
    const famille = type === "dejeuner" || type === "diner" ? "dejeuner" : type;
    let meilleur = null, score = -Infinity;
    for (const r of RC().RECETTES) {
      if (!r.repas.includes(famille) && !(famille === "dejeuner" && r.repas.includes("diner"))) continue;
      if (opts.sauf && opts.sauf.includes(r.id)) continue;
      const t = etiquettes(r);
      if (interdit(r, pr, t)) continue;
      let s = ctx.rnd() * 4 + aime(r, pr);
      if (evite(r, pr, t)) s -= 1000;
      if (type === "petit_dej" && pr.petit_dej !== "les_deux" && r.style !== pr.petit_dej) s -= 40;
      if (opts.tempsMax && opts.tempsMax < 60 && r.temps > opts.tempsMax) s -= 30;
      if (opts.gamelle && !r.gamelle) s -= 30;
      if (opts.reste && r.reste) s += 6;
      // cuisiné en grande quantité : il doit se garder plusieurs jours
      if (opts.lot && !r.reste) s -= 60;
      // perte de poids : le soir, seulement des plats sans féculent ou dont on peut retirer le féculent
      const soir = (type === "diner" || opts.soir) && perte(pr);
      if (soir && !soirPossible(r)) s -= 500;
      const rr = type === "diner" && servirSansFeculent(r, type, pr) ? sansFeculent(r, pr) : r;
      if (pr.regime === "flexi" && t.has("viande")) s -= 4;
      // priorité à ce qui est déjà au placard (en tenant compte des quantités et
      // de ce que les autres repas de la semaine en prennent déjà)
      const f = ctx.cibles?.[type] ? facteur(rr, ctx.cibles[type], type) : 1;
      const pp = partPlacard(rr, f, ctx);
      s += pp.bonus;
      // semaine « avec mon placard » : chaque ingrédient à acheter coûte cher au score
      if (ctx.placardSeul) s -= pp.nbManque * 14 + pp.partManque * 20;
      // budget : on pénalise ce qui dépasse la part du budget prévue pour ce repas
      else if (pr.budget && ctx.cibles?.[type]) {
        const part = (pr.budget / 7 / (pr.personnes || 1)) * (parts(pr)[type] / 100);
        s -= Math.max(0, pp.manque - part) * (ctx.economie || 3);
      }
      const n = ctx.utilise[r.id] || 0;
      // semaine placard : on accepte de manger plus souvent la même chose
      s -= n * (famille === "dejeuner" ? (ctx.placardSeul ? 12 : 25) : 7);
      if (s > score) { score = s; meilleur = r; }
    }
    return meilleur;
  }

  // Prépare toute la semaine. Les repas « gardés » (verrou) de l'ancien planning restent.
  // voisins = { lundi: plan } des semaines d'avant et d'après (jours de cuisine à cheval sur 2 semaines)
  // mode : "courses" (je refais des courses) ou "placard" (je fais avec mon placard)
  function genererSemaine(lundi, pr, ancien, graine, economie, voisins = {}, mode = ancien?.mode || "courses") {
    const { ajouterJours } = A();
    const rep = repartition(pr), cibles = {};
    rep.repas.forEach((x) => (cibles[x.id] = x.kcal));
    const ctx = contexte(pr, hasard(graine), {}, economie, mode);
    const jours = {};
    const compter = (m) => { if (m && m.r) ctx.utilise[m.r] = (ctx.utilise[m.r] || 0) + 1; };
    const estGarde = (d, m) => m && (m.verrou || m.mange || (ancien?.figer && d < ancien.figer));
    // d'abord compter les repas gardés pour ne pas les reproposer
    if (ancien) Object.entries(ancien.jours).forEach(([d, j]) => ORDRE.forEach((t) => estGarde(d, j[t]) && compter(j[t])));

    // Cuisine en grande quantité : chaque jour de cuisine prépare 1 à 3 plats qui se gardent,
    // pour tous les dîners et toutes les gamelles jusqu'au jour de cuisine suivant.
    const parLot = {};   // date+type → recette
    if (batchOn(pr)) {
      const lots = {};
      for (let i = 0; i < 7; i++) for (const t of ["dejeuner", "diner"]) {
        if (!couvert(pr, i, t)) continue;
        const date = ajouterJours(lundi, i), lot = lotDe(pr, lundi, i, t);
        (lots[lot] ||= []).push({ date, type: t, garde: estGarde(date, ancien?.jours[date]?.[t]) ? ancien.jours[date][t] : null });
      }
      for (const lot of Object.keys(lots).sort()) {
        const repas = lots[lot];
        // plats déjà choisis pour ce jour de cuisine : repas gardés, ou semaine voisine déjà préparée
        const plats = [], avant = [];
        repas.forEach((x) => { if (x.garde?.lot === lot && recette(x.garde.r) && !plats.includes(x.garde.r)) plats.push(x.garde.r); });
        for (const p of Object.values(voisins)) for (const [d, j] of Object.entries(p?.jours || {})) for (const t of ["dejeuner", "diner"]) {
          const m = j[t];
          if (m?.lot === lot && recette(m.r)) { if (!plats.includes(m.r)) plats.push(m.r); if (d < lundi) avant.push(m.r); }
        }
        const k = Math.min(nbPlats(pr), repas.length + avant.length);
        const gamelle = repas.some((x) => x.type === "dejeuner"), soir = repas.some((x) => x.type === "diner");
        while (plats.length < k) {
          const r = choisir("diner", pr, ctx, { lot: true, reste: true, gamelle, soir, tempsMax: Math.max(pr.temps_semaine || 30, pr.temps_weekend || 60), sauf: plats });
          if (!r) break;
          plats.push(r.id);
          ctx.utilise[r.id] = (ctx.utilise[r.id] || 0) + 2;
        }
        if (!plats.length) continue;
        // on alterne les plats, en continuant l'ordre de la semaine d'avant
        let n = avant.length;
        repas.forEach((x) => { parLot[x.date + x.type] = { r: recette(plats[n % plats.length]), lot }; n++; });
      }
    }

    for (let i = 0; i < 7; i++) {
      const date = ajouterJours(lundi, i), weekend = i >= 5;
      // repas gardés, déjà mangés, ou jours passés (figer) : on n'y touche pas
      const garde = Object.fromEntries(Object.entries(ancien?.jours[date] || {}).map(([t, m]) =>
        [t, estGarde(date, m) ? { ...m, verrou: m.verrou || undefined, _garde: true } : m]));
      const j = {};
      const tempsMax = weekend ? pr.temps_weekend : pr.temps_semaine;
      const passe = ancien?.figer && date < ancien.figer;
      const prendre = (type, opts) => {
        if (garde[type]?._garde) { const { _garde, ...m } = garde[type]; if (!m.mange && !passe && recette(m.r)) consommer(ctx, contenuRepas(m)); return m; }
        const lot = parLot[date + type];
        if (lot) {
          const m = repasPour(lot.r, type, pr, cibles[type], { lot: lot.lot });
          compter(m); consommer(ctx, contenuRepas(m));
          return m;
        }
        const r = choisir(type, pr, ctx, opts);
        if (!r) return { aucun: true };
        const m = repasPour(r, type, pr, cibles[type]);
        compter(m);
        consommer(ctx, contenuRepas(m));
        return m;
      };
      if (pr.petit_dej !== "aucun") j.petit_dej = prendre("petit_dej", {});
      // déjeuner : resto/cantine, gamelle (de préférence le reste du dîner de la veille), ou plat cuisiné sur place
      const mode = midi(pr, i), gamelle = mode === "gamelle";
      const veille = i > 0 ? jours[ajouterJours(lundi, i - 1)].diner : null;
      const rv = veille?.r ? recette(veille.r) : null;
      if (mode === "dehors" && !garde.dejeuner?._garde) j.dejeuner = { dehors: true };
      else if (garde.dejeuner?._garde || parLot[date + "dejeuner"]) j.dejeuner = prendre("dejeuner", {});
      else if (!batchOn(pr) && gamelle && pr.restes && rv && rv.reste && rv.gamelle && !veille.lot && !(ancien?.figer && ajouterJours(lundi, i - 1) < ancien.figer && !veille.double)) {
        j.dejeuner = repasPour(rv, "dejeuner", pr, cibles.dejeuner, { reste: true });
        veille.double = true;
        consommer(ctx, contenuRepas(j.dejeuner));
      } else j.dejeuner = prendre("dejeuner", { tempsMax, gamelle });
      // dîner : si le lendemain midi peut manger les restes, on préfère un plat qui se garde
      const demainGamelle = !batchOn(pr) && pr.restes && i < 6 && midi(pr, i + 1) === "gamelle";
      j.diner = prendre("diner", { tempsMax, reste: demainGamelle, gamelle: demainGamelle });
      if (pr.collation) j.collation = prendre("collation", {});
      jours[date] = j;
    }
    // dîner « cuisiné en double » seulement si le lendemain midi en mange vraiment le reste
    for (let i = 0; i < 7; i++) {
      const d = jours[ajouterJours(lundi, i)].diner, l = jours[ajouterJours(lundi, i + 1)]?.dejeuner;
      if (d) { if (l?.reste && l.r === d.r) d.double = true; else delete d.double; }
    }
    // fruit et laitage (les repas gardés aussi, sauf ceux déjà mangés)
    Object.entries(jours).forEach(([date, j]) => ORDRE.forEach((t) => { if (!(ancien?.figer && date < ancien.figer)) garnir(j[t], t, pr, ctx); }));
    return { graine, cree: new Date().toISOString(), mode, jours, coches: ancien?.coches || [], retires: ancien?.retires || [], dsig: sigDesserts(pr) };
  }

  // ---------------- Écran « Ma semaine » ----------------
  async function ecranSemaine() {
    const { ecran, DB, aujourdhui, lundiDe, ajouterJours, toast } = A();
    const pr = prefs();
    if (!pr) { location.hash = "#menus"; return; }
    ecran.innerHTML = `<p class="doux" style="margin:20px 4px">Chargement…</p>`;
    await chargerCiqual();
    const lundi = ajouterJours(lundiDe(aujourdhui()), sem.decal * 7);
    // relu à chaque affichage : la page Courses peut avoir modifié la semaine
    try { sem.plan = await DB.lireMenu(lundi); } catch (e) { sem.plan = null; toast("Erreur : " + e.message, 5000); }
    if (sem.plan && garnirPlan(sem.plan, pr, aujourdhui())) await sauverSilencieux(lundi, sem.plan);
    sem.voisins = batchOn(pr) ? await voisinsDe(lundi) : {};
    if (sem.lundi !== lundi) {
      sem.lundi = lundi;
      const auj = aujourdhui();
      sem.jour = auj >= lundi && auj <= ajouterJours(lundi, 6) ? auj : lundi;
    }
    if (sem.detail) return ecranRecette();
    dessinerSemaine();
  }

  async function sauverSilencieux(lundi, plan) { try { await A().DB.enregistrerMenu(lundi, plan); } catch (e) { /* réessayé au prochain affichage */ } }
  async function sauver() {
    try {
      await A().DB.enregistrerMenu(sem.lundi, sem.plan);
      // un plat changé pour tout un jour de cuisine peut toucher la semaine voisine
      for (const [l, p] of Object.entries(sem.voisins || {})) if (p._modifie) { delete p._modifie; await A().DB.enregistrerMenu(l, p); }
    }
    catch (e) { A().toast(/menus_semaine/.test(e.message) ? "Relance installation.sql dans Supabase pour enregistrer tes menus." : "Erreur : " + e.message, 6000); }
  }

  function dessinerSemaine() {
    const { ecran, $, $$, esc, nb, ajouterJours, aujourdhui, dateFr } = A();
    const pr = prefs(), lundi = sem.lundi, plan = sem.plan, auj = aujourdhui();
    const entete = `<div class="segment" style="margin:4px 0 12px">
        <button data-decal="0" class="${sem.decal === 0 ? "actif" : ""}">Cette semaine</button>
        <button data-decal="1" class="${sem.decal === 1 ? "actif" : ""}">Semaine prochaine</button>
      </div>`;
    // placard jamais rempli (ou seulement les basiques) : le mode placard ne peut pas faire grand-chose
    const plRempli = [...placard()].some((id) => !BASIQUES.includes(id));
    const avertPlacard = plRempli ? "" : `<p class="alerte" style="margin:12px 0 0;font-size:.9375rem">Ton placard est vide dans l'appli : <a href="#placard">remplis « Mon placard »</a> pour que les menus partent de ce que tu as.</p>`;
    if (!plan) {
      ecran.innerHTML = `${entete}
        <div class="carte">
          <p style="margin-top:0">Semaine du <b>${dateFr(lundi, { day: "numeric", month: "long" })}</b> : aucun menu pour l'instant.</p>
          <p class="doux">L'appli choisit des recettes selon tes goûts, ton temps et tes calories. Tu pourras remplacer chaque repas. Pour cette semaine :</p>
          <button class="bouton" data-generer="courses" style="width:100%">${I("shopping-cart", 18)} Je refais des courses</button>
          <p class="doux" style="margin:4px 4px 12px;font-size:.8125rem">Menus variés, en utilisant d'abord ton placard, avec une liste de courses.</p>
          <button class="bouton secondaire" data-generer="placard" style="width:100%">${I("fridge", 18)} Je fais avec mon placard</button>
          <p class="doux" style="margin:4px 4px 0;font-size:.8125rem">Menus composés avec ce que tu as déjà : la liste de courses se réduit au strict minimum.</p>
          ${avertPlacard}
        </div>`;
    } else {
      const jours = [...Array(7)].map((_, i) => ajouterJours(lundi, i));
      const j = plan.jours[sem.jour] || {};
      const rep = repartition(pr), cibles = {};
      rep.repas.forEach((x) => (cibles[x.id] = x.kcal));
      let totalJour = 0;
      const plMaison = placard();
      const cartes = ORDRE.filter((t) => j[t]).map((t) => {
        const m = j[t];
        const titre = `<div class="ligne-sb" style="align-items:baseline;margin:0"><b>${NOMS_REPAS[t]}</b>`;
        if (m.dehors) { totalJour += cibles[t] || 0; return `<div class="carte">${titre}<span class="doux">≈ ${nb(cibles[t], 0)} kcal</span></div><p class="doux" style="margin:8px 0 0">Cantine ou restaurant : vise environ ${nb(cibles[t], 0)} kcal.</p></div>`; }
        if (m.aucun || !recette(m.r)) return `<div class="carte">${titre}<span></span></div><p class="doux" style="margin:8px 0 0">Aucune recette ne correspond à tes critères pour ce repas.</p></div>`;
        const r = plat(m, pr), v = nutriRepas(m), des = libDesserts(m);
        totalJour += v.kcal;
        const enGamelle = t === "dejeuner" && midi(pr, indexJour(sem.jour)) === "gamelle";
        const infos = [enGamelle ? "gamelle" : null,
          m.lot ? (m.lot === sem.jour ? "jour de cuisine" : `préparé ${jourCourt(m.lot)}`) : m.reste ? "reste du dîner d'hier" : r.temps > 2 ? `prêt en ${r.temps} min` : null,
          m.lot && aCongeler(sem.jour, m.lot) ? "boîte à congeler" : null,
          m.ss ? "sans féculent ce soir" : null,
          m.double ? `cuisiner pour 2 repas (demain midi${midi(pr, (indexJour(sem.jour) + 1) % 7) === "gamelle" ? ", en gamelle" : ""})` : null].filter(Boolean).join(" · ");
        const passe = sem.jour <= auj;
        const duPlacard = Object.keys(r.ing).filter((id) => !BASIQUES.includes(id)).map((id) => {
          if (plMaison.has(id)) return RC().INGREDIENTS[id][0];
          const e = plan.mode === "placard" && equivalent(id, plMaison);
          return e ? `${RC().INGREDIENTS[e][0]} (au lieu de ${RC().INGREDIENTS[id][0].toLowerCase()})` : null;
        }).filter(Boolean);
        return `<div class="carte" data-type="${t}">${titre}<span>${nb(v.kcal, 0)} kcal</span></div>
          <button class="lien-recette" data-voir="${t}">${esc(r.nom)}</button>
          ${des.length ? `<div class="desserts">${m.fruit ? `<button class="puce-btn petit" data-autre="fruit:${t}" title="Changer le fruit">${I("apple", 14)} ${esc(FRUITS[m.fruit][1])}</button>` : ""}${m.laitage ? `<button class="puce-btn petit" data-autre="laitage:${t}" title="Changer le laitage">${I("cheese", 14)} ${esc(LAITAGES[m.laitage][1])}</button>` : ""}</div>` : ""}
          ${duPlacard.length ? `<div class="doux" style="font-size:.8125rem">${I("fridge", 14)} Déjà au placard : ${esc(duPlacard.join(", "))}</div>` : ""}
          <div class="doux" style="font-size:.8125rem">${infos}${m.f !== 1 ? `${infos ? " · " : ""}portion ×${String(m.f).replace(".", ",")}` : ""}</div>
          <div class="ligne" style="margin-top:8px;gap:8px">
            <button class="puce-btn" data-rempl="${t}" ${m.verrou ? "disabled" : ""}>${I("refresh", 16)} Changer</button>
            <button class="puce-btn ${m.verrou ? "actif" : ""}" data-verrou="${t}">${I("lock", 16)} ${m.verrou ? "Gardé" : "Garder"}</button>
            ${passe ? m.mange ? `<button class="puce-btn actif" data-annuler="${t}" title="Annuler : retirer du journal">${I("check", 16)} Noté ${I("x", 14)}</button>` : `<button class="puce-btn" data-mange="${t}">${I("check", 16)} Mangé</button>` : ""}
          </div>
          ${boutonsNote(r.id, t)}
        </div>`;
      }).join("");
      const aRevoir = repasARevoir(plan, pr, auj);
      const bandeau = aRevoir.length ? `<div class="alerte" id="bandeau-gouts" style="margin-bottom:12px">
          <b>Tes goûts ont changé.</b> ${aRevoir.length} repas à venir ${aRevoir.length > 1 ? "contiennent" : "contient"} ce que tu n'aimes pas
          (${esc([...new Set(aRevoir.map((x) => x.pourquoi))].slice(0, 3).join(" ; "))}).
          <button class="bouton" id="maj-gouts" style="margin-top:8px">${I("refresh", 18)} Mettre à jour mes menus</button>
          <span class="doux" style="display:block;margin-top:8px;font-size:.8125rem">Seuls ces repas sont remplacés, le reste de la semaine ne bouge pas.</span>
        </div>` : "";
      const midisAChanger = midisARevoir(plan, pr, auj);
      const bandeauMidis = midisAChanger.length ? `<div class="alerte" id="bandeau-midis" style="margin-bottom:12px">
          <b>Tes midis ont changé.</b> ${midisAChanger.length} déjeuner${midisAChanger.length > 1 ? "s" : ""} à venir ne ${midisAChanger.length > 1 ? "correspondent" : "correspond"} plus à ce que tu as choisi (je cuisine, gamelle ou cantine).
          <button class="bouton" id="maj-midis" style="margin-top:8px">${I("refresh", 18)} Adapter mes midis</button>
          <span class="doux" style="display:block;margin-top:8px;font-size:.8125rem">Seuls ces déjeuners changent, le reste de la semaine ne bouge pas.</span>
        </div>` : "";
      // jour de cuisine : les plats à préparer aujourd'hui (pour ce soir et les jours suivants)
      const aCuisiner = batchOn(pr) ? [...new Set(repasDuLot(sem.jour).map((x) => x.m.r))].filter((id) => recette(id)) : [];
      const carteCuisine = aCuisiner.length ? `<div class="carte">
          <h3 class="titre-ico" style="margin-top:0">${I("chef-hat")} Jour de cuisine</h3>
          <p class="doux" style="margin-top:0">Prépare en grande quantité :</p>
          ${aCuisiner.map((id) => { const n = repasDuLot(sem.jour, id).length; return `<button class="lien-recette" data-lot="${id}" style="display:block;margin:8px 0">${esc(recette(id).nom)} <span class="doux">· ${n} repas</span></button>`; }).join("")}
          <p class="doux" style="margin-bottom:0">Touche un plat pour les quantités totales et le nombre de boîtes.</p>
        </div>` : "";
      const enPlacard = plan.mode === "placard";
      const carteMode = `<div class="carte" style="padding-bottom:12px">
          <div class="segment" style="margin:0">
            <button data-mode="courses" class="${enPlacard ? "" : "actif"}">Je refais des courses</button>
            <button data-mode="placard" class="${enPlacard ? "actif" : ""}">Avec mon placard</button>
          </div>
          <p class="doux" style="margin:8px 2px 0;font-size:.8125rem">${enPlacard
            ? `Menus faits avec ce que tu as à la maison. La <a href="#courses">liste de courses</a> ne garde que ce qui manque vraiment.`
            : `Menus variés qui utilisent d'abord ton placard, avec une <a href="#courses">liste de courses</a>.`}</p>
          ${enPlacard ? avertPlacard : ""}
        </div>`;
      ecran.innerHTML = `${entete}${carteMode}${bandeau}${bandeauMidis}
        <div class="jours-semaine">${jours.map((d, i) => `<button data-jour="${d}" class="${d === sem.jour ? "actif" : ""} ${d === auj ? "aujourdhui" : ""}"><span>${JOURS_C[i]}</span><b>${Number(d.slice(8))}</b></button>`).join("")}</div>
        <div class="ligne-sb" style="margin:12px 4px 8px"><h3 style="margin:0">${JOURS_L[jours.indexOf(sem.jour)]} ${dateFr(sem.jour, { day: "numeric", month: "short" })}</h3><span class="doux">${nb(totalJour, 0)} / ${nb(rep.total, 0)} kcal</span></div>
        ${carteCuisine}${cartes}
        <button class="bouton secondaire" id="regenerer">${I("arrows-shuffle", 18)} Refaire la semaine</button>
        <p class="doux" style="margin:4px 4px 12px">Les repas « gardés », déjà mangés ou passés ne bougent pas. Les quantités sont pour toi seul ; la liste de courses les multipliera par ${pr.personnes} personne${pr.personnes > 1 ? "s" : ""}.</p>
        <a class="menu-ligne carte" href="#menus" style="margin-bottom:12px"><span class="menu-icone" aria-hidden="true">${I("settings", 20)}</span><span style="flex:1"><b>Mes goûts et calories par repas</b><br><span class="doux">Modifier le questionnaire</span></span><span class="doux" aria-hidden="true">›</span></a>`;
    }
    $$("[data-decal]").forEach((b) => (b.onclick = () => { sem.decal = Number(b.dataset.decal); ecranSemaine(); }));
    $$("[data-jour]").forEach((b) => (b.onclick = () => { sem.jour = b.dataset.jour; dessinerSemaine(); }));
    const generer = async (ancien, mode) => {
      if (batchOn(pr)) sem.voisins = await voisinsDe(lundi);
      sem.plan = genererSemaine(lundi, pr, ancien ? { ...ancien, figer: A().aujourdhui() } : null, Math.floor(Math.random() * 1e9), undefined, sem.voisins, mode || ancien?.mode || "courses");
      await sauver(); dessinerSemaine();
    };
    $$("[data-generer]").forEach((b) => (b.onclick = () => generer(null, b.dataset.generer)));
    // changer de mode : on refait les repas à venir (gardés, mangés et passés ne bougent pas)
    $$("[data-mode]").forEach((b) => (b.onclick = async () => {
      if (b.dataset.mode === (sem.plan.mode || "courses")) return;
      await generer(sem.plan, b.dataset.mode);
      A().toast(b.dataset.mode === "placard" ? "Menus refaits avec ce que tu as au placard." : "Menus refaits : tu peux refaire des courses.", 4000);
    }));
    $("#regenerer") && ($("#regenerer").onclick = () => generer(sem.plan));
    $$("[data-voir]").forEach((b) => (b.onclick = () => { sem.detail = { date: sem.jour, type: b.dataset.voir }; ecranRecette(); }));
    $$("[data-lot]").forEach((b) => (b.onclick = () => { sem.detail = { lot: sem.jour, r: b.dataset.lot }; ecranRecette(); }));
    $$("[data-verrou]").forEach((b) => (b.onclick = async () => { const m = plan.jours[sem.jour][b.dataset.verrou]; m.verrou = !m.verrou; await sauver(); dessinerSemaine(); }));
    $$("[data-rempl]").forEach((b) => (b.onclick = async () => { remplacer(sem.jour, b.dataset.rempl); await sauver(); dessinerSemaine(); }));
    $$("[data-mange]").forEach((b) => (b.onclick = () => noterMange(sem.jour, b.dataset.mange)));
    $$("[data-annuler]").forEach((b) => (b.onclick = () => annulerMange(sem.jour, b.dataset.annuler)));
    $$("[data-note]").forEach((b) => (b.onclick = () => { const [n, t] = b.dataset.note.split(":"); noter(sem.jour, t, Number(n)); }));
    $("#maj-midis") && ($("#maj-midis").onclick = async () => {
      const n = adapterMidis(sem.plan, prefs(), A().aujourdhui());
      await sauver(); dessinerSemaine();
      A().toast(`${n} déjeuner${n > 1 ? "s" : ""} adapté${n > 1 ? "s" : ""}.`);
    });
    $("#maj-gouts") && ($("#maj-gouts").onclick = async () => {
      const n = mettreAJour(sem.plan, prefs(), A().aujourdhui());
      await sauver(); dessinerSemaine();
      A().toast(n ? `${n} repas remplacé${n > 1 ? "s" : ""}.` : "Rien à remplacer.");
    });
    // toucher le fruit ou le laitage : on en propose un autre
    $$("[data-autre]").forEach((b) => (b.onclick = async () => {
      const [cle, t] = b.dataset.autre.split(":"), m = plan.jours[sem.jour][t];
      if (m.mange) return;
      const ctx = { rnd: Math.random, desserts: {}, pl: placard(), placardSeul: plan.mode === "placard" };
      const nouveau = choisirDessert(cle === "fruit" ? FRUITS : LAITAGES, pr, ctx, m[cle]);
      if (!nouveau) return A().toast("Pas d'autre choix compatible.");
      m[cle] = nouveau;
      garnir(m, t, pr, ctx);
      await sauver(); dessinerSemaine();
    }));
  }

  // ---------------- J'aime / Je n'aime pas ----------------
  function boutonsNote(id, t) {
    const n = notes(prefs())[id] || 0;
    return `<div class="ligne note-plat" style="margin-top:8px;gap:8px">
      <button class="puce-btn petit ${n === 1 ? "actif" : ""}" data-note="1:${t}" aria-pressed="${n === 1}">${I("thumb-up", 14)} J'aime</button>
      <button class="puce-btn petit ${n === -1 ? "actif" : ""}" data-note="-1:${t}" aria-pressed="${n === -1}">${I("thumb-down", 14)} Je n'aime pas</button>
    </div>`;
  }
  // n = 1 (j'aime) ou -1 (je n'aime pas) ; toucher à nouveau le même bouton retire la note
  async function noter(date, type, n) {
    const { DB, etat, toast } = A();
    const pr = prefs(), m = sem.plan.jours[date][type], r = recette(m.r);
    if (!pr || !r) return;
    const nn = { ...notes(pr) };
    const retire = nn[r.id] === n;
    if (retire) delete nn[r.id]; else nn[r.id] = n;
    try { etat.profil = await DB.enregistrerProfil({ pref_repas: { ...pr, notes: nn } }); }
    catch (e) { return toast("Erreur : " + e.message, 5000); }
    if (retire) toast("Note retirée.");
    else if (n === 1) toast("Noté : ce plat te sera proposé plus souvent.");
    else {
      // pas aimé : on remplace tout de suite ce repas s'il est encore à venir
      const avenir = !m.mange && !m.verrou && date >= A().aujourdhui();
      if (avenir) { remplacer(date, type); await sauver(); }
      const nouv = recette(sem.plan.jours[date][type]?.r);
      toast(avenir && nouv && nouv.id !== r.id ? `Noté, on ne te le proposera plus. Remplacé par : ${nouv.nom}.` : "Noté : on ne te le proposera plus.", 5000);
    }
    sem.detail ? ecranRecette() : dessinerSemaine();
  }
  // repas à venir (pas mangés, pas gardés) qui contiennent ce que tu n'aimes pas ou qui ne sont plus permis
  function repasARevoir(plan, pr, depuis) {
    const l = [];
    for (const date of Object.keys(plan?.jours || {}).sort()) {
      if (date < depuis) continue;
      for (const t of ORDRE) {
        const m = plan.jours[date][t], r = m?.r && recette(m.r);
        if (!r || m.mange || m.verrou || m.dehors) continue;
        // un déjeuner « reste » suit son dîner : c'est le dîner qu'on remplace
        if (m.reste && date > depuis) continue;
        const t2 = etiquettes(r);
        if (interdit(r, pr, t2)) l.push({ date, type: t, pourquoi: "plus compatible avec ton alimentation" });
        else if (evite(r, pr, t2)) l.push({ date, type: t, pourquoi: pourquoiEvite(r, pr) });
      }
    }
    return l;
  }
  // déjeuners à venir qui ne collent plus au réglage du midi (cuisine / gamelle / cantine)
  function midisARevoir(plan, pr, depuis) {
    const l = [];
    for (const date of Object.keys(plan?.jours || {}).sort()) {
      const m = plan.jours[date].dejeuner;
      if (date < depuis || !m || m.mange || m.verrou) continue;
      const mode = midi(pr, indexJour(date)), r = m.r && recette(m.r);
      if (mode === "dehors" ? !m.dehors : m.dehors) l.push(date);
      else if (mode === "cuisine" && (m.reste || m.lot)) l.push(date);
      // cuisine en grande quantité : « Refaire la semaine » range les gamelles dans les jours de cuisine
      else if (batchOn(pr)) continue;
      else if (mode === "gamelle" && r && !r.gamelle) l.push(date);
      else if (mode === "gamelle" && r && !m.reste && pr.restes && resteDispo(plan, date, pr)) l.push(date);
    }
    return l;
  }
  // le dîner de la veille (pas encore mangé) peut-il remplir la gamelle ?
  function resteDispo(plan, date, pr) {
    if (batchOn(pr)) return false;
    const v = plan.jours[A().ajouterJours(date, -1)]?.diner, rv = v?.r && recette(v.r);
    return !!(pr.restes && rv && rv.reste && rv.gamelle && !v.mange);
  }
  function adapterMidis(plan, pr, depuis) {
    const { ajouterJours } = A();
    const dates = midisARevoir(plan, pr, depuis);
    const utilise = {};
    Object.values(plan.jours).forEach((j) => ORDRE.forEach((t) => { if (j[t]?.r) utilise[j[t].r] = (utilise[j[t].r] || 0) + 1; }));
    const ctx = contexte(pr, Math.random, utilise);
    for (const date of dates) {
      const m = plan.jours[date].dejeuner, mode = midi(pr, indexJour(date));
      const veille = plan.jours[ajouterJours(date, -1)]?.diner;
      if (m.reste && veille) delete veille.double;
      delete m.lot;
      if (mode === "dehors") { plan.jours[date].dejeuner = { dehors: true }; continue; }
      if (mode === "gamelle" && resteDispo(plan, date, pr)) {
        const rv = recette(veille.r);
        plan.jours[date].dejeuner = garnir(repasPour(rv, "dejeuner", pr, ctx.cibles.dejeuner, { reste: true, fruit: m.fruit, laitage: m.laitage }), "dejeuner", pr, ctx);
        veille.double = true;
        continue;
      }
      plan.jours[date].dejeuner = garnir({ ...choisirSimple("dejeuner", pr, utilise, date), fruit: m.fruit, laitage: m.laitage }, "dejeuner", pr, ctx);
    }
    return dates.length;
  }
  function mettreAJour(plan, pr, depuis) {
    let n = 0;
    const sautes = new Set();
    // on recalcule après chaque remplacement : un dîner changé peut changer le déjeuner du lendemain
    for (let i = 0; i < 60; i++) {
      const x = repasARevoir(plan, pr, depuis).find((y) => !sautes.has(y.date + y.type));
      if (!x) break;
      const avant = plan.jours[x.date][x.type].r;
      remplacer(x.date, x.type, true);
      const apres = plan.jours[x.date][x.type];
      if (apres.r !== avant) n++;
      // aucune autre recette possible pour ce repas : on le laisse
      if (apres.r === avant || !apres.r || evite(recette(apres.r), pr)) sautes.add(x.date + x.type);
    }
    return n;
  }

  // un plat préparé un jour de cuisine : on le change pour tous les repas de ce jour de cuisine
  function remplacerLot(date, type, silencieux) {
    const pr = prefs(), m = sem.plan.jours[date][type];
    const membres = repasDuLot(m.lot, m.r).filter((x) => !x.m.mange && !x.m.verrou && x.date >= A().aujourdhui());
    const autres = [...new Set(repasDuLot(m.lot).map((x) => x.m.r))];
    const utilise = {};
    Object.values(sem.plan.jours).forEach((j) => ORDRE.forEach((t) => { if (j[t]?.r) utilise[j[t].r] = (utilise[j[t].r] || 0) + 1; }));
    const ctx = contexte(pr, Math.random, utilise);
    dejaPrevu(ctx, sem.plan, date, type);
    const r = choisir("diner", pr, ctx, { lot: true, reste: true, sauf: autres, gamelle: membres.some((x) => x.type === "dejeuner"),
      soir: membres.some((x) => x.type === "diner"), tempsMax: Math.max(pr.temps_semaine || 30, pr.temps_weekend || 60) });
    if (!r) return silencieux || A().toast("Pas d'autre recette compatible.");
    for (const x of membres) {
      x.plan.jours[x.date][x.type] = garnir(repasPour(r, x.type, pr, ctx.cibles[x.type], { lot: m.lot, fruit: x.m.fruit, laitage: x.m.laitage }), x.type, pr, ctx);
      if (x.plan !== sem.plan) x.plan._modifie = true;
    }
    if (!silencieux && membres.length > 1) A().toast(`Changé pour les ${membres.length} repas de ce jour de cuisine.`);
  }

  function remplacer(date, type, silencieux) {
    const { ajouterJours } = A();
    const pr = prefs(), plan = sem.plan, m = plan.jours[date][type];
    if (m.lot && batchOn(pr) && recette(m.r)) return remplacerLot(date, type, silencieux);
    const utilise = {};
    Object.values(plan.jours).forEach((j) => ORDRE.forEach((t) => { if (j[t]?.r) utilise[j[t].r] = (utilise[j[t].r] || 0) + 1; }));
    const i = Object.keys(plan.jours).sort().indexOf(date), weekend = i >= 5;
    const ctx = contexte(pr, Math.random, utilise);
    dejaPrevu(ctx, plan, date, type);
    const demain = plan.jours[ajouterJours(date, 1)], dl = demain?.dejeuner;
    // le déjeuner du lendemain peut-il être les restes de ce dîner ?
    const gamelleDemain = i < 6 && midi(pr, i + 1) === "gamelle";
    const lienPossible = type === "diner" && pr.restes && gamelleDemain && dl && !dl.dehors && !dl.mange && !dl.verrou;
    const r = choisir(type, pr, ctx, { sauf: [m.r], tempsMax: weekend ? pr.temps_weekend : pr.temps_semaine,
      gamelle: (type === "dejeuner" && midi(pr, i) === "gamelle") || lienPossible, reste: lienPossible });
    if (!r) return silencieux || A().toast("Pas d'autre recette compatible.");
    const cible = repartition(pr).repas.find((x) => x.id === type).kcal;
    plan.jours[date][type] = garnir(repasPour(r, type, pr, cible, { fruit: m.fruit, laitage: m.laitage }), type, pr, ctx);
    if (lienPossible && r.reste && r.gamelle) {
      // le nouveau dîner se garde : on en cuisine pour 2, le lendemain midi mange les restes
      plan.jours[date].diner.double = true;
      demain.dejeuner = garnir(repasPour(r, "dejeuner", pr, ctx.cibles.dejeuner, { reste: true, fruit: dl.fruit, laitage: dl.laitage }), "dejeuner", pr, ctx);
      if (!silencieux && (!dl.reste || dl.r !== r.id)) A().toast("Cuisine-le en double : demain midi, les restes vont dans ta gamelle.");
    } else if (type === "diner" && dl?.reste && !dl.mange) {
      // il ne se garde pas : le lendemain midi a une autre recette
      demain.dejeuner = garnir({ ...choisirSimple("dejeuner", pr, utilise, ajouterJours(date, 1)), fruit: dl.fruit, laitage: dl.laitage }, "dejeuner", pr, ctx);
    }
    // un déjeuner « reste » remplacé : la veille n'est plus cuisinée en double
    if (type === "dejeuner" && m.reste) { const veille = plan.jours[ajouterJours(date, -1)]; if (veille?.diner) delete veille.diner.double; }
  }
  // le placard que prennent déjà les autres repas à venir (pas ceux mangés ou passés)
  function dejaPrevu(ctx, plan, date, type) {
    const auj = A().aujourdhui();
    for (const [d, j] of Object.entries(plan.jours)) {
      if (d < auj) continue;
      ORDRE.forEach((t) => { const m = j[t]; if (m?.r && !m.mange && !(d === date && t === type) && recette(m.r)) consommer(ctx, contenuRepas(m)); });
    }
  }
  function choisirSimple(type, pr, utilise, date) {
    const i = Object.keys(sem.plan.jours).sort().indexOf(date), weekend = i >= 5;
    const ctxS = contexte(pr, Math.random, utilise);
    dejaPrevu(ctxS, sem.plan, date, type);
    const r = choisir(type, pr, ctxS, { tempsMax: weekend ? pr.temps_weekend : pr.temps_semaine, gamelle: type === "dejeuner" && midi(pr, i) === "gamelle" });
    const cible = repartition(pr).repas.find((x) => x.id === type).kcal;
    return r ? repasPour(r, type, pr, cible) : { aucun: true };
  }

  async function noterMange(date, type, apres) {
    const { DB, toast } = A();
    const m = sem.plan.jours[date][type], r = plat(m), v = nutri(r, m.f);
    const c = (x) => Math.round((x / v.g) * 1000) / 10;   // pour 100 g
    const a1 = (x) => Math.round(x * 10) / 10;
    try {
      const ids = [];
      const e0 = await DB.ajouterEntree({
        date, repas: type, source: "recette", code: r.id, nom: r.nom, quantite_g: Math.round(v.g),
        kcal: Math.round(v.kcal), proteines: a1(v.proteines), glucides: a1(v.glucides), lipides: a1(v.lipides),
        kcal100: c(v.kcal), prot100: c(v.proteines), gluc100: c(v.glucides), lip100: c(v.lipides), portion_g: Math.round(v.g), portion_label: "1 portion",
      });
      if (e0?.id) ids.push(e0.id);
      // fruit et laitage : une ligne chacun dans le journal
      let total = v.kcal;
      for (const [id, l] of [[m.fruit, FRUITS], [m.laitage, LAITAGES]]) {
        if (!id || !l[id]) continue;
        const [g, lib] = l[id], x = nutriAliment(id, g), al = x.al;
        total += x.kcal;
        const e1 = await DB.ajouterEntree({
          date, repas: type, source: "ciqual", code: String(RC().INGREDIENTS[id][1]), nom: lib.replace(/^\d+ (part de )?/, "").replace(/ \(.*\)$/, "").replace(/^./, (ch) => ch.toUpperCase()), quantite_g: g,
          kcal: Math.round(x.kcal), proteines: a1(x.proteines), glucides: a1(x.glucides), lipides: a1(x.lipides),
          kcal100: al.kcal100 || 0, prot100: al.prot100 || 0, gluc100: al.gluc100 || 0, lip100: al.lip100 || 0, portion_g: g, portion_label: lib,
        });
        if (e1?.id) ids.push(e1.id);
      }
      m.mange = true;
      m.entrees = ids;   // pour pouvoir annuler
      await sauver();
      toast(`Ajouté au journal : ${Math.round(total)} kcal`);
      if (apres) return true;
      sem.detail ? ecranRecette() : dessinerSemaine();
    } catch (e) { toast("Erreur : " + e.message, 5000); return false; }
  }

  // Annule « J'ai mangé ça » : retire les lignes ajoutées au journal et remet le plat « à manger »
  async function annulerMange(date, type) {
    const { DB, toast } = A();
    const m = sem.plan?.jours?.[date]?.[type];
    if (!m?.mange) return;
    if (!confirm("Retirer ce repas du journal ? Le plat redeviendra « à manger ».")) return;
    try {
      let ids = m.entrees || [];
      if (!ids.length) {
        // repas noté avant cette version : on retrouve les lignes dans le journal du jour
        const { entrees } = await DB.journal(date);
        const codes = [m.fruit, m.laitage].filter((id) => id && RC().INGREDIENTS[id]).map((id) => String(RC().INGREDIENTS[id][1]));
        const duRepas = entrees.filter((e) => e.repas === type).reverse();   // les plus récentes d'abord
        const plat = duRepas.find((e) => e.source === "recette" && e.code === m.r);
        ids = plat ? [plat.id] : [];
        for (const c of codes) { const x = duRepas.find((e) => e.source === "ciqual" && String(e.code) === c && !ids.includes(e.id)); if (x) ids.push(x.id); }
      }
      for (const id of ids) await DB.supprimerEntree(id);
      m.mange = undefined; m.entrees = undefined;
      await sauver();
      toast(ids.length ? "Retiré du journal" : "Plat remis « à manger »");
      sem.detail ? ecranRecette() : dessinerSemaine();
    } catch (e) { toast("Erreur : " + e.message, 5000); }
  }

  // Le plat a été supprimé à la main dans le journal : il redevient « à manger »
  async function entreeRetiree(e) {
    try {
      if (!e || e.source !== "recette" || !dispo() || !prefs()) return;
      const plan = await chargerPlan(e.date);
      const m = plan?.jours?.[e.date]?.[e.repas];
      if (!m?.mange || m.r !== e.code) return;
      m.mange = undefined; m.entrees = undefined;
      await sauverSilencieux(sem.lundi, plan);
    } catch (err) { /* sans gravité */ }
  }

  // Quantité lisible : 2 œufs, 200 ml, 150 g
  function quantite(id, g) {
    const u = RC().INGREDIENTS[id][5] || "";
    if (u.startsWith("piece:")) {
      const n = Math.max(0.5, Math.round((g / Number(u.slice(6))) * 2) / 2);
      return String(n).replace(".", ",") + (n > 1 ? " (≈ " + Math.round(g / 5) * 5 + " g)" : "");
    }
    const v = g >= 20 ? Math.round(g / 5) * 5 : Math.max(1, Math.round(g));
    return v + (u === "ml" ? " ml" : " g");
  }

  // ingrédients de plusieurs repas cuisinés ensemble (chacun dans sa version : avec ou sans féculent)
  function totalCuisine(liste, k = 1) {
    const out = {};
    for (const m of liste) { const r = plat(m); if (r) for (const [id, g] of Object.entries(r.ing)) out[id] = (out[id] || 0) + g * m.f * k; }
    return out;
  }
  const nomsFeculents = (r) => [...new Set(Object.keys(r.ing).filter(estFeculent).map((id) => RC().INGREDIENTS[id][0].toLowerCase().replace(/ \(.*\)$/, "")))];
  // « Ce soir sans riz : + 150 g de courgettes »
  function noteSansFeculent(m) {
    const r = plat(m);
    if (!r?.ss) return "";
    const plus = Object.entries(r.ajout).map(([id, g]) => `${quantite(id, g * m.f)} de ${RC().INGREDIENTS[id][0].toLowerCase()}`).join(" et ");
    return `<div class="alerte">${I("moon", 16)} <b>Ce soir, sans ${A().esc(nomsFeculents(recette(m.r)).join(", "))}</b> (perte de poids)${plus ? ` : à la place, ${A().esc(plus)} en plus` : ""}. Saute l'étape de cuisson du féculent.</div>`;
  }

  // Un jour de cuisine : un plat préparé pour plusieurs repas
  function ecranCuisineLot() {
    const { ecran, $, esc, dateFr } = A();
    const pr = prefs(), { lot, r: rid } = sem.detail, r = recette(rid);
    const repas = repasDuLot(lot, rid);
    if (!r || !repas.length) { sem.detail = null; return dessinerSemaine(); }
    const k = pr.personnes || 1;
    const total = totalCuisine(repas.map((x) => x.m), k);
    const avecF = repas.filter((x) => !x.m.ss), sansF = repas.filter((x) => x.m.ss);
    const fec = Object.keys(total).filter(estFeculent);
    const congeler = repas.filter((x) => aCongeler(x.date, lot));
    const ligne = (x) => `<div class="ligne-sb" style="margin:4px 0"><span>${esc(dateFr(x.date, { weekday: "short", day: "numeric" }))} · ${x.type === "diner" ? (x.date === lot ? "ce soir" : "dîner") : "gamelle du midi"}</span>
        <span class="doux">${x.m.ss ? "sans féculent" : fec.length ? "avec " + esc(nomsFeculents(r).join(", ")) : ""}${aCongeler(x.date, lot) ? " · à congeler" : ""}${x.m.mange ? " · mangé" : ""}</span></div>`;
    ecran.innerHTML = `<div class="ligne" style="margin:8px 0 4px"><button class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" id="retour" style="flex:none">‹ Ma semaine</button><span></span></div>
      <h2 style="margin-bottom:4px">${esc(r.nom)}</h2>
      <p class="doux" style="margin:0 4px 12px">Cuisine en grande quantité · ${esc(dateFr(lot, { weekday: "long", day: "numeric", month: "long" }))} · ${repas.length} repas${k > 1 ? ` × ${k} personnes` : ""} · ${r.temps} min</p>
      <div class="carte"><h3 style="margin-top:0">Les boîtes à remplir (${repas.length})</h3>${repas.map(ligne).join("")}</div>
      <div class="carte">
        <h3 style="margin-top:0">Ingrédients pour ${repas.length} repas${k > 1 ? ` × ${k}` : ""}</h3>
        ${Object.entries(total).map(([id, g]) => `<div class="ligne-sb" style="margin:4px 0"><span>${esc(RC().INGREDIENTS[id][0])}${estFeculent(id) && sansF.length ? ` <span class="doux">(midis seulement)</span>` : ""}</span><b>${quantite(id, g)}</b></div>`).join("")}
        ${fec.length && sansF.length && avecF.length ? `<p class="doux" style="margin-bottom:0">Cuis le féculent à part et mets-le seulement dans les ${avecF.length} boîte${avecF.length > 1 ? "s" : ""} du midi. Les ${sansF.length} dîner${sansF.length > 1 ? "s" : ""} n'en ont pas (perte de poids) : ils ont plus de légumes, déjà comptés ci-dessus.</p>` : ""}
        ${fec.length && sansF.length && !avecF.length ? `<p class="doux" style="margin-bottom:0">Tous ces repas sont des dîners : pas de féculent, plus de légumes (déjà comptés ci-dessus).</p>` : ""}
      </div>
      <div class="carte"><h3 style="margin-top:0">Préparation</h3><ol class="etapes">${r.etapes.split("|").map((e) => `<li>${esc(e)}</li>`).join("")}</ol>
        <p class="doux" style="margin-bottom:0">Les temps de cuisson changent peu avec la quantité, mais prends une plus grande cocotte ou deux plats.</p></div>
      <div class="carte"><h3 style="margin-top:0">Conservation</h3>
        <p style="margin-top:0">Répartis en boîtes hermétiques, une par repas, dès que c'est tiède, et mets-les au frigo dans les 2 heures.</p>
        <p class="doux" style="margin-bottom:0">${congeler.length ? `${congeler.length} boîte${congeler.length > 1 ? "s" : ""} (repas à plus de ${CONSERVATION} jours) à <b>congeler</b> tout de suite, et à passer au frigo la veille pour décongeler.` : `Tout se mange dans les ${CONSERVATION} jours : le frigo suffit.`}</p></div>`;
    $("#retour").onclick = () => { sem.detail = null; dessinerSemaine(); window.scrollTo(0, 0); };
    window.scrollTo(0, 0);
  }

  function ecranRecette() {
    const { ecran, $, esc, nb, aujourdhui, ajouterJours } = A();
    if (sem.detail.lot) return ecranCuisineLot();
    const { date, type } = sem.detail, m = sem.plan.jours[date][type], r = plat(m);
    const v = nutriRepas(m), des = libDesserts(m);
    // dîner cuisiné en double : quantités pour les 2 repas (le midi garde son féculent)
    const demain = sem.plan.jours[ajouterJours(date, 1)]?.dejeuner;
    const groupe = m.reste || (m.lot && m.lot !== date) ? [] : m.double && demain?.reste ? [m, demain] : [m];
    const ingCuisine = groupe.length ? totalCuisine(groupe) : totalCuisine([m]);
    const fCuisine = groupe.length > 1 ? 2 : 0;
    const t = [...etiquettes(r)].filter((x) => ALLERGIES.some(([k]) => k === x)).map((x) => libelle(ALLERGIES, x));
    ecran.innerHTML = `<div class="ligne" style="margin:8px 0 4px"><button class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" id="retour" style="flex:none">‹ Ma semaine</button><span></span></div>
      <h2 style="margin-bottom:4px">${esc(r.nom)}</h2>
      <p class="doux" style="margin:0 4px 12px">${NOMS_REPAS[type]} · ${r.temps} min · ${NOM_NIVEAU[r.niveau]}${t.length ? " · contient : " + t.join(", ") : ""}</p>
      <div class="carte">
        <div class="ligne" style="justify-content:space-around;text-align:center">
          <div><b>${nb(v.kcal, 0)}</b><div class="doux">kcal</div></div>
          <div><b>${nb(v.proteines, 0)} g</b><div class="doux">protéines</div></div>
          <div><b>${nb(v.glucides, 0)} g</b><div class="doux">glucides</div></div>
          <div><b>${nb(v.lipides, 0)} g</b><div class="doux">lipides</div></div>
        </div>
      </div>
      ${des.length ? `<div class="carte"><h3 style="margin-top:0">En fin de repas</h3>
        ${[[m.fruit, FRUITS], [m.laitage, LAITAGES]].filter(([id, l]) => id && l[id]).map(([id, l]) => `<div class="ligne-sb" style="margin:4px 0"><span>${esc(l[id][1])}</span><b>${nb(nutriAliment(id, l[id][0]).kcal, 0)} kcal</b></div>`).join("")}
        <p class="doux" style="margin-bottom:0">Compris dans les calories ci-dessus : la portion du plat est ajustée en conséquence.</p></div>` : ""}
      ${m.reste ? `<div class="alerte">C'est le reste du dîner d'hier : rien à cuisiner, la portion ci-dessous est à réchauffer.</div>` : ""}
      ${m.lot ? `<div class="alerte">${m.lot === date ? `<b>Jour de cuisine.</b> Ce plat se prépare en grande quantité aujourd'hui, pour ${repasDuLot(m.lot, m.r).length} repas.` : `Préparé ${esc(jourCourt(m.lot))} : rien à cuisiner, réchauffe ta boîte.${aCongeler(date, m.lot) ? " Elle était au congélateur : passe-la au frigo la veille." : ""}`}
        <button class="bouton petit" id="voir-lot" style="margin-top:8px">${I("chef-hat", 16)} Quantités pour tout le jour de cuisine</button></div>` : ""}
      ${noteSansFeculent(m)}
      <div class="carte">
        <h3 style="margin-top:0">Ingrédients ${fCuisine ? "pour 2 repas (ce soir + demain midi)" : "pour 1 portion"}</h3>
        ${Object.entries(ingCuisine).map(([id, g]) => `<div class="ligne-sb" style="margin:4px 0"><span>${esc(RC().INGREDIENTS[id][0])}${fCuisine && m.ss && estFeculent(id) ? ` <span class="doux">(demain midi seulement)</span>` : ""}</span><b>${quantite(id, g)}</b></div>`).join("")}
        ${fCuisine ? `<p class="doux" style="margin-bottom:0">Mets de côté environ ${Math.round((m.f / (m.f + demain.f)) * 100)} % pour ce soir, le reste en boîte pour demain midi.${m.ss ? " Le féculent est seulement pour la boîte de demain." : ""}</p>` : ""}
      </div>
      ${m.reste || (m.lot && m.lot !== date) ? "" : `<div class="carte"><h3 style="margin-top:0">Préparation</h3><ol class="etapes">${r.etapes.split("|").map((e) => `<li>${esc(e)}</li>`).join("")}</ol></div>`}
      <div class="carte"><h3 style="margin-top:0">Ce plat te plaît ?</h3>${boutonsNote(r.id, type).replace('style="margin-top:8px;gap:8px"', 'style="gap:8px"')}
        <p class="doux" style="margin-bottom:0">Les plats aimés reviennent plus souvent. Ceux que tu n'aimes pas ne sont plus proposés.</p></div>
      ${date <= aujourdhui() ? m.mange ? `<p class="doux" style="margin:0 4px 8px">${I("check", 16)} Déjà noté dans le journal.</p><button class="bouton secondaire" id="annuler-mange">${I("arrow-back-up", 18)} Annuler (je ne l'ai pas mangé)</button>` : `<button class="bouton" id="mange">${I("check", 18)} J'ai mangé ça (ajouter au journal)</button>` : ""}
      <p class="doux" style="margin:8px 4px">Calories calculées avec la table Ciqual de l'Anses, pour des quantités crues.</p>`;
    $("#retour").onclick = () => { sem.detail = null; dessinerSemaine(); window.scrollTo(0, 0); };
    $("#mange") && ($("#mange").onclick = () => noterMange(date, type));
    $("#voir-lot") && ($("#voir-lot").onclick = () => { sem.detail = { lot: m.lot, r: m.r, depuis: { date, type } }; ecranRecette(); });
    $("#annuler-mange") && ($("#annuler-mange").onclick = () => annulerMange(date, type));
    A().$$("[data-note]").forEach((b) => (b.onclick = () => noter(date, type, Number(b.dataset.note.split(":")[0]))));
    window.scrollTo(0, 0);
  }

  // ---------------- Pour l'écran Aujourd'hui et le bouton + ----------------
  // Charge (si besoin) le menu de la semaine qui contient cette date
  async function chargerPlan(date) {
    const { DB, lundiDe, aujourdhui, ajouterJours } = A();
    const lundi = lundiDe(date);
    if (sem.lundi !== lundi || !sem.plan) {
      const plan = await DB.lireMenu(lundi);
      sem.lundi = lundi; sem.plan = plan; sem.jour = date; sem.detail = null; sem.voisins = {};
      if (plan && prefs()) { await chargerCiqual(); if (garnirPlan(plan, prefs(), aujourdhui())) await sauverSilencieux(lundi, plan); }
      sem.decal = Math.round((new Date(lundi + "T12:00:00") - new Date(lundiDe(aujourdhui()) + "T12:00:00")) / (7 * 864e5));
    }
    await chargerCiqual();
    return sem.plan;
  }
  // Repas prévus ce jour-là : [{ type, nom, kcal, mange, reste, double, dehors, aucun, gamelle }]
  async function repasDuJour(date) {
    if (!dispo() || !prefs()) return null;
    const plan = await chargerPlan(date);
    const j = plan?.jours?.[date];
    if (!j) return null;
    const pr = prefs(), cibles = {};
    repartition(pr).repas.forEach((x) => (cibles[x.id] = x.kcal));
    const gamelle = midi(pr, indexJour(date)) === "gamelle";
    return ORDRE.filter((t) => j[t]).map((t) => {
      const m = j[t], r = !m.dehors && !m.aucun ? plat(m, pr) : null;
      const note = [m.lot ? (m.lot === date ? "jour de cuisine en grande quantité" : `préparé ${jourCourt(m.lot)}${aCongeler(date, m.lot) ? " (congelé)" : ""}`) : null, m.ss ? "sans féculent" : null].filter(Boolean).join(" · ");
      return { type: t, note, nom: r ? r.nom : NOMS_REPAS[t], desserts: r ? libDesserts(m) : [], kcal: r ? Math.round(nutriRepas(m).kcal) : cibles[t] || 0, mange: !!m.mange, reste: !!m.reste, double: !!m.double, dehors: !!m.dehors, aucun: !r && !m.dehors, gamelle: t === "dejeuner" && gamelle && !m.dehors };
    });
  }
  async function noterDepuis(date, type) {
    await chargerPlan(date);
    if (!sem.plan?.jours?.[date]?.[type]) return false;
    return noterMange(date, type, true);
  }
  async function voirRecette(date, type) {
    await chargerPlan(date);
    sem.jour = date; sem.detail = { date, type };
    if (location.hash === "#menus-semaine") ecranSemaine(); else location.hash = "#menus-semaine";
  }

  window.EcranMenus = { equivalent, voisinsDe, placardInfos, placardAEnregistrer, contenuRepas, garnirPlan, sauverSilencieux, decouper, placard, cout, recette, quantite, BASIQUES, ORDRE, repasDuJour, noterDepuis, voirRecette, entreeRetiree, aDesPreferences: () => dispo() && !!prefs(), afficher, questionnaire, resume, repartition, PARTS, ecranSemaine, genererSemaine, nutri, chargerCiqual, etiquettes, interdit };
})();

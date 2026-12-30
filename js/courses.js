// =====================================================================
//  MANGER › COURSES : liste de courses de la semaine et placard
//  - Liste : ingrédients des menus (à partir d'aujourd'hui), × nombre de
//    personnes, moins ce qui est au placard, rangés par rayon, avec un
//    prix estimé (prix moyens de js/recettes.js) comparé au budget.
//  - Placard : ce que tu as déjà à la maison (profils.placard).
// =====================================================================

(function () {
  const A = () => window.AppAPI;
  const M = () => window.EcranMenus;
  const RC = () => window.RECETTES;
  const T = () => window.EcranTickets;
  const S = () => window.EcranScanPlacard;
  const RAYONS = [
    ["fruits_legumes", "Fruits et légumes", "apple"],
    ["boulangerie", "Boulangerie", "bread"],
    ["boucherie", "Boucherie", "meat"],
    ["poissonnerie", "Poissonnerie", "fish"],
    ["cremerie", "Crèmerie et frais", "cheese"],
    ["epicerie", "Épicerie", "basket"],
    ["surgeles", "Surgelés", "snowflake"],
  ];
  // rayons qui se gardent : passent au placard une fois achetés
  const SE_GARDE = ["epicerie", "surgeles"];
  const euros = (v) => (v || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
  const vue = { decal: 0, lundi: null, plan: null };
  const LIBRE = "libre:";
  // « libre:epicerie:Chips » → { rayon: "epicerie", nom: "Chips" } ; « libre:Chips » → rayon « autres »
  function lireLibre(k) {
    const reste = k.slice(LIBRE.length), i = reste.indexOf(":"), r = i > 0 ? reste.slice(0, i) : "";
    return RAYONS.some(([id]) => id === r) || r === "autres" ? { k, rayon: r, nom: reste.slice(i + 1) } : { k, rayon: "autres", nom: reste };
  }
  const normer = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/g, "oe").trim();
  const placardDispo = () => A().DB.modeDemo || (A().etat.profil && "placard" in A().etat.profil);

  // ---------------- Calcul de la liste ----------------
  // sub(id) : produit qu'on prend vraiment (semaine placard : un équivalent déjà à la maison)
  function besoins(plan, depuis, personnes, sub = (id) => id) {
    const total = {}, recettes = {};
    for (const [date, j] of Object.entries(plan.jours)) {
      if (date < depuis) continue;
      for (const t of M().ORDRE) {
        const m = j[t];
        if (!m || !m.r || m.mange) continue;
        const r = M().recette(m.r);
        if (!r) continue;
        for (const [id0, g] of Object.entries(M().contenuRepas(m))) {
          const id = sub(id0);
          total[id] = (total[id] || 0) + g * personnes;
          (recettes[id] ||= new Set()).add(id === m.fruit || id === m.laitage ? "fin de repas" : r.nom);
        }
      }
    }
    return Object.entries(total).map(([id, g]) => article(id, g, [...recettes[id]]));
  }
  function article(id, g, recettes) {
    const [nom, , rayon, prix, , unite] = RC().INGREDIENTS[id];
    // conditionnement vendu (boîte, paquet…) : prix de ce qu'on achète vraiment
    const c = window.CONDITIONNEMENTS?.acheter(id, g) || null;
    return { id, nom, rayon, g, prix: c ? c.prix : (g / 1000) * prix, unite: unite || "", c, recettes };
  }

  // ---------------- Quantités du placard ----------------
  // { q, u } avec u = "g", "ml" ou "pc" (pièces)
  // poids d'une pièce d'un ingrédient (œuf, yaourt, pomme…), ou null
  function poidsPiece(id) {
    const unite = RC().INGREDIENTS[id]?.[5] || "";
    if (unite.startsWith("piece:")) return Number(unite.slice(6));
    const f = window.CONDITIONNEMENTS?.formats(id)?.[0];
    return f ? f.q : null;
  }
  // quantité en grammes (ou ml), pour comparer aux besoins des menus ; null si inconnue
  function enBase(v, id) {
    if (!v || !(v.q > 0)) return null;
    if (v.u !== "pc") return v.q;
    const p = id && RC().INGREDIENTS[id] ? poidsPiece(id) : null;
    return p ? v.q * p : null;
  }
  const nbFr = (x) => (Math.round(x * 100) / 100).toLocaleString("fr-FR");
  function texteQte(v, id) {
    if (!v || !(v.q > 0)) return "";
    if (v.u === "pc") {
      if (id === "oeufs") return nbFr(v.q) + (v.q > 1 ? " œufs" : " œuf");
      return nbFr(v.q) + (v.q > 1 ? " pièces" : " pièce");
    }
    if (v.q >= 1000) return nbFr(v.q / 1000) + (v.u === "ml" ? " L" : " kg");
    return nbFr(v.q) + (v.u === "ml" ? " ml" : " g");
  }
  const qteDe = (id) => M().placardInfos().qte[id] || null;
  // Quantité à acheter : en emballages vendus (« 2 boîtes de 400 g »), sinon au poids arrondi
  function aAcheter(x) {
    if (x.c) return x.c.texte;
    if (x.unite.startsWith("piece:")) { const n = Math.ceil(x.g / Number(x.unite.slice(6)) - 0.15); return Math.max(1, n) + (x.id === "oeufs" ? " œuf" + (n > 1 ? "s" : "") : ""); }
    return poids(x.g, x.unite === "ml");
  }
  function poids(g, liquide) {
    if (g >= 1000) return (Math.ceil(g / 100) / 10).toLocaleString("fr-FR") + (liquide ? " L" : " kg");
    const v = g >= 100 ? Math.ceil(g / 50) * 50 : g >= 20 ? Math.ceil(g / 10) * 10 : Math.max(1, Math.ceil(g));
    return v + (liquide ? " ml" : " g");
  }
  // ce qui restera de l'emballage entamé (rien pour les fruits et légumes à la pièce)
  function resteTxt(x) {
    const c = x.c;
    if (!c || c.vrac || c.reste < Math.max(0.15 * c.q, 5)) return "";
    if (x.unite.startsWith("piece:")) {
      const n = Math.round(c.reste / Number(x.unite.slice(6)));
      return n ? `il en restera ${n}` : "";
    }
    const liquide = x.unite === "ml", r = c.reste;
    const v = r >= 1000 ? (Math.round(r / 100) / 10).toLocaleString("fr-FR") + (liquide ? " L" : " kg") : r >= 50 ? Math.round(r / 10) * 10 + (liquide ? " ml" : " g") : Math.round(r) + (liquide ? " ml" : " g");
    return `il en restera ≈ ${v}`;
  }

  async function chargerPlan() {
    const { DB, aujourdhui, lundiDe, ajouterJours } = A();
    const lundi = ajouterJours(lundiDe(aujourdhui()), vue.decal * 7);
    vue.lundi = lundi;
    try { vue.plan = await DB.lireMenu(lundi); } catch (e) { vue.plan = null; }
    // semaine d'avant la version « fruit et laitage » : on la complète
    const pr = A().etat.profil?.pref_repas;
    if (vue.plan && pr && M().garnirPlan(vue.plan, pr, aujourdhui())) await M().sauverSilencieux(lundi, vue.plan);
  }
  async function sauverPlan() {
    try { await A().DB.enregistrerMenu(vue.lundi, vue.plan); } catch (e) { A().toast("Erreur : " + e.message, 5000); }
  }
  async function sauverPlacard(liste, infos) {
    const { DB, etat, toast } = A();
    try { etat.profil = await DB.enregistrerProfil({ placard: M().placardAEnregistrer(liste, infos) }); }
    catch (e) { toast(/placard/.test(e.message) ? "Relance installation.sql dans Supabase pour enregistrer ton placard." : "Erreur : " + e.message, 6000); }
  }

  // Liste et placard sont maintenant deux sous-onglets de Manger (barre du haut)
  const segment = () => "";

  // ---------------- Écran Liste ----------------
  // ancre : sélecteur d'un élément à garder au même endroit de l'écran quand on redessine
  // (ex. le rayon de l'article qu'on vient de cocher), pour ne pas remonter en haut
  async function afficher(ancre) {
    const { ecran, $, $$, esc, nb, aujourdhui, ajouterJours, dateFr } = A();
    const redessin = !!ecran.querySelector("[data-liste-courses]");
    const elAncre = redessin && ancre ? ecran.querySelector(ancre) : null;
    const retiresOuvert = !!ecran.querySelector("details.retires-liste[open]");
    const yAvant = window.scrollY, hautAncre = elAncre ? elAncre.getBoundingClientRect().top : null;
    const garderPlace = () => {
      if (!redessin) return;
      const el = ancre ? ecran.querySelector(ancre) : null;
      window.scrollTo(0, el && hautAncre !== null ? window.scrollY + el.getBoundingClientRect().top - hautAncre : yAvant);
    };
    const pr = M().aDesPreferences() ? A().etat.profil.pref_repas : null;
    if (!pr) {
      ecran.innerHTML = `${segment("liste")}<div class="carte"><p style="margin-top:0">La liste de courses se fait à partir de tes menus. Commence par le questionnaire de goûts.</p><a class="bouton" href="#menus-questionnaire">Répondre au questionnaire</a></div>`;
      return;
    }
    // redessin (article coché, retiré…) : on garde l'écran affiché pendant le calcul
    if (!redessin) ecran.innerHTML = `${segment("liste")}<p class="doux" style="margin:20px 4px">Chargement…</p>`;
    await M().chargerCiqual();
    await chargerPlan();
    const auj = aujourdhui(), plan = vue.plan;
    const depuis = vue.decal === 0 ? auj : vue.lundi;
    const choixSemaine = `<div class="segment" style="margin-bottom:12px">
        <button data-decal="0" class="${vue.decal === 0 ? "actif" : ""}">Cette semaine</button>
        <button data-decal="1" class="${vue.decal === 1 ? "actif" : ""}">Semaine prochaine</button>
      </div>`;
    if (!plan) {
      ecran.innerHTML = `${segment("liste")}${choixSemaine}
        <div class="carte"><p style="margin-top:0">Pas encore de menus pour la semaine du <b>${dateFr(vue.lundi, { day: "numeric", month: "long" })}</b>.</p>
        <a class="bouton" href="#menus-semaine">${I("calendar-week", 18)} Préparer mes menus</a></div>`;
      brancherSemaine();
      return;
    }
    const pl = M().placard(), coches = new Set(plan.coches || []), retires = new Set(plan.retires || []);
    // au placard avec une quantité : on n'achète que ce qui manque
    const infos = M().placardInfos();
    const sub = plan.mode === "placard" ? (id) => (pl.has(id) ? id : M().equivalent(id, pl) || id) : undefined;
    const tout = besoins(plan, depuis, pr.personnes || 1, sub).map((x) => {
      if (!pl.has(x.id)) return x;
      const dispo = enBase(infos.qte[x.id], x.id);
      x.aDeja = texteQte(infos.qte[x.id], x.id);
      if (dispo === null || dispo >= x.g * 0.97) return x;
      return { ...article(x.id, x.g - dispo, x.recettes), aDeja: x.aDeja, manque: true };
    });
    const auPlacard = (x) => pl.has(x.id) && !x.manque;
    const aAcheterL = tout.filter((x) => !auPlacard(x) && !retires.has(x.id)), maison = tout.filter(auPlacard);
    const retiresL = tout.filter((x) => !auPlacard(x) && retires.has(x.id));
    const total = aAcheterL.reduce((s, x) => s + x.prix, 0);
    const reste = aAcheterL.filter((x) => !coches.has(x.id)).reduce((s, x) => s + x.prix, 0);
    // part du total qui reste en réserve : le bout d'emballage d'épicerie / surgelés non utilisé cette semaine
    const reserves = aAcheterL.filter((x) => x.c && SE_GARDE.includes(x.rayon)).reduce((s, x) => s + (x.c.reste / (x.c.n * x.c.q)) * x.prix, 0);
    // budget : à partir d'aujourd'hui, on compare à la part de budget des jours restants
    const jours = Object.keys(plan.jours).filter((d) => d >= depuis).length;
    const budget = pr.budget ? (pr.budget * jours) / 7 : null;
    const pc = budget ? Math.min(100, (total / budget) * 100) : 0;
    const depasse = budget && total > budget;
    const chers = [...aAcheterL].sort((a, b) => b.prix - a.prix).slice(0, 3);
    const depense = await T().depensesSemaine(vue.lundi);

    const ligne = (x) => `<label class="article ${coches.has(x.id) ? "coche" : ""}">
        <input type="checkbox" data-art="${x.id}" ${coches.has(x.id) ? "checked" : ""}>
        <span class="article-nom">${esc(x.nom)}<span class="doux">${esc(x.recettes.slice(0, 2).join(", "))}${x.recettes.length > 2 ? ` +${x.recettes.length - 2}` : ""}</span>${x.manque ? `<span class="doux article-reste">tu en as déjà ${esc(x.aDeja)} au placard</span>` : ""}${resteTxt(x) ? `<span class="doux article-reste">${resteTxt(x)}</span>` : ""}</span>
        <span class="article-qte"><b>${aAcheter(x)}</b><span class="doux">≈ ${euros(x.prix)}</span></span>
        <button type="button" class="article-suppr" data-retirer="${x.id}" aria-label="Retirer ${esc(x.nom)} de la liste">${I("x", 18)}</button>
      </label>`;
    const rayons = RAYONS.map(([id, nom]) => {
      const l = aAcheterL.filter((x) => x.rayon === id).sort((a, b) => (coches.has(a.id) - coches.has(b.id)) || a.nom.localeCompare(b.nom));
      return l.length ? `<div class="carte rayon" data-rayon-liste="${id}"><h3>${nom}</h3>${l.map(ligne).join("")}</div>` : "";
    }).join("");

    const enPlacard = plan.mode === "placard";
    ecran.innerHTML = `${segment("liste")}<div data-liste-courses hidden></div>${choixSemaine}
      ${enPlacard ? `<div class="alerte" style="margin-bottom:12px">${I("fridge", 16)} <b>Semaine avec ton placard.</b> Les menus utilisent ce que tu as déjà ; il ne reste ici que le strict minimum à acheter${aAcheterL.length ? ` (${aAcheterL.length} article${aAcheterL.length > 1 ? "s" : ""})` : ""}. <a href="#menus-semaine">Changer dans Semaine</a></div>` : ""}
      <div class="carte">
        <div class="ligne-sb"><span>${vue.decal === 0 ? `Du ${dateFr(depuis, { weekday: "long", day: "numeric" })} à dimanche` : `Semaine du ${dateFr(vue.lundi, { day: "numeric", month: "long" })}`} · ${pr.personnes} pers.</span><b>${euros(total)}</b></div>
        ${budget ? `<div class="barre-budget ${depasse ? "depasse" : ""}"><div style="width:${pc}%"></div></div>
          <div class="ligne-sb doux" style="font-size:.8125rem"><span>${depasse ? `${euros(total - budget)} au-dessus du budget` : `Reste ${euros(budget - total)} sur le budget`}</span><span>budget ${euros(budget)}${jours < 7 ? ` (${jours} j)` : ""}</span></div>` : `<p class="doux" style="margin:8px 0 0">Pas de budget fixé (questionnaire de goûts).</p>`}
        ${reserves >= 1 ? `<p class="doux" style="margin:8px 0 0">Dont ≈ ${euros(reserves)} de réserves : le reste des paquets et boîtes d'épicerie et de surgelés, qui ira au placard pour les semaines suivantes.</p>` : ""}
        ${depense ? `<p style="margin:8px 0 0">${I("receipt", 16)} Tickets de la semaine : <b>${euros(depense)}</b>${pr.budget ? ` sur ${euros(pr.budget)} de budget` : ""}</p>` : ""}
        ${coches.size ? `<p class="doux" style="margin:8px 0 0">Déjà dans le chariot : ${euros(total - reste)} · reste ${euros(reste)}</p>` : ""}
      </div>
      ${depasse ? `<div class="alerte">Les plus chers : ${chers.map((x) => `<b>${esc(x.nom.toLowerCase())}</b> (${euros(x.prix)})`).join(", ")}.
        <button class="bouton petit" id="moins-cher" style="margin-top:8px;display:block">Proposer des repas moins chers</button></div>` : ""}
      ${aAcheterL.length ? rayons : `<div class="carte"><p style="margin:0">Tout est déjà au placard ou mangé. Rien à acheter.</p></div>`}
      ${retiresL.length ? `<details class="carte retires-liste" ${retiresOuvert ? "open" : ""}><summary><b>Retirés de la liste (${retiresL.length})</b> <span class="doux">pour cette semaine</span></summary>
        ${retiresL.map((x) => `<div class="ligne-sb" style="margin:8px 0;align-items:center"><span>${esc(x.nom)} <span class="doux">${aAcheter(x)}</span></span><button class="puce-btn petit" data-remettre="${x.id}">Remettre</button></div>`).join("")}</details>` : ""}
      ${maison.length ? `<details class="carte"><summary><b>Déjà à la maison (${maison.length})</b> <span class="doux">selon ton placard</span></summary>
        ${maison.map((x) => `<div class="ligne-sb" style="margin:8px 0"><span>${esc(x.nom)}${x.aDeja ? ` <span class="doux">(tu en as ${esc(x.aDeja)})</span>` : ""}</span><span class="doux">${aAcheter(x)}</span></div>`).join("")}</details>` : ""}
      <div class="ligne" style="gap:8px">
        <button class="bouton secondaire" id="partager">${I("share", 18)} Envoyer la liste</button>
        ${coches.size ? `<button class="bouton" id="fini">${I("check", 18)} Courses finies</button>` : ""}
      </div>
      ${T().bouton("Importer le ticket de caisse", "bouton secondaire")}
      <p class="doux" style="margin:8px 4px 12px">Quantités en emballages vendus (boîte, paquet, pot…), arrondies au nombre à acheter, avec des prix indicatifs de supermarché (marque du magasin) : les prix de ton magasin peuvent varier un peu. Ce qui reste d'un emballage entamé d'épicerie ou de surgelés passe au placard quand tu termines tes courses. Les repas déjà notés comme mangés ne sont pas comptés.</p>`;
    garderPlace();

    brancherSemaine();
    T().brancher("#courses");
    $$("[data-art]").forEach((c) => (c.onchange = async () => {
      const s = new Set(vue.plan.coches || []);
      c.checked ? s.add(c.dataset.art) : s.delete(c.dataset.art);
      vue.plan.coches = [...s];
      await sauverPlan(); afficher(`[data-rayon-liste="${c.closest("[data-rayon-liste]").dataset.rayonListe}"]`);
    }));
    // la croix : l'article sort de la liste (pour cette semaine), on peut le remettre plus bas
    $$("[data-retirer]").forEach((b) => (b.onclick = async (e) => {
      e.preventDefault(); e.stopPropagation();
      const id = b.dataset.retirer, nom = RC().INGREDIENTS[id][0], rayon = b.closest("[data-rayon-liste]").dataset.rayonListe;
      vue.plan.retires = [...new Set([...(vue.plan.retires || []), id])];
      vue.plan.coches = (vue.plan.coches || []).filter((x) => x !== id);
      await sauverPlan(); afficher(`[data-rayon-liste="${rayon}"]`);
      A().toast(`${nom} retiré de la liste`);
    }));
    $$("[data-remettre]").forEach((b) => (b.onclick = async () => {
      vue.plan.retires = (vue.plan.retires || []).filter((x) => x !== b.dataset.remettre);
      await sauverPlan(); afficher("details.retires-liste");
    }));
    $("#partager").onclick = async () => {
      const txt = "Courses Bascule\n" + RAYONS.map(([id, nom]) => {
        const l = aAcheterL.filter((x) => x.rayon === id && !coches.has(x.id));
        return l.length ? `\n${nom.toUpperCase()}\n` + l.map((x) => `- ${x.nom} : ${aAcheter(x)}`).join("\n") : "";
      }).join("") + `\n\nTotal estimé : ${euros(reste)}`;
      try {
        if (navigator.share) await navigator.share({ title: "Liste de courses", text: txt });
        else { await navigator.clipboard.writeText(txt); A().toast("Liste copiée : colle-la dans un message ou une note."); }
      } catch (e) { /* partage annulé */ }
    };
    $("#fini") && ($("#fini").onclick = async () => {
      // ce qui se garde (épicerie, surgelés) passe au placard
      const garde = aAcheterL.filter((x) => coches.has(x.id) && SE_GARDE.includes(x.rayon)).map((x) => x.id);
      // produits dont tu as noté la quantité : on y ajoute ce que tu viens d'acheter
      const infosF = M().placardInfos();
      let maj = false;
      aAcheterL.filter((x) => coches.has(x.id) && infosF.qte[x.id] && M().placard().has(x.id)).forEach((x) => {
        const v = infosF.qte[x.id], achete = x.c ? x.c.n * x.c.q : x.g;
        const avant = enBase(v, x.id);
        if (avant === null) return;
        infosF.qte[x.id] = v.u === "pc" ? { q: v.q + Math.round(achete / poidsPiece(x.id)), u: "pc" } : { q: Math.round(avant + achete), u: v.u };
        maj = true;
      });
      if (placardDispo() && (garde.length || maj)) await sauverPlacard([...M().placard(), ...garde], infosF);
      vue.plan.coches = []; await sauverPlan();
      A().toast(garde.length ? `${garde.length} produit${garde.length > 1 ? "s" : ""} d'épicerie / surgelés ajouté${garde.length > 1 ? "s" : ""} au placard` : "Liste remise à zéro");
      afficher();
    });
    $("#moins-cher") && ($("#moins-cher").onclick = async () => {
      const voisins = await M().voisinsDe(vue.lundi);
      vue.plan = M().genererSemaine(vue.lundi, pr, { ...vue.plan, figer: vue.decal === 0 ? auj : null }, Math.floor(Math.random() * 1e9), 12, voisins);
      await sauverPlan();
      A().toast("Menus ajustés pour coûter moins cher");
      afficher();
    });
  }
  function brancherSemaine() {
    A().$$("[data-decal]").forEach((b) => (b.onclick = () => { vue.decal = Number(b.dataset.decal); afficher(); }));
  }

  // ---------------- Écran Placard ----------------
  function placard() {
    const { ecran, $$, esc } = A();
    if (!placardDispo()) {
      ecran.innerHTML = `${segment("placard")}<div class="alerte">Le placard demande la mise à jour SQL : relance <b>installation.sql</b> dans Supabase, puis recharge l'appli.</div>`;
      return;
    }
    const pl = M().placard(), infos = M().placardInfos();
    const ing = Object.entries(RC().INGREDIENTS);
    const qteTxt = (k) => infos.qte[k] ? `<small class="puce-qte" data-qte-de="${esc(k)}"> · ${esc(texteQte(infos.qte[k], k))}</small>` : `<small class="puce-qte" data-qte-de="${esc(k)}"></small>`;
    // produits ajoutés à la main (absents du livre de recettes) : « libre:rayon:Nom »
    // (les anciens « libre:Nom » vont dans « Mes autres produits »)
    const CATS = [...RAYONS, ["autres", "Mes autres produits"]];
    const libres = [...pl].filter((k) => k.startsWith(LIBRE)).map(lireLibre);
    const puceLibre = (x) => `<label class="puce puce-libre"><input type="checkbox" data-pl="${esc(x.k)}" data-nom="${esc(x.nom)}" checked><span>${esc(x.nom)}${qteTxt(x.k)}<button type="button" class="puce-x" data-suppr aria-label="Supprimer ${esc(x.nom)}">${I("x", 14)}</button></span></label>`;
    const ajoutLigne = (id) => `<label>Autre chose ?</label>
        <div class="ligne" style="gap:8px;align-items:center">
          <input data-saisie="${id}" placeholder="${id === "autres" ? "ex. : chips, café, sirop" : "ajouter un produit"}" autocomplete="off" enterkeyhint="done">
          <button type="button" class="bouton petit" data-ajout="${id}" style="flex:none">Ajouter</button>
        </div>`;
    ecran.innerHTML = `${segment("placard")}
      <div class="carte">
        <p style="margin-top:0">Coche ce que tu as à la maison, ou scanne-le avec sa quantité. Ce ne sera pas dans la liste de courses (avec une quantité : seulement ce qui manque), et les menus utiliseront ces produits en priorité.</p>
        <p class="doux" style="margin-bottom:0"><b>${pl.size}</b> produit${pl.size > 1 ? "s" : ""} coché${pl.size > 1 ? "s" : ""}. Les achats d'épicerie et de surgelés s'ajoutent tout seuls quand tu termines tes courses.</p>
      </div>
      <div class="carte">
        <p style="margin-top:0"><b>Ranger tes produits :</b> scanne le code-barres de chaque produit et indique combien tu en as (poids, volume ou nombre).</p>
        ${S().bouton()}
        <p style="margin:16px 0 0"><b>De retour des courses ?</b> Importe ton ticket (PDF de l'appli du magasin, ou photo du ticket papier) : l'appli coche ce que tu as acheté et note la dépense.</p>
        ${T().bouton("Importer un ticket de caisse", "bouton secondaire")}
      </div>
      <details class="carte" id="pl-quantites"><summary><b>Combien j'en ai ?</b> <span class="doux" id="pl-nb-qte"></span></summary>
        <p class="doux" style="margin:8px 0 4px">Facultatif. Sans quantité, un produit coché compte comme « j'en ai assez ». Avec une quantité, la liste de courses ajoute seulement ce qui manque.</p>
        <div id="pl-qte-liste"></div>
      </details>
      <div id="derniers-tickets"></div>
      <div class="carte">
        <label style="margin-top:0">Chercher un produit</label>
        <input id="pl-saisie" type="search" placeholder="ex. : riz, yaourt, poulet…" autocomplete="off" enterkeyhint="search">
        <p class="doux" id="pl-rien" style="margin:8px 0 0" hidden>Pas dans la liste : ajoute-le dans sa catégorie avec « Autre chose ? » (ou dans « Mes autres produits », tout en bas).</p>
      </div>
      ${CATS.map(([id, nom]) => {
        const l = ing.filter(([, v]) => v[2] === id).sort((a, b) => a[1][0].localeCompare(b[1][0]));
        const lib = libres.filter((x) => x.rayon === id);
        return `<div class="carte" data-rayon="${id}"><h3 style="margin-top:0">${nom}</h3>
          <div class="puces">${l.map(([k, v]) => `<label class="puce"><input type="checkbox" data-pl="${k}" data-nom="${esc(v[0])}" ${pl.has(k) ? "checked" : ""}><span>${esc(v[0])}${qteTxt(k)}</span></label>`).join("")}${lib.map(puceLibre).join("")}</div>
          ${id === "autres" && !lib.length ? `<p class="doux" style="margin:0">Ce qui ne rentre dans aucune catégorie.</p>` : ""}
          ${ajoutLigne(id)}</div>`;
      }).join("")}
      <p class="doux" style="margin:0 4px 8px">Les produits que tu ajoutes ont une petite croix pour les supprimer.</p>
      <button class="lien" id="vider">Tout décocher</button>`;
    let minuterie = null;
    const enregistrer = () => {
      clearTimeout(minuterie);
      majQuantites();
      // la liste est lue tout de suite : si on change d'écran entre-temps, les puces ont disparu
      const liste = $$("[data-pl]").filter((c) => c.checked).map((c) => c.dataset.pl);
      minuterie = setTimeout(() => sauverPlacard(liste, infos), 600);
    };
    // « Combien j'en ai ? » : une ligne par produit coché
    const UNITES_Q = (k, v) => {
      const pc = v ? v.u === "pc" : (RC().INGREDIENTS[k]?.[5] || "").startsWith("piece:");
      const ml = v ? v.u === "ml" : RC().INGREDIENTS[k]?.[5] === "ml";
      return pc ? [["pc", "pièce(s)"], [ml ? "ml" : "g", ml ? "ml" : "g"]] : ml ? [["ml", "ml"], ["L", "L"], ["pc", "pièce(s)"]] : [["g", "g"], ["kg", "kg"], ["pc", "pièce(s)"]];
    };
    function majQuantites() {
      const coches = $$("[data-pl]").filter((c) => c.checked);
      const zone = A().$("#pl-qte-liste");
      const n = coches.filter((c) => infos.qte[c.dataset.pl]).length;
      A().$("#pl-nb-qte").textContent = n ? `${n} produit${n > 1 ? "s" : ""} avec quantité` : "";
      $$("[data-qte-de]").forEach((el) => {
        const k = el.dataset.qteDe, v = infos.qte[k], c = el.closest(".puce").querySelector("[data-pl]");
        el.textContent = v && c.checked ? " · " + texteQte(v, k) : "";
      });
      if (!A().$("#pl-quantites").open) return;
      zone.innerHTML = coches.length ? coches.map((c) => {
        const k = c.dataset.pl, v = infos.qte[k], gros = v && v.u !== "pc" && v.q >= 1000;
        const unites = UNITES_Q(k, v), uSel = !v ? unites[0][0] : gros ? (v.u === "ml" ? "L" : "kg") : v.u;
        return `<div class="ligne-sb pl-qte" style="margin:8px 0;align-items:center" data-k="${esc(k)}"><span>${esc(c.dataset.nom || k)}</span>
          <span class="ligne" style="gap:8px;flex:none"><input type="number" inputmode="decimal" min="0" step="any" value="${v ? (gros ? v.q / 1000 : v.q) : ""}" placeholder="—" style="width:5.5em;margin:0" aria-label="Quantité de ${esc(c.dataset.nom || k)}">
          <select style="width:auto;margin:0" aria-label="Unité">${unites.map(([u, t]) => `<option value="${u}" ${u === uSel ? "selected" : ""}>${t}</option>`).join("")}</select></span></div>`;
      }).join("") : `<p class="doux" style="margin:0">Coche d'abord des produits plus bas.</p>`;
      $$(".pl-qte").forEach((l) => {
        const champ = l.querySelector("input"), unite = l.querySelector("select");
        champ.onchange = unite.onchange = () => {
          const q = Number(String(champ.value).replace(",", ".")), u = unite.value;
          if (q > 0) infos.qte[l.dataset.k] = { q: u === "kg" || u === "L" ? q * 1000 : q, u: u === "kg" ? "g" : u === "L" ? "ml" : u };
          else delete infos.qte[l.dataset.k];
          clearTimeout(minuterie);
          const el = A().$(`[data-qte-de="${CSS.escape(l.dataset.k)}"]`);
          if (el) el.textContent = infos.qte[l.dataset.k] ? " · " + texteQte(infos.qte[l.dataset.k], l.dataset.k) : "";
          const nn = $$("[data-pl]").filter((c) => c.checked && infos.qte[c.dataset.pl]).length;
          A().$("#pl-nb-qte").textContent = nn ? `${nn} produit${nn > 1 ? "s" : ""} avec quantité` : "";
          const liste = $$("[data-pl]").filter((c) => c.checked).map((c) => c.dataset.pl);
          if (!liste.length && !A().$("[data-pl]")) return; // écran déjà quitté
          minuterie = setTimeout(() => sauverPlacard(liste, infos), 400);
        };
      });
    }
    A().$("#pl-quantites").ontoggle = majQuantites;
    const brancherLibre = (puce) => {
      puce.querySelector("input").onchange = enregistrer;
      puce.querySelector("[data-suppr]").onclick = (e) => {
        e.preventDefault(); e.stopPropagation();
        const nom = puce.querySelector("input").dataset.nom || puce.textContent.trim();
        puce.remove(); enregistrer();
        A().toast(`${nom} supprimé du placard`);
      };
    };
    $$("[data-pl]").forEach((c) => (c.onchange = enregistrer));
    $$(".puce-libre").forEach(brancherLibre);
    A().$("#vider").onclick = () => { $$("[data-pl]").forEach((c) => (c.checked = false)); enregistrer(); };
    // recherche : on n'affiche que les produits qui correspondent
    const saisie = A().$("#pl-saisie");
    const filtrer = () => {
      const q = normer(saisie.value);
      $$("[data-pl]").forEach((c) => (c.closest(".puce").hidden = !!q && !normer(c.dataset.nom).includes(q)));
      $$("[data-rayon]").forEach((carte) => (carte.hidden = !!q && !carte.querySelector(".puce:not([hidden])")));
      A().$("#pl-rien").hidden = !q || !!A().$(".puce:not([hidden]) [data-pl]");
      if (q && A().$("#pl-rien").hidden === false) A().$("[data-rayon='autres']").hidden = false;
    };
    saisie.oninput = filtrer;
    // « Ajouter » dans une catégorie : le produit devient une puce cochée de cette catégorie
    const ajouter = (rayon) => {
      const champ = A().$(`[data-saisie="${rayon}"]`);
      const noms = M().decouper(champ.value);
      if (!noms.length) return champ.focus();
      const msgs = [];
      noms.forEach((nom) => {
        const q = normer(nom), q1 = q.replace(/s$/, "");
        // déjà dans le placard (proposé ou ajouté) : on le coche
        const c = $$("[data-pl]").find((x) => { const t = normer(x.dataset.nom); return t === q || t.replace(/s$/, "") === q1 || t.split(" (")[0].replace(/s$/, "") === q1; });
        if (c) { c.checked = true; msgs.push(c.dataset.nom + " coché"); return; }
        const zone = A().$(`[data-rayon="${rayon}"] .puces`);
        zone.insertAdjacentHTML("beforeend", puceLibre({ k: LIBRE + rayon + ":" + nom.charAt(0).toUpperCase() + nom.slice(1), nom: nom.charAt(0).toUpperCase() + nom.slice(1) }));
        brancherLibre(zone.lastElementChild);
        msgs.push(nom + " ajouté");
      });
      champ.value = ""; champ.focus(); enregistrer();
      A().toast(msgs.join(" · "));
    };
    $$("[data-ajout]").forEach((b) => (b.onclick = () => ajouter(b.dataset.ajout)));
    $$("[data-saisie]").forEach((ch) => (ch.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); ajouter(ch.dataset.saisie); } }));
    T().brancher("#placard");
    S().brancher();
    majQuantites();
    T().derniers(A().$("#derniers-tickets"));
  }

  window.EcranCourses = { afficher, placard, besoins, sauverPlacard, enBase, texteQte, poidsPiece, RAYONS, LIBRE, lireLibre };
})();

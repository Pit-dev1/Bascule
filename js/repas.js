// =====================================================================
//  ONGLET REPAS : journal alimentaire, calories mangées / brûlées
//  Sources : table Ciqual 2025 de l'Anses (data/ciqual.json, hors ligne)
//            + Open Food Facts (produits du commerce, code-barres)
// =====================================================================

(function () {
  const A = () => window.AppAPI;
  const K = () => window.Calories;
  const REPAS = [
    { id: "petit_dej", nom: "Petit-déjeuner", icone: "coffee" },
    { id: "dejeuner", nom: "Déjeuner", icone: "tools-kitchen-2" },
    { id: "diner", nom: "Dîner", icone: "moon" },
    { id: "collation", nom: "Collations", icone: "apple" },
  ];
  const OFF = "https://world.openfoodfacts.org";
  const CHAMPS_OFF = "code,product_name,product_name_fr,brands,nutriments,serving_quantity,serving_size,quantity,product_quantity_unit,categories_tags";
  // Liquides : quantités en ml / cl / L (1 ml compté comme 1 g pour les calories)
  // familles Ciqual : laits, eaux, boissons, boissons alcoolisées, soupes, huiles, laits infantiles
  const GROUPES_LIQUIDES = new Set(["0102", "0501", "0601", "0602", "0603", "0902", "0904", "1101"]);
  const PAS_LIQUIDE = /poudre|concentr[eé] sucr|lyophilis|deshydrat|déshydrat|instantan|en morceaux|en granul/i;
  const UNITES_LIQ = [["ml", 1], ["cl", 10], ["L", 1000]];
  const estLiquide = (al) => al?.unite === "ml";
  // unité d'un aliment enregistré (journal, favoris) : colonne unite, sinon table Ciqual, sinon étiquette
  function uniteDe(e) {
    if (e.unite) return e.unite;
    if (e.source === "ciqual" && ciq) return ciq.liste.find((x) => x.code === String(e.code))?.unite || null;
    return entreeLiquide(e) ? "ml" : null;
  }
  // quantité lisible : « 250 g » ou, pour un liquide, « 25 cl » / « 1,5 L » / « 200 ml »
  function qteTexte(g, liquide) {
    if (!liquide) return kcalFmt(g) + " g";
    if (g >= 1000) return (Math.round(g / 10) / 100).toLocaleString("fr-FR") + " L";
    if (g >= 100 && g % 10 === 0) return (g / 10).toLocaleString("fr-FR") + " cl";
    return kcalFmt(g) + " ml";
  }
  // entrée du journal enregistrée avant la colonne « unite » : on regarde l'étiquette de portion
  const entreeLiquide = (e) => e.unite === "ml" || (!e.unite && /\d\s*(ml|cl|l)\b|\bverre\b/i.test(e.portion_label || ""));
  // Repas repliés (mémorisé sur l'appareil, pour tous les jours)
  const replies = () => { try { return new Set(JSON.parse(localStorage.getItem("repas_replies") || "[]")); } catch (e) { return new Set(); } };
  let yJour = null;   // position dans la journée avant d'ouvrir l'ajout d'un aliment
  let dateJour = null, ciq = null, scan = null;

  // ---------------- Outils ----------------
  const normaliser = (t) => String(t || "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[̀-ͯ]/g, "");
  const arrondi = (v) => (v == null || isNaN(v) ? null : Math.round(v * 10) / 10);
  const kcalFmt = (v) => Math.round(v || 0).toLocaleString("fr-FR");
  const dec = (v) => (v == null ? "?" : Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 1 }));
  function repasParDefaut() {
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    return h < 10.5 ? "petit_dej" : h < 15 ? "dejeuner" : h < 18 ? "collation" : "diner";
  }
  function calcul(al, g) {
    const f = g / 100;
    return { kcal: (al.kcal100 || 0) * f, proteines: arrondi((al.prot100 || 0) * f), glucides: arrondi((al.gluc100 || 0) * f), lipides: arrondi((al.lip100 || 0) * f) };
  }

  // ---------------- Table Ciqual (chargée une fois) ----------------
  async function ciqual() {
    if (ciq) return ciq;
    const r = await fetch("data/ciqual.json");
    const d = await r.json();
    d.liste = d.aliments.map(([code, nom, groupe, kcal, p, g, l, fib]) => ({
      source: "ciqual", code: String(code), cle: "ciqual:" + code, nom, groupe,
      kcal100: kcal, prot100: p, gluc100: g, lip100: l, fib100: fib ?? null, norm: " " + normaliser(nom).replace(/[^a-z0-9]+/g, " "),
    }));
    d.liste.forEach((a) => {
      const p = K().portion(a, d.groupes); a.portion_g = p.g; a.portion_label = p.label;
      if (GROUPES_LIQUIDES.has(d.groupes?.[a.groupe]?.[0]) && !PAS_LIQUIDE.test(a.nom)) a.unite = "ml";
    });
    ciq = d;
    return d;
  }
  // Mots ignorés dans la recherche ("rôti DE porc", "pâtes AU beurre"...)
  const VIDES = new Set("de du des la le les au aux un une et a en avec sans pour sur l d".split(" "));
  // "pommes" -> "pomme", "rôtie" -> "roti", "cuite" -> "cuit" : on compare des racines
  const racine = (m) => (m.length > 4 ? m.replace(/(es|s|x|e)$/, "") : m.replace(/s$/, ""));
  function chercherCiqual(q) {
    const mots = normaliser(q).split(/[^a-z0-9]+/).filter((m) => m.length > 1 && !VIDES.has(m)).map(racine);
    if (!mots.length) return [];
    const res = [];
    for (const a of ciq.liste) {
      let score = 0, manquants = 0;
      for (const m of mots) {
        const i = a.norm.indexOf(" " + m);
        if (i >= 0) score += i;
        else if (a.norm.includes(m)) score += 50;
        else { manquants++; score += 400; }
      }
      // tous les mots doivent être trouvés (un seul peut manquer s'il y en a 3 ou plus)
      if (manquants > (mots.length >= 3 ? 1 : 0)) continue;
      if (a.norm.startsWith(" " + mots[0])) score -= 30;
      score += a.nom.length / 4;
      if (/cru|nature|cuit|entier/.test(a.norm)) score -= 3;
      res.push([score, a]);
    }
    return res.sort((x, y) => x[0] - y[0]).slice(0, 40).map((x) => x[1]);
  }

  // ---------------- Open Food Facts ----------------
  // Fiches fausses sur Open Food Facts : valeurs pour 100 g relevées sur l'étiquette du paquet,
  // par code-barres. Elles remplacent celles de la fiche au scan comme à la recherche.
  const CORRECTIONS_OFF = {
    // Galettes de riz complet U 130 g : la fiche donne pour 100 g les valeurs d'une galette de 7,6 g
    "3256229266582": { kcal100: 393, prot100: 7.9, gluc100: 80, lip100: 3 },
  };
  function depuisOFF(p) {
    const n = p.nutriments || {};
    let kcal = n["energy-kcal_100g"];
    if (kcal == null && n.energy_100g != null) kcal = n.energy_100g / 4.184;
    if (kcal == null) return null;
    const marque = (p.brands || "").split(",")[0].trim();
    const nom = (p.product_name_fr || p.product_name || "Produit sans nom").trim() + (marque ? " — " + marque : "");
    const sq = Number(p.serving_quantity);
    // liquide : vendu en ml / cl / L, portion en ml, ou rangé dans les boissons
    const u = String(p.product_quantity_unit || "").toLowerCase();
    const liquide = ["ml", "cl", "l"].includes(u) || /\d\s*(ml|cl|l)\b/i.test(String(p.quantity || "") + " " + String(p.serving_size || ""))
      || (p.categories_tags || []).some((t) => /^en:(beverages|milks|plant-based-milks|soups|vegetable-oils)$/.test(t));
    return {
      unite: liquide ? "ml" : null,
      source: "off", code: String(p.code), cle: "off:" + p.code, nom,
      kcal100: Math.round(kcal), prot100: arrondi(n.proteins_100g), gluc100: arrondi(n.carbohydrates_100g), lip100: arrondi(n.fat_100g),
      portion_g: sq > 0 && sq < 2000 ? sq : 100, portion_label: sq > 0 ? (p.serving_size ? "1 portion (" + p.serving_size + ")" : "1 portion") : "100 g",
      ...CORRECTIONS_OFF[String(p.code)],
    };
  }
  async function produitParCode(code) {
    const r = await fetch(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${CHAMPS_OFF}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("Open Food Facts ne répond pas (" + r.status + ")");
    const d = await r.json();
    return d.status === 1 && d.product ? depuisOFF(d.product) : null;
  }
  // Recherche dans les produits du commerce. L'ancienne recherche d'Open Food Facts
  // (search.pl) est souvent saturée (erreur 503) : on passe d'abord par leur nouveau
  // moteur de recherche, puis par l'ancien en secours.
  async function chercherOFF(q) {
    const essais = [
      async () => {
        const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=25&langs=fr&fields=${CHAMPS_OFF}`);
        if (!r.ok) throw new Error(r.status);
        const d = await r.json();
        return (d.hits || []).map((p) => ({ ...p, product_name_fr: p.product_name_fr || p.product_name?.fr || p.product_name?.main || (typeof p.product_name === "string" ? p.product_name : ""), product_name: typeof p.product_name === "string" ? p.product_name : "", brands: Array.isArray(p.brands) ? p.brands.join(",") : p.brands || "" }));
      },
      async () => {
        const r = await fetch(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=25&lc=fr&cc=fr&fields=${CHAMPS_OFF}`);
        if (!r.ok) throw new Error(r.status);
        return (await r.json()).products || [];
      },
    ];
    let derniere = "";
    for (const essai of essais) {
      try { return (await essai()).map(depuisOFF).filter(Boolean); }
      catch (e) { derniere = e.message; }
    }
    throw new Error(derniere === "429" ? "Trop de recherches : attends une minute (limite d'Open Food Facts)." : "Open Food Facts est surchargé en ce moment (" + derniere + "). Réessaie plus tard, ou scanne le code-barres : le scan passe par un autre accès qui marche mieux.");
  }

  // ---------------- Données du jour ----------------
  async function donneesJour(date) {
    const { etat } = A();
    const s = A().stats();
    const mb = K().metabolismeBase(etat.profil, s.actuel);
    const obj = K().objectif(etat.profil, s.actuel);
    const j = await A().DB.journal(date);
    const seance = etat.seances.find((x) => x.date === date && x.terminee);
    const kcalSeance = seance ? K().kcalSeance(seance, mb) : 0;
    const acts = K().activitesRetenues(j.activites, seance?.duree_min).map((a) => ({ ...a, kcal: K().kcalDe(a, mb) }));
    const ignorees = j.activites.filter((a) => !acts.some((x) => x.id === a.id));
    const sante = (etat.sante || []).find((x) => x.date === date);
    const mange = j.entrees.reduce((t, e) => t + Number(e.kcal || 0), 0);
    const sportSeances = kcalSeance + acts.reduce((t, a) => t + a.kcal, 0);
    const montre = K().journeeMontre(sante, etat.profil, mb);
    const parMontre = !!montre && montre.surplus > sportSeances;   // la journée de la montre dépasse les séances
    const bruleReel = parMontre ? montre.surplus : sportSeances;
    const part = K().partSport(etat.profil);
    const brule = Math.round(bruleReel * part);
    const macros = ["proteines", "glucides", "lipides"].map((k) => j.entrees.reduce((t, e) => t + Number(e[k] || 0), 0));
    return { ...j, activites: acts, ignorees, sante, seance, kcalSeance, mange, brule, objectif: obj, budget: obj.valeur + brule, restant: obj.valeur + brule - mange, macros, mb, bruleReel, part, montre, parMontre, sportSeances };
  }

  // ================================================================
  //  VUE DU JOUR
  // ================================================================
  async function afficher() {
    arreterScan();
    // ouvert depuis le bouton + ou l'écran Aujourd'hui : directement l'ajout d'un aliment
    const direct = window.EcranRepas.ajoutDirect;
    if (direct) {
      window.EcranRepas.ajoutDirect = null;
      dateJour = A().aujourdhui();
      await ouvrirAjout(direct.repas || repasParDefaut());
      if (direct.scan) A().$("#btn-scan")?.click();
      return;
    }
    window.EcranRepas.vue = "jour";
    const { ecran, esc, dateFr, aujourdhui, ajouterJours } = A();
    dateJour ||= aujourdhui();
    const date = dateJour;
    // redessin du même jour (ajout, suppression, repli) : on garde l'écran et la position
    const yAvant = window.scrollY, redessin = !!ecran.querySelector(".repas-carte");
    if (!redessin) ecran.innerHTML = `<p class="doux centre" style="margin-top:32px">Chargement…</p>`;
    let d;
    try { d = await donneesJour(date); }
    catch (e) {
      ecran.innerHTML = `<div class="alerte" style="margin-top:20px"><b>Le suivi des repas n'est pas encore activé.</b><br>Lance la mise à jour SQL <code>installation.sql</code> dans Supabase (voir les instructions).<br><span class="doux">${esc(e.message)}</span></div>`;
      return;
    }
    // analyse des repas (note sur 10, conseils) : calculée dans l'appli
    let an = null;
    try { an = window.Analyse.analyserJour(d.entrees, await window.Analyse.contexte(date, d.budget)); } catch (e) { console.warn("analyse", e); }
    if (dateJour !== date || location.hash.slice(1) !== "repas") return;
    const pct = Math.min(100, (d.mange / Math.max(1, d.budget)) * 100);
    const depasse = d.restant < 0;
    const titreJour = date === aujourdhui() ? "Aujourd'hui" : dateFr(date, { weekday: "long", day: "numeric", month: "long" });

    ecran.innerHTML = `
      <div class="ligne" style="margin:8px 0 12px">
        <button class="bouton petit secondaire" data-jour="-1" style="flex:none" aria-label="Jour précédent">‹</button>
        <div class="centre"><b>${esc(titreJour)}</b></div>
        <button class="bouton petit secondaire" data-jour="1" style="flex:none" aria-label="Jour suivant" ${date >= aujourdhui() ? "disabled" : ""}>›</button>
      </div>

      <div class="carte mise-en-avant">
        <div class="doux">${depasse ? "Dépassement" : "Il te reste"}</div>
        <div class="grand">${kcalFmt(Math.abs(d.restant))} kcal</div>
        <div class="barre"><div style="width:${pct}%;${depasse ? "background:#fca5a5" : ""}"></div></div>
        <div class="kcal-ligne">
          <span><b>${kcalFmt(d.objectif.valeur)}</b><br>objectif</span>
          <span>+ <b>${kcalFmt(d.brule)}</b><br>sport${d.part < 1 && d.bruleReel ? ` (${Math.round(d.part * 100)} %)` : ""}</span>
          <span>− <b>${kcalFmt(d.mange)}</b><br>mangé</span>
        </div>
      </div>
      <div class="macros doux">Protéines <b>${kcalFmt(d.macros[0])} g</b> · Glucides <b>${kcalFmt(d.macros[1])} g</b> · Lipides <b>${kcalFmt(d.macros[2])} g</b></div>

      ${REPAS.map((r) => {
        const liste = d.entrees.filter((e) => e.repas === r.id);
        const tot = liste.reduce((t, e) => t + Number(e.kcal || 0), 0);
        const reduit = liste.length > 0 && replies().has(r.id);
        return `<div class="carte repas-carte ${reduit ? "reduit" : ""}">
          ${liste.length ? `<button class="repas-entete" data-plier="${r.id}" aria-expanded="${!reduit}">
              <h3 style="margin:0" class="titre-ico">${I(r.icone)} ${r.nom}</h3>
              <span class="doux">${reduit ? `${liste.length} aliment${liste.length > 1 ? "s" : ""} · ` : ""}${kcalFmt(tot)} kcal</span>
              <span class="chevron" aria-hidden="true">${reduit ? "▸" : "▾"}</span></button>`
          : `<div class="ligne"><h3 style="margin:0" class="titre-ico">${I(r.icone)} ${r.nom}</h3></div>`}
          ${reduit ? "" : liste.map((e) => `<div class="entree" data-entree="${e.id}">
              <button class="entree-modif" data-modif-entree="${e.id}" aria-label="Modifier ${esc(e.nom)}"><div>${esc(e.nom)}</div><div class="doux">${e.quantite_g ? qteTexte(Number(e.quantite_g), uniteDe(e) === "ml") + " · " : ""}${kcalFmt(e.kcal)} kcal ${I("pencil", 14)}</div></button>
              <button class="echanger" data-suppr-entree="${e.id}" aria-label="Supprimer ${esc(e.nom)}">${I("x", 18)}</button>
            </div>`).join("")}
          ${reduit ? "" : window.Analyse.ligneRepas(an?.repas.find((x) => x.type === r.id))}
          ${reduit ? "" : `<button class="bouton petit secondaire" data-ajout="${r.id}" style="margin-top:8px">+ Ajouter</button>`}
        </div>`;
      }).join("")}

      ${window.Analyse.carteJour(an, date === aujourdhui() ? "Analyse de ta journée" : "Analyse de la journée")}

      <div class="carte">
        <div class="ligne"><h3 style="margin:0" class="titre-ico">${I("flame")} Dépense sportive</h3><span class="doux" style="flex:none;text-align:right">${d.bruleReel ? kcalFmt(d.bruleReel) + " kcal" + (d.part < 1 ? `<br>${kcalFmt(d.brule)} compté${d.brule > 1 ? "s" : ""}` : "") : ""}</span></div>
        ${d.seance ? `<div class="entree"><div style="flex:1"><div>Séance « ${esc(d.seance.contenu?.titre || "du programme")} »</div><div class="doux">${d.seance.duree_min || "?"} min · ${kcalFmt(d.kcalSeance)} kcal</div></div></div>` : `<p class="doux" style="margin:8px 0 0">Aucune séance validée ce jour.</p>`}
        ${d.activites.map((a) => `<div class="entree"><div style="flex:1"><div>${a.type === "montre" ? I("device-watch", 16) + " " : ""}${esc(a.nom)}</div><div class="doux">${a.minutes} min${a.type === "montre" ? " en plus (séance et séances libres déduites)" : ""} · ${kcalFmt(a.kcal)} kcal${a.source === "garmin" && a.type !== "montre" ? " (mesurées par la montre)" : ""}</div></div>
            ${a.source === "garmin" ? `<span class="doux" style="flex:none;font-size:.75rem">Garmin</span>` : `<button class="echanger" data-suppr-act="${a.id}" aria-label="Supprimer ${esc(a.nom)}">${I("x", 18)}</button>`}</div>`).join("")}
        ${d.ignorees.map((a) => `<div class="entree"><div style="flex:1;opacity:.55"><div>${a.type === "montre" ? I("device-watch", 16) + " " : ""}${esc(a.nom)}</div><div class="doux">${a.minutes} min · non compté (${a.source === "garmin" && a.type !== "montre" ? "c'est ta séance du programme" : "déjà couvert"})</div></div>
            ${a.source === "garmin" ? `<span class="doux" style="flex:none;font-size:.75rem">Garmin</span>` : `<button class="echanger" data-suppr-act="${a.id}" aria-label="Supprimer ${esc(a.nom)}">${I("x", 18)}</button>`}</div>`).join("")}
        ${d.montre ? `<div class="entree"><div style="flex:1"><div>${I("device-watch", 16)} Journée mesurée par la montre</div><div class="doux">${kcalFmt(d.montre.kcal)} kcal actives − ${kcalFmt(d.montre.prevu)} déjà prévues dans ton objectif = <b>${kcalFmt(d.montre.surplus)} kcal en plus</b><br>${d.parMontre ? `C'est ce chiffre qui est compté : il dépasse tes séances (${kcalFmt(d.sportSeances)} kcal) et les inclut déjà.` : `Tes séances (${kcalFmt(d.sportSeances)} kcal) comptent davantage : on garde leur total, sans additionner.`}</div></div></div>
        <p class="doux" style="margin:4px 0 0">${(d.sante.pas ?? 0).toLocaleString("fr-FR")} pas · ${d.sante.minutes_exercice ?? 0} min intensives</p>`
        : d.sante ? `<p class="doux" style="margin:8px 0 0">${I("device-watch", 16)} Montre : <b>${(d.sante.pas ?? 0).toLocaleString("fr-FR")}</b> pas · ${d.sante.minutes_exercice ?? 0} min d'exercice · ${d.sante.kcal_actives ?? 0} kcal actives (indicatif)</p>` : ""}
        ${A().montreReliee(A().etat.profil) ? `<a class="bouton petit secondaire" data-synchro href="${A().LIEN_SYNCHRO}" style="margin-top:8px">${I("refresh", 18)} Synchroniser ma montre</a>` : ""}
        <form id="f-act" style="margin-top:12px">
          <label>Ajouter une activité</label>
          <select name="act" aria-label="Activité">${K().ACTIVITES_LIBRES.filter((a) => !a.cache).map((a) => `<option value="${a.id}">${a.nom}</option>`).join("")}</select>
          <div class="ligne" style="margin-top:8px">
            <input name="min" type="number" min="1" max="600" value="30" inputmode="numeric" aria-label="Minutes"><span style="flex:none">min</span>
            <button class="bouton petit" style="flex:none">Ajouter</button>
          </div>
        </form>
        <p class="doux" style="margin-bottom:0">Calories nettes (au-delà du repos), estimées avec le Compendium des activités physiques et ton métabolisme (${kcalFmt(d.mb)} kcal/j).</p>
      </div>
      ${d.objectif.auPlancher && !d.objectif.perso ? `<div class="info">Ton objectif est au plancher de sécurité (${d.objectif.plancher} kcal). Il est ajustable dans Profil.</div>` : ""}
      <p class="doux centre" style="font-size:.75rem">Sources : Anses, table Ciqual 2025 · Open Food Facts (ODbL).<br>Estimations indicatives, à valider avec ton médecin ou un diététicien.</p>`;

    const $$ = A().$$;
    window.Analyse.brancher(ecran);
    if (redessin) A().restaurerDefil(yAvant);
    else if (yJour != null) { A().restaurerDefil(yJour); yJour = null; }
    $$("[data-jour]").forEach((b) => (b.onclick = () => { dateJour = ajouterJours(date, Number(b.dataset.jour)); afficher(); }));
    $$("[data-ajout]").forEach((b) => (b.onclick = () => { yJour = window.scrollY; ouvrirAjout(b.dataset.ajout); }));
    $$("[data-plier]").forEach((b) => (b.onclick = () => {
      const r = replies(); r.has(b.dataset.plier) ? r.delete(b.dataset.plier) : r.add(b.dataset.plier);
      try { localStorage.setItem("repas_replies", JSON.stringify([...r])); } catch (e) {}
      afficher();
    }));
    $$("[data-suppr-entree]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Retirer cet aliment ?")) return;
      const e = d.entrees.find((x) => String(x.id) === b.dataset.supprEntree);
      await A().DB.supprimerEntree(b.dataset.supprEntree);
      if (e?.source === "recette") await window.EcranMenus?.entreeRetiree?.(e);
      afficher();
    }));
    // toucher un aliment noté : changer son poids (ou ses kcal pour une saisie rapide)
    $$("[data-modif-entree]").forEach((b) => (b.onclick = () => {
      const e = d.entrees.find((x) => String(x.id) === b.dataset.modifEntree);
      if (!e) return;
      const parPoids = Number(e.quantite_g) > 0, liq = uniteDe(e) === "ml";
      const val = parPoids ? Math.round(Number(e.quantite_g)) : Math.round(Number(e.kcal) || 0);
      const zone = b.parentElement;
      zone.innerHTML = `<form class="entree-edition" style="flex:1">
          <div>${esc(e.nom)}</div>
          <div class="ligne" style="margin-top:8px">
            <input name="v" type="number" min="1" max="${parPoids ? 5000 : 9000}" step="1" value="${val}" inputmode="decimal" aria-label="${parPoids ? (liq ? "Quantité en ml" : "Poids en grammes") : "Calories"}"><span style="flex:none">${parPoids ? (liq ? "ml" : "g") : "kcal"}</span>
            <button class="bouton petit" style="flex:none">OK</button>
            <button type="button" class="bouton petit secondaire" data-annuler style="flex:none">Annuler</button>
          </div>
          ${parPoids ? `<div class="doux" data-apercu style="margin-top:4px">${kcalFmt(e.kcal)} kcal</div>` : ""}
        </form>`;
      const f = zone.querySelector("form"), champ = f.v;
      const nouveau = (v) => {
        if (!parPoids) return { kcal: v };
        const r = v / Number(e.quantite_g), m = (x) => (x == null ? null : arrondi(Number(x) * r));
        return { quantite_g: v, kcal: Math.round(Number(e.kcal) * r * 10) / 10, proteines: m(e.proteines), glucides: m(e.glucides), lipides: m(e.lipides) };
      };
      champ.focus(); champ.select();
      champ.oninput = () => { const v = Number(String(champ.value).replace(",", ".")); const ap = f.querySelector("[data-apercu]"); if (ap && v > 0) ap.textContent = kcalFmt(nouveau(v).kcal) + " kcal"; };
      f.querySelector("[data-annuler]").onclick = () => afficher();
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const v = Number(String(champ.value).replace(",", "."));
        if (!(v > 0)) { champ.focus(); return; }
        try { await A().DB.modifierEntree(e.id, nouveau(v)); A().toast("Quantité modifiée"); }
        catch (err) { A().toast("Modification impossible : " + (err.message || err)); }
        afficher();
      };
    }));
    $$("[data-suppr-act]").forEach((b) => (b.onclick = async () => { await A().DB.supprimerActivite(b.dataset.supprAct); await A().rafraichirActivites(); afficher(); }));
    A().$("#f-act").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target), act = K().ACTIVITES_LIBRES.find((a) => a.id === f.get("act"));
      await A().DB.ajouterActivite({ date, type: act.id, nom: act.nom, minutes: Number(f.get("min")) || 30, met: act.met });
      await A().rafraichirActivites();
      A().toast("Activité ajoutée"); afficher();
    };
  }

  // ================================================================
  //  AJOUT D'UN ALIMENT
  // ================================================================
  let ongletAjout = "recents";   // onglet retenu (Récents / Favoris / Mes plats)
  async function ouvrirAjout(repas) {
    window.EcranRepas.vue = "ajout";
    const { ecran, esc } = A();
    let onglet = ongletAjout, favoris = [], recents = [], plats = null;
    window.scrollTo(0, 0);
    ecran.innerHTML = `
      <div class="ligne" style="margin:8px 0 12px"><button class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" id="retour" style="flex:none">‹ Retour</button>
        <select id="repas-choix" aria-label="Repas">${REPAS.map((r) => `<option value="${r.id}" ${r.id === repas ? "selected" : ""}>${r.nom}</option>`).join("")}</select></div>
      <input id="q" type="search" placeholder="Rechercher un aliment (ex : pomme, riz cuit…)" autocomplete="off" enterkeyhint="search">
      <div class="ligne" style="margin:12px 0">
        <button class="bouton petit" id="btn-scan" style="flex:1">${I("barcode", 18)} Scanner un code-barres</button>
        <button class="bouton petit secondaire" id="btn-rapide" style="flex:1">${I("bolt", 18)} Calories rapides</button>
      </div>
      <div id="zone-scan"></div>
      <div id="resultats"><p class="doux centre">Chargement de la table des aliments…</p></div>`;
    const $ = A().$, zone = () => $("#resultats");
    const repasChoisi = () => $("#repas-choix").value;
    $("#retour").onclick = () => afficher();

    try {
      await ciqual();
      [favoris, recents] = await Promise.all([A().DB.listerFavoris().catch(() => []), A().DB.entreesRecentes().catch(() => [])]);
    } catch (e) { zone().innerHTML = `<div class="alerte">${esc(e.message)}</div>`; return; }
    // récents : un exemplaire par aliment, du plus récent au plus ancien
    const vus = new Set();
    recents = recents.filter((e) => { const k = e.source === "rapide" ? "rapide:" + e.nom : e.source + ":" + e.code; if (vus.has(k)) return false; vus.add(k); return true; })
      .slice(0, 30).map((e) => ({ ...e, unite: uniteDe(e), cle: e.source + ":" + e.code, rapideKcal: e.source === "rapide" ? Number(e.kcal) : null }));
    const estFavori = (cle) => favoris.some((f) => f.cle === cle);

    const ligne = (a, i) => `<button class="resultat" data-i="${i}">
        <span style="flex:1;text-align:left">${esc(a.nom)}${estFavori(a.cle) ? " " + I("star-plein", 14, "etoile") : ""}<br><span class="doux">${a.rapideKcal != null ? kcalFmt(a.rapideKcal) + " kcal" : kcalFmt(a.kcal100) + (estLiquide(a) ? " kcal / 100 ml" : " kcal / 100 g")}${a.source === "off" ? " · produit du commerce" : ""}</span></span>
        <span aria-hidden="true">›</span></button>`;
    let liste = [];
    const montrer = (items, vide, extra = "") => {
      liste = items;
      zone().innerHTML = (items.length ? items.map(ligne).join("") : `<p class="doux centre">${vide}</p>`) + extra;
      A().$$("[data-i]").forEach((b) => (b.onclick = () => choisir(liste[Number(b.dataset.i)])));
      const off = $("#btn-off");
      if (off) off.onclick = async () => {
        off.disabled = true; off.textContent = "Recherche dans Open Food Facts…";
        try {
          const r = await chercherOFF($("#q").value.trim());
          montrer(r, "Aucun produit trouvé dans Open Food Facts.", `<p class="doux centre" style="font-size:.75rem">Produits du commerce : Open Food Facts (ODbL)</p>`);
        } catch (e) { off.disabled = false; off.innerHTML = I("search", 18) + " Réessayer dans les produits du commerce"; A().toast(e.message, 5000); }
      };
    };
    const vueOnglets = () => {
      const onglets = `<div class="segment" style="margin-bottom:12px">
        <button data-onglet-l="recents" class="${onglet === "recents" ? "actif" : ""}">${I("history", 18)} Récents</button>
        <button data-onglet-l="favoris" class="${onglet === "favoris" ? "actif" : ""}">${I("star", 18)} Favoris</button>
        <button data-onglet-l="plats" class="${onglet === "plats" ? "actif" : ""}">${I("chef-hat", 18)} Mes plats</button></div>`;
      const brancherOnglets = () => A().$$("[data-onglet-l]").forEach((b) => (b.onclick = () => { onglet = ongletAjout = b.dataset.ongletL; vueOnglets(); }));
      if (onglet === "plats") return vuePlats(onglets, brancherOnglets);
      const items = onglet === "recents" ? recents : favoris.map((f) => ({ ...f, unite: uniteDe(f) }));
      montrer(items, onglet === "recents" ? "Les aliments que tu ajoutes apparaîtront ici." : "Touche « Ajouter aux favoris » sur un aliment pour l'ajouter à tes favoris.");
      zone().insertAdjacentHTML("afterbegin", onglets);
      brancherOnglets();
    };
    // ---- Mes plats : plats cuisinés pour plusieurs repas ----
    async function vuePlats(onglets, brancherOnglets) {
      const P = window.EcranPlats;
      zone().innerHTML = onglets + `<p class="doux centre">Chargement de tes plats…</p>`;
      brancherOnglets();
      let erreur = null;
      if (!plats) { try { plats = await P.lister(); } catch (e) { erreur = e; } }
      if (onglet !== "plats" || !zone()) return;
      const creer = `<button class="bouton petit" id="btn-plat-nouveau" style="margin-bottom:12px">${I("plus", 18)} Créer un plat maison</button>`;
      zone().innerHTML = onglets + creer + (erreur
        ? `<div class="alerte">Les plats maison ne sont pas encore activés dans la base.<br><span class="doux">${esc(erreur.message)}</span></div>`
        : plats.length ? plats.map((pl, k) => `<button class="resultat" data-plat="${k}">
            <span style="flex:1;text-align:left">${esc(pl.nom)}<br><span class="doux">${esc(P.resume(pl))}</span></span><span aria-hidden="true">›</span></button>`).join("")
        : `<p class="doux centre">Tu cuisines un plat pour plusieurs repas ? Crée-le une fois avec ses ingrédients, puis note simplement le poids mis dans l'assiette à chaque repas.</p>`);
      brancherOnglets();
      const repasAct = repasChoisi();
      $("#btn-plat-nouveau").onclick = () => { arreterScan(); P.editer(null, () => { plats = null; ongletAjout = "plats"; ouvrirAjout(repasAct); }); };
      A().$$("[data-plat]").forEach((b) => (b.onclick = () => choisir(P.commeAliment(plats[Number(b.dataset.plat)]))));
    }
    let minuteur;
    $("#q").oninput = () => {
      clearTimeout(minuteur);
      minuteur = setTimeout(() => {
        const q = $("#q").value.trim();
        if (q.length < 2) return vueOnglets();
        const res = chercherCiqual(q);
        montrer(res, `Aucun aliment « ${esc(q)} » dans la table Ciqual.`,
          `<button class="bouton secondaire" id="btn-off">${I("search", 18)} Chercher « ${esc(q)} » dans les produits du commerce</button>
           <p class="doux centre" style="font-size:.75rem">Aliments : Anses, table Ciqual 2025</p>`);
      }, 150);
    };
    $("#btn-scan").onclick = () => lancerScan(async (code) => {
      zone().innerHTML = `<p class="doux centre">Recherche du produit ${esc(code)}…</p>`;
      try {
        const p = await produitParCode(code);
        if (p) choisir(p);
        else zone().innerHTML = `<div class="alerte">Produit ${esc(code)} inconnu d'Open Food Facts. Cherche-le par son nom, ou utilise « Calories rapides » avec les valeurs de l'étiquette.</div>`;
      } catch (e) { zone().innerHTML = `<div class="alerte">${esc(e.message)}</div>`; }
    });
    $("#btn-rapide").onclick = () => saisieRapide(repasChoisi());
    vueOnglets();

    // ---- Fiche de l'aliment choisi ----
    function choisir(al) {
      arreterScan();
      if (al.rapideKcal != null) return saisieRapide(repasChoisi(), al.nom, al.rapideKcal);
      const rep = repasChoisi();
      let g = Number(al.portion_g) || 100;
      const liq = estLiquide(al);
      // unité choisie pour les liquides (retenue sur l'appareil)
      let unite = liq ? (UNITES_LIQ.find(([u]) => u === localStorage.getItem("repas_unite_liquide")) || UNITES_LIQ[0]) : ["g", 1];
      const label100 = liq ? "100 ml" : "100 g";
      const choix = [[al.portion_label || "1 portion", al.portion_g], ["½ " + (al.portion_label || "portion").replace(/^1 /, "").replace(/ \(.*\)$/, ""), al.portion_g / 2], ["2 × " + (al.portion_label || "portion").replace(/^1 /, "").replace(/ \(.*\)$/, ""), al.portion_g * 2], [label100, 100]]
        .filter(([, v], i, t) => v > 0 && t.findIndex((x) => x[1] === v) === i);
      ecran.innerHTML = `
        <div class="ligne" style="margin:8px 0 12px"><button class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" id="retour" style="flex:none">‹ Retour</button><span></span></div>
        <div class="carte">
          <h3>${esc(al.nom)}</h3>
          <div class="doux">Pour ${label100} : <b>${kcalFmt(al.kcal100)} kcal</b> · Protéines ${dec(al.prot100)} g · Glucides ${dec(al.gluc100)} g · Lipides ${dec(al.lip100)} g</div>
          <div class="doux" style="font-size:.75rem;margin-top:4px">${al.source === "maison" ? "Plat maison" + (al.plat ? " : " + esc(window.EcranPlats.resume(al.plat)) : "") : al.source === "off" ? "Open Food Facts (ODbL)" : "Anses, table Ciqual 2025"}</div>
        </div>
        <div class="carte">
          <label>Quantité</label>
          <div class="puces">${choix.map(([l, v]) => `<button type="button" class="badge" data-g="${v}">${esc(l)}${l === label100 ? "" : " · " + qteTexte(Math.round(v), liq)}</button>`).join("")}</div>
          <div class="ligne" style="margin-top:12px"><input id="grammes" type="number" min="0" max="5000" step="any" inputmode="decimal" value="${Math.round(g)}" aria-label="Quantité">${liq
            ? `<select id="unite-qte" style="width:auto;flex:none" aria-label="Unité">${UNITES_LIQ.map(([u]) => `<option value="${u}">${u}</option>`).join("")}</select>`
            : `<span style="flex:none">g</span>`}</div>
          ${liq ? `<p class="doux" style="margin:4px 0 0;font-size:.8125rem">Liquide : 1 L = 100 cl = 1000 ml.</p>` : ""}
          <div class="grand centre" id="kcal-calc" style="margin-top:12px"></div>
          <div class="doux centre" id="macros-calc"></div>
          <label>Repas</label>
          <select id="repas-fiche">${REPAS.map((r) => `<option value="${r.id}" ${r.id === rep ? "selected" : ""}>${r.nom}</option>`).join("")}</select>
          <button class="bouton" id="ajouter">Ajouter</button>
          ${al.source === "maison" && !al.plat ? "" : al.source === "maison" ? `<button class="bouton secondaire" id="modif-plat">${I("pencil", 18)} Modifier le plat</button>`
            : `<button class="bouton secondaire" id="fav">${estFavori(al.cle) ? I("star-plein", 18) + " Retirer des favoris" : I("star", 18) + " Ajouter aux favoris"}</button>`}
        </div>`;
      const arr = (x) => Math.round(x * 100) / 100;
      // le champ affiche la quantité dans l'unité choisie ; g reste en grammes (ou ml)
      const montrerQte = () => { $("#grammes").value = arr(g / unite[1]); if (liq) $("#unite-qte").value = unite[0]; };
      const maj = () => {
        g = Math.round((Number(String($("#grammes").value).replace(",", ".")) || 0) * unite[1] * 10) / 10;
        const c = calcul(al, g);
        $("#kcal-calc").textContent = kcalFmt(c.kcal) + " kcal";
        $("#macros-calc").textContent = `Protéines ${dec(c.proteines)} g · Glucides ${dec(c.glucides)} g · Lipides ${dec(c.lipides)} g`;
      };
      $("#grammes").oninput = maj;
      if (liq) $("#unite-qte").onchange = () => {
        unite = UNITES_LIQ.find(([u]) => u === $("#unite-qte").value);
        localStorage.setItem("repas_unite_liquide", unite[0]);
        montrerQte(); maj();
      };
      A().$$("[data-g]").forEach((b) => (b.onclick = () => { g = Math.round(Number(b.dataset.g)); montrerQte(); maj(); }));
      montrerQte(); maj();
      $("#retour").onclick = () => ouvrirAjout(rep);
      if (al.plat) $("#modif-plat").onclick = () => window.EcranPlats.editer(al.plat, () => { ongletAjout = "plats"; ouvrirAjout(rep); });
      if ($("#fav")) $("#fav").onclick = async () => {
        const f = { cle: al.cle, unite: al.unite || null, source: al.source, code: al.code, nom: al.nom, kcal100: al.kcal100, prot100: al.prot100, gluc100: al.gluc100, lip100: al.lip100, portion_g: al.portion_g, portion_label: al.portion_label };
        try {
          if (estFavori(al.cle)) { await A().DB.supprimerFavori(al.cle); favoris = favoris.filter((x) => x.cle !== al.cle); $("#fav").innerHTML = I("star", 18) + " Ajouter aux favoris"; }
          else { await A().DB.ajouterFavori(f); favoris.push(f); $("#fav").innerHTML = I("star-plein", 18) + " Retirer des favoris"; }
        } catch (e) { A().toast("Erreur : " + e.message, 5000); }
      };
      $("#ajouter").onclick = async () => {
        if (!(g > 0)) return A().toast("Indique une quantité.");
        const c = calcul(al, g);
        try {
          await A().DB.ajouterEntree({
            date: dateJour, repas: $("#repas-fiche").value, source: al.source, code: al.code, nom: al.nom, quantite_g: g, unite: al.unite || null,
            kcal: Math.round(c.kcal), proteines: c.proteines, glucides: c.glucides, lipides: c.lipides,
            kcal100: al.kcal100, prot100: al.prot100, gluc100: al.gluc100, lip100: al.lip100, portion_g: al.portion_g, portion_label: al.portion_label,
          });
          A().toast(`Ajouté : ${kcalFmt(c.kcal)} kcal`);
          afficher();
        } catch (e) { A().toast("Erreur : " + e.message, 5000); }
      };
      window.scrollTo(0, 0);
    }
  }

  // ---- Calories rapides (sans rechercher l'aliment) ----
  function saisieRapide(repas, nom = "", kcal = "") {
    const { ecran, esc } = A();
    ecran.innerHTML = `
      <div class="ligne" style="margin:8px 0 12px"><button class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" id="retour" style="flex:none">‹ Retour</button><span></span></div>
      <form class="carte" id="f-rapide">
        <h3 class="titre-ico">${I("bolt")} Calories rapides</h3>
        <p class="doux" style="margin-top:0">Pour un plat dont tu connais les calories (étiquette, restaurant…).</p>
        <label>Nom</label><input name="nom" required value="${esc(nom)}" placeholder="Ex : sandwich jambon-beurre">
        <label>Calories (kcal)</label><input name="kcal" type="number" min="1" max="5000" required inputmode="numeric" value="${kcal}">
        <label>Repas</label><select name="repas">${REPAS.map((r) => `<option value="${r.id}" ${r.id === repas ? "selected" : ""}>${r.nom}</option>`).join("")}</select>
        <button class="bouton">Ajouter</button>
      </form>`;
    A().$("#retour").onclick = () => ouvrirAjout(repas);
    A().$("#f-rapide").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      await A().DB.ajouterEntree({ date: dateJour, repas: f.get("repas"), source: "rapide", code: null, nom: f.get("nom").trim(), quantite_g: null, kcal: Number(f.get("kcal")) });
      A().toast("Ajouté"); afficher();
    };
  }

  // ================================================================
  //  SCAN DU CODE-BARRES (appareil photo)
  // ================================================================
  function chargerScript(src) {
    return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko(new Error("Impossible de charger le lecteur de code-barres (réseau ?)")); document.head.appendChild(s); });
  }
  async function lancerScan(surCode, zone = A().$("#zone-scan")) {
    if (!navigator.mediaDevices?.getUserMedia) return A().toast("Appareil photo indisponible sur ce navigateur.");
    zone.innerHTML = `<div class="scan"><video id="video-scan" playsinline muted></video><div class="scan-cadre"></div>
      <button class="bouton petit secondaire" id="stop-scan" style="margin-top:8px">Annuler</button>
      <details style="margin-top:8px"><summary class="doux">Saisir le code à la main</summary>
        <div class="ligne" style="margin-top:8px"><input id="code-main" inputmode="numeric" placeholder="3017620422003"><button class="bouton petit" id="ok-code" style="flex:none">OK</button></div></details></div>`;
    const fini = (code) => { arreterScan(); zone.innerHTML = ""; surCode(code); };
    A().$("#stop-scan").onclick = () => { arreterScan(); zone.innerHTML = ""; };
    A().$("#ok-code").onclick = () => { const c = A().$("#code-main").value.replace(/\D/g, ""); if (c.length >= 8) fini(c); };
    const video = A().$("#video-scan");
    try {
      if ("BarcodeDetector" in window) {
        // Lecteur intégré au navigateur (Android / Chrome)
        const flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        video.srcObject = flux; await video.play();
        const det = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
        scan = { stop: () => flux.getTracks().forEach((t) => t.stop()), actif: true };
        const boucle = async () => {
          if (!scan?.actif) return;
          try { const r = await det.detect(video); if (r[0]?.rawValue) return fini(r[0].rawValue); } catch (e) {}
          setTimeout(boucle, 250);
        };
        boucle();
      } else {
        // iPhone : bibliothèque ZXing, chargée seulement à ce moment-là
        if (!window.ZXingBrowser) await chargerScript("https://cdn.jsdelivr.net/npm/@zxing/browser@0.2.1/umd/zxing-browser.min.js");
        const lecteur = new window.ZXingBrowser.BrowserMultiFormatReader();
        const ctrl = await lecteur.decodeFromConstraints({ video: { facingMode: "environment" } }, video, (res) => {
          if (res && scan?.actif) fini(res.getText());
        });
        scan = { stop: () => ctrl.stop(), actif: true };
      }
    } catch (e) {
      arreterScan();
      const lib = /lecteur/.test(e.message);
      zone.innerHTML = `<div class="alerte">Scan impossible : ${A().esc(e.message)}<br>${lib ? "Vérifie ta connexion internet." : "Autorise l'appareil photo (Réglages iPhone › Safari › Appareil photo)."} Tu peux aussi saisir le code (les chiffres sous le code-barres) :</div>
        <div class="ligne"><input id="code-main2" inputmode="numeric" placeholder="3017620422003"><button class="bouton petit" id="ok-code2" style="flex:none">OK</button></div>`;
      A().$("#ok-code2").onclick = () => { const c = A().$("#code-main2").value.replace(/\D/g, ""); if (c.length >= 8) { zone.innerHTML = ""; surCode(c); } };
    }
  }
  function arreterScan() { if (scan) { scan.actif = false; try { scan.stop(); } catch (e) {} scan = null; } }
  window.addEventListener("hashchange", arreterScan);

  // ---------------- Carte de l'accueil ----------------
  async function carteAccueil(el) {
    if (!el) return;
    try {
      const d = await donneesJour(A().aujourdhui());
      el.innerHTML = `<h3 class="titre-ico">${I("tools-kitchen-2")} Calories du jour</h3>
        <div class="ligne"><div><div class="moyen">${kcalFmt(Math.max(0, d.restant))}</div><div class="doux">${d.restant < 0 ? "kcal de dépassement : " + kcalFmt(-d.restant) : "kcal restantes"}</div></div>
        <div style="text-align:right"><div class="doux">Mangé ${kcalFmt(d.mange)}</div><div class="doux">Sport +${kcalFmt(d.brule)}</div><div class="doux">Objectif ${kcalFmt(d.objectif.valeur)}</div></div></div>`;
    } catch (e) {
      el.innerHTML = `<h3 class="titre-ico">${I("tools-kitchen-2")} Calories du jour</h3><div class="doux">Suivi des repas à activer (mise à jour SQL).</div>`;
    }
  }

    // ouvrir le journal d'un jour précis (depuis l'analyse de la semaine)
  function ouvrirJour(date) { dateJour = date; yJour = null; if (location.hash === "#repas") afficher(); else location.hash = "#repas"; }

  window.EcranRepas = { ouvrirJour, lancerScan, arreterScan, afficher, carteAccueil, donneesJour, ciqual, chercherCiqual, depuisOFF, chercherOFF, produitParCode, qteTexte, ouvrirAjout: (r) => ouvrirAjout(r) };
})();

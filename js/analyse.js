// =====================================================================
//  ANALYSE DES REPAS : note de chaque repas, bilan du jour, tendance
//  de la semaine. Tout est calculé dans l'appli, à partir du journal :
//    - familles d'aliments de la table Ciqual (légumes, fruits,
//      féculents, protéines, produits sucrés…) et fibres Ciqual
//    - pour les plats de « Ma semaine » : les ingrédients de la recette
//    - pour les produits du commerce / saisies rapides : le nom
//  Conseils pensés pour la perte de poids (soir sans féculent).
// =====================================================================

(function () {
  const A = () => window.AppAPI;
  const RC = () => window.RECETTES;
  const PARTS = { petit_dej: 25, dejeuner: 35, diner: 30, collation: 10 };
  const PARTS_PERTE = { petit_dej: 25, dejeuner: 40, diner: 25, collation: 10 };
  const NOMS = { petit_dej: "Petit-déjeuner", dejeuner: "Déjeuner", diner: "Dîner", collation: "Collations" };
  const PRINCIPAL = new Set(["dejeuner", "diner"]);
  const PORTION_FL = 80;          // 1 portion de fruits ou légumes = 80 g
  const FIBRES_JOUR = 30;         // g de fibres conseillés par jour
  const PROT_PAR_KG = 1.4;        // g de protéines par kg, en perte de poids

  const norm = (t) => String(t || "").toLowerCase().replace(/œ/g, "oe").replace(/’/g, "'").normalize("NFD").replace(/[̀-ͯ]/g, "");
  const r1 = (v) => Math.round((v || 0) * 10) / 10;
  const nb = (v) => Math.round(v || 0).toLocaleString("fr-FR");
  const perte = () => A().etat.profil?.pref_repas?.perte !== false;

  // ---------------- Familles d'aliments ----------------
  // famille d'après le groupe Ciqual
  function familleCiqual(g, nom) {
    if (!g) return null;
    if (g === "0201" || g === "0101" || g === "0102") return "legume";
    if (g === "0204") return /compote|sirop|confit|sec(he)?s?\b|au sirop/.test(norm(nom)) ? "fruit_sucre" : "fruit";
    if (["0202", "0203", "0301", "0302", "0304", "0305"].includes(g)) return "feculent";
    if (g === "0707") return "feculent_sucre";
    if (g.startsWith("04")) return "proteine";
    if (g === "0501" || g === "0502" || g === "0503") return "laitier";
    if (g === "0504" || g.startsWith("09") || g === "0205" || g === "0303") return "gras";
    if (g === "0602") return "boisson";
    if (g === "0603") return "alcool";
    if (g === "0601") return "eau";
    if (g.startsWith("07") || g.startsWith("08")) return "sucre";
    if (["0103", "0104", "0105", "0106"].includes(g)) return "plat";
    return "autre";
  }
  // famille d'après le nom (produits du commerce, saisies rapides)
  const MOTS = [
    ["eau", /^eau\b|eau minerale|eau gazeuse|eau petillante/],
    ["alcool", /\bbiere|\bvin\b|whisky|\brhum|aperitif|pastis|cidre|champagne|vodka|ricard|\bgin\b/],
    ["boisson", /coca|soda|limonade|\bjus\b|nectar|ice tea|sirop|orangina|fanta|sprite|oasis|schweppes|boisson|red bull|monster|cafe|the\b|\bthe |infusion/],
    ["sucre", /chocolat|bonbon|gateau|biscuit|cookie|glace|brioche|croissant|confiture|nutella|pate a tartiner|\bsucre|\bmiel|dessert|tarte|beignet|viennoiserie|madeleine|gaufre|crepe sucree|donut|muffin|barre|kinder|twix|mars|snickers|bounty|m&m|haribo|creme dessert|flan|tiramisu|patisserie|eclair|macaron/],
    ["legume", /salade|carotte|courgette|brocoli|haricots? verts?|epinard|tomate|ratatouille|poivron|\bchou|legume|concombre|aubergine|poireau|soupe|veloute|crudites|champignon|radis|betterave|endive|potage|gaspacho/],
    ["fruit", /pomme(?! de terre)|banane|orange|kiwi|poire|clementine|mandarine|fraise|framboise|myrtille|\bfruit|compote|raisin|ananas|mangue|peche|abricot|cerise|melon|pasteque|prune/],
    ["feculent", /\bpates|spaghetti|tagliatelle|\briz\b|\bpain|semoule|quinoa|boulgour|pomme de terre|patate|frites|puree|lentilles|pois chiches|gnocchi|tortilla|\bwrap|baguette|cereales|muesli|flocons|couscous|galette|crackers|biscotte/],
    ["laitier", /yaourt|fromage|skyr|lait\b|\blait |petit suisse|faisselle|kefir|emmental|comte|camembert|mozzarella/],
    ["proteine", /poulet|dinde|\bboeuf|\bporc|jambon|steak|saumon|thon|cabillaud|poisson|\boeuf|crevette|tofu|\bveau|agneau|canard|merlu|colin|sardine|maquereau|escalope|filet|blanc de|lardons|saucisse/],
    ["plat", /pizza|burger|sandwich|kebab|quiche|lasagne|hachis|tacos|sushi|plat|croque|panini|bowl/],
  ];
  const ZERO = /zero|light|sans sucre|0 ?%|diet/;
  function familleNom(nom) {
    const n = norm(nom);
    for (const [f, re] of MOTS) if (re.test(n)) return f;
    return "autre";
  }

  // ---------------- Détail d'un aliment du journal ----------------
  // { g, kcal, p, gl, l, fib (null si inconnu), leg, fru, fec, sucreKcal, boissonSucree, alcoolKcal, familles }
  function detailEntree(e, ciq, plats) {
    const kcal = Number(e.kcal) || 0, g = Number(e.quantite_g) || 0;
    const d = { nom: e.nom, g, kcal, p: Number(e.proteines) || 0, gl: Number(e.glucides) || 0, l: Number(e.lipides) || 0,
      fib: null, leg: 0, fru: 0, fec: 0, sucreKcal: 0, boissonSucree: 0, alcoolKcal: 0, gras: 0, familles: new Set(), source: e.source };
    const ajouter = (fam, grammes, kc, fib100) => {
      d.familles.add(fam);
      if (fib100 != null && grammes) d.fib = (d.fib || 0) + (fib100 * grammes) / 100;
      if (fam === "legume") d.leg += grammes;
      else if (fam === "fruit") d.fru += grammes;
      else if (fam === "fruit_sucre") { d.fru += grammes / 2; d.sucreKcal += kc / 2; }
      else if (fam === "feculent") d.fec += grammes;
      else if (fam === "feculent_sucre") { d.fec += grammes; d.sucreKcal += kc / 2; }
      else if (fam === "sucre") d.sucreKcal += kc;
      else if (fam === "boisson") { if (grammes ? kc / grammes > 0.15 : kc > 40) { d.boissonSucree += kc; d.sucreKcal += kc; } }
      else if (fam === "alcool") d.alcoolKcal += kc;
      else if (fam === "gras") d.gras += kc;
    };
    // plat de « Ma semaine » : on regarde les ingrédients de la recette
    if (e.source === "recette" && RC()) {
      const r = RC().RECETTES.find((x) => x.id === e.code);
      if (r && ciq) {
        const ss = e.nom !== r.nom;   // version « sans féculent » du soir
        let lignes = Object.entries(r.ing).map(([id, gr]) => {
          const ing = RC().INGREDIENTS[id], al = ing && ciq.parCode[String(ing[1])];
          const fam = al ? familleCiqual(ciq.groupes[al.groupe]?.[0], al.nom) : familleNom(ing?.[0]);
          return { id, gr, al, fam: id.startsWith("pain") ? "feculent" : fam };
        });
        if (ss) lignes = lignes.filter((x) => x.fam !== "feculent");
        const tot = lignes.reduce((t, x) => t + x.gr, 0) || 1;
        const kTot = lignes.reduce((t, x) => t + ((x.al?.kcal100 || 0) * x.gr) / 100, 0) || 1;
        // si le féculent a été retiré, la recette en a remplacé une partie par des légumes
        const f = (g || tot) / tot;
        lignes.forEach((x) => ajouter(x.fam, x.gr * f, (kcal * ((x.al?.kcal100 || 0) * x.gr) / 100) / kTot, x.al ? x.al.fib100 : null));
        return d;
      }
    }
    // plat maison : ses ingrédients, au prorata du poids mangé
    const plat = e.source === "maison" && plats?.[e.code];
    if (plat && ciq && plat.ingredients?.length) {
      const tot = plat.ingredients.reduce((t, x) => t + (Number(x.g) || 0), 0) || 1;
      const kTot = plat.ingredients.reduce((t, x) => t + ((x.kcal100 || 0) * (Number(x.g) || 0)) / 100, 0) || 1;
      const poids = Number(plat.poids_cuit) || tot, f = (g || 0) / poids;
      plat.ingredients.forEach((x) => {
        const al = x.source === "ciqual" ? ciq.parCode[String(x.code)] : null;
        let fam = al ? familleCiqual(ciq.groupes[al.groupe]?.[0], al.nom) : familleNom(x.nom);
        if (fam === "boisson" && ZERO.test(norm(x.nom))) fam = "eau";
        const kc = (kcal * (((x.kcal100 || 0) * (Number(x.g) || 0)) / 100)) / kTot;
        ajouter(fam, (Number(x.g) || 0) * f, kc, al ? al.fib100 : null);
      });
      return d;
    }
    if (e.source === "ciqual" && ciq) {
      const al = ciq.parCode[String(e.code)];
      if (al) { ajouter(familleCiqual(ciq.groupes[al.groupe]?.[0], al.nom), g, kcal, al.fib100); return d; }
    }
    // produit du commerce ou saisie rapide : d'après le nom
    let fam = familleNom(e.nom);
    if (fam === "boisson" && ZERO.test(norm(e.nom))) fam = "eau";
    // sans poids connu (saisie rapide), on estime un poids raisonnable pour les fruits et légumes
    const grammes = g || (fam === "legume" || fam === "fruit" ? 150 : 0);
    ajouter(fam, grammes, kcal, null);
    if (fam === "plat") { d.leg += grammes * 0.2; d.fec += grammes * 0.25; }
    return d;
  }

  // ---------------- Note d'un repas ----------------
  // renvoie { note /10, niveau, kcal, cible, plus: [...], moins: [...] }
  function analyserRepas(type, entrees, ctx) {
    const det = entrees.map((e) => detailEntree(e, ctx.ciq, ctx.plats));
    const s = (k) => det.reduce((t, x) => t + (x[k] || 0), 0);
    const kcal = s("kcal"), p = s("p"), l = s("l"), leg = s("leg"), fru = s("fru"), fec = s("fec"), sucre = s("sucreKcal"), boisson = s("boissonSucree"), alcool = s("alcoolKcal");
    const fibConnu = det.some((x) => x.fib != null), fib = s("fib");
    const parts = ctx.perte ? PARTS_PERTE : PARTS;
    const cible = Math.round((ctx.objectif * parts[type]) / 100);
    const plus = [], moins = [];
    let note = 10;
    const principal = PRINCIPAL.has(type);
    if (!kcal) return null;

    // calories par rapport à la place du repas dans la journée
    const ratio = kcal / Math.max(cible, 1);
    if (ratio > 1.5) { note -= 3; moins.push(`Très copieux : ${nb(kcal)} kcal pour environ ${nb(cible)} conseillées à ce repas.`); }
    else if (ratio > 1.2) { note -= 1.5; moins.push(`Un peu copieux : ${nb(kcal)} kcal pour environ ${nb(cible)} conseillées.`); }
    else if (ratio >= 0.6 || !principal) plus.push(`Bonne quantité : ${nb(kcal)} kcal (environ ${nb(cible)} conseillées).`);

    // protéines (rassasient et protègent les muscles pendant la perte de poids)
    const pMin = principal ? 20 : type === "petit_dej" ? 10 : 0;
    if (pMin) {
      if (p < pMin * 0.6) { note -= 2; moins.push(`Peu de protéines (${nb(p)} g) : ajoute viande, poisson, œufs, tofu ou un laitage pour tenir jusqu'au prochain repas.`); }
      else if (p < pMin) { note -= 0.5; moins.push(`Protéines un peu justes (${nb(p)} g, ${pMin} g visés).`); }
      else plus.push(`Bonne dose de protéines (${nb(p)} g).`);
    }

    // légumes
    if (principal) {
      if (leg < 50) { note -= 2; moins.push("Pas ou très peu de légumes : vise une demi-assiette de légumes."); }
      else if (leg < 150) { note -= 0.5; moins.push(`Un peu de légumes (${nb(leg)} g) : 150 g ou plus, c'est mieux.`); }
      else plus.push(`Belle part de légumes (${nb(leg)} g).`);
    }
    if (fru >= 80 && !principal) plus.push("Un fruit : vitamines et fibres.");

    // le soir sans féculent (perte de poids)
    if (type === "diner" && ctx.perte && fec >= 40) { note -= 1.5; moins.push(`Féculents le soir (${nb(fec)} g) : pour perdre du poids, remplace-les par des légumes.`); }
    else if (type === "diner" && ctx.perte && leg >= 100) plus.push("Soir sans féculent : parfait pour ta perte de poids.");

    // produits sucrés, boissons sucrées, alcool
    const partSucre = (sucre - boisson) / kcal;   // la boisson sucrée a déjà son propre conseil
    if (boisson > 0) { note -= 1.5; moins.push(`Boisson sucrée (${nb(boisson)} kcal) : préfère l'eau, l'eau pétillante ou une version zéro.`); }
    if (partSucre > 0.3) { note -= 2; moins.push(`Beaucoup de sucré : ${nb(sucre - boisson)} kcal sur ${nb(kcal)} (viennoiserie, biscuits, chocolat…).`); }
    else if (partSucre > 0.12) { note -= 1; moins.push(`Une part de sucré (${nb(sucre - boisson)} kcal) : garde-la petite.`); }
    if (alcool > 0) { note -= 1; moins.push(`Alcool (${nb(alcool)} kcal) : ce sont des calories qui ne rassasient pas.`); }

    // gras
    const partGras = (l * 9) / kcal;
    if (kcal > 150 && partGras > 0.45) { note -= 1.5; moins.push(`Repas gras (${Math.round(partGras * 100)} % des calories) : moins d'huile, de beurre, de fromage ou de sauce.`); }

    // fibres
    if (principal && fibConnu && fib >= 7) plus.push(`Riche en fibres (${nb(fib)} g).`);

    note = Math.max(0, Math.min(10, Math.round(note * 2) / 2));
    return { type, note, niveau: niveau(note), kcal, cible, p, leg, fru, fec, fib: fibConnu ? fib : null, sucre, plus, moins, det };
  }
  function niveau(note) {
    return note >= 7.5 ? { cle: "bien", nom: "Équilibré", couleur: "#16a34a" } : note >= 5 ? { cle: "moyen", nom: "Correct", couleur: "#e08a00" } : { cle: "revoir", nom: "À revoir", couleur: "#dc2626" };
  }

  // ---------------- Bilan d'une journée ----------------
  // entrees : journal du jour ; options : { objectif (kcal du jour avec le sport), poids, date }
  function analyserJour(entrees, ctx) {
    const repas = ["petit_dej", "dejeuner", "diner", "collation"]
      .map((t) => analyserRepas(t, entrees.filter((e) => e.repas === t), ctx)).filter(Boolean);
    if (!repas.length) return null;
    const s = (k) => repas.reduce((t, x) => t + (x[k] || 0), 0);
    const kcal = s("kcal"), p = s("p"), fl = s("leg") + s("fru"), sucre = s("sucreKcal") || s("sucre");
    const fibConnu = repas.some((x) => x.fib != null), fib = repas.reduce((t, x) => t + (x.fib || 0), 0);
    // note du jour : moyenne des repas, pondérée par leurs calories
    let note = repas.reduce((t, x) => t + x.note * x.kcal, 0) / Math.max(kcal, 1);
    const conseils = [];
    const protCible = ctx.poids ? Math.round(ctx.poids * PROT_PAR_KG) : null;
    const termine = ctx.date < A().aujourdhui();
    if (kcal > ctx.budget * 1.1) { note -= 1.5; conseils.push(`Journée au-dessus de ton budget (${nb(kcal)} kcal pour ${nb(ctx.budget)}).`); }
    if (protCible && p < protCible * 0.7 && (termine || repas.some((x) => x.type === "diner"))) { note -= 1; conseils.push(`Protéines du jour : ${nb(p)} g sur ${protCible} g visés. Ajoute-en à chaque repas (œufs, skyr, poulet, thon, lentilles).`); }
    const portions = fl / PORTION_FL;
    if ((termine || repas.some((x) => x.type === "diner")) && portions < 3) { note -= 0.5; conseils.push(`${portions < 1 ? "Moins d'une portion" : nb(Math.floor(portions)) + " portion" + (portions >= 2 ? "s" : "")} de fruits et légumes : vise 5 (une portion = 80 g, un fruit ou une demi-assiette de légumes).`); }
    if (sucre > kcal * 0.1 && kcal > 0) conseils.push(`Produits sucrés : ${nb(sucre)} kcal aujourd'hui (${Math.round((sucre / kcal) * 100)} % de tes calories, 10 % maximum conseillés).`);
    // conseils des repas, du plus pénalisant au moins pénalisant
    repas.slice().sort((a, b) => a.note - b.note).forEach((x) => x.moins.slice(0, 1).forEach((m) => conseils.push(`${NOMS[x.type]} : ${m.charAt(0).toLowerCase() + m.slice(1)}`)));
    note = Math.max(0, Math.min(10, Math.round(note * 2) / 2));
    return { note, niveau: niveau(note), repas, kcal, p, protCible, portions, fib: fibConnu ? fib : null, sucre, conseils: [...new Set(conseils)].slice(0, 4) };
  }

  // ---------------- Contexte commun ----------------
  let ciqCache = null;
  async function preparer() {
    if (ciqCache) return ciqCache;
    const d = await window.EcranRepas.ciqual();
    d.parCode ||= Object.fromEntries(d.liste.map((a) => [a.code, a]));
    return (ciqCache = d);
  }
  async function contexte(date, budget) {
    const { etat, stats } = A();
    const s = stats();
    const objectif = window.Calories.objectif(etat.profil, s.actuel).valeur;
    // les cibles des repas suivent le budget du jour (objectif + sport compté)
    let plats = {};
    try { plats = Object.fromEntries(((await window.EcranPlats?.lister()) || []).map((p) => [String(p.id), p])); } catch (e) {}
    return { plats, ciq: await preparer(), perte: perte(), objectif: budget || objectif, budget: budget || objectif, poids: Number(etat.profil.poids_objectif) || s.actuel, date };
  }

  // ================================================================
  //  AFFICHAGE
  // ================================================================
  const esc = (t) => A().esc(t);
  const noteTxt = (n) => n.toLocaleString("fr-FR");
  const pastille = (a) => `<span class="analyse-pastille" style="--c:${a.niveau.couleur}">${noteTxt(a.note)}<small>/10</small></span>`;

  // ligne sous un repas du journal : pastille + niveau, touche pour le détail
  function ligneRepas(a) {
    if (!a) return "";
    return `<button class="analyse-repas" data-analyse-repas="${a.type}" aria-expanded="false">
        ${pastille(a)}<span class="analyse-niveau" style="color:${a.niveau.couleur}">${a.niveau.nom}</span>
        <span class="doux" style="flex:1;text-align:right">${a.moins.length ? a.moins.length + " conseil" + (a.moins.length > 1 ? "s" : "") : "Rien à redire"} ▾</span>
      </button>
      <div class="analyse-detail" data-detail-repas="${a.type}" hidden>${detailRepas(a)}</div>`;
  }
  function detailRepas(a) {
    return `${a.plus.map((t) => `<div class="analyse-point plus">${I("check", 16)}<span>${esc(t)}</span></div>`).join("")}
      ${a.moins.map((t) => `<div class="analyse-point moins">${I("bulb", 16)}<span>${esc(t)}</span></div>`).join("")}
      <div class="analyse-chiffres doux">Protéines ${nb(a.p)} g · Légumes ${nb(a.leg)} g · Fruits ${nb(a.fru)} g${a.fib != null ? ` · Fibres ${nb(a.fib)} g` : ""}</div>`;
  }
  // jauge simple : valeur / cible
  function jauge(titre, val, cible, unite, sens = "plus") {
    const pct = Math.min(100, (val / Math.max(cible, 1)) * 100);
    const ok = sens === "plus" ? val >= cible * 0.9 : val <= cible;
    return `<div class="analyse-jauge"><div class="ligne"><span>${titre}</span><span class="doux"><b>${unite === "portions" ? noteTxt(Math.round(val * 2) / 2) : nb(val)}</b> / ${nb(cible)} ${unite}</span></div>
      <div class="barre-budget ${sens === "moins" && !ok ? "depasse" : ""}"><div style="width:${pct}%;${sens === "plus" && !ok ? "background:#e08a00" : ""}"></div></div></div>`;
  }
  function carteJour(j, titre = "Analyse de la journée") {
    if (!j) return `<div class="carte analyse-carte"><h3 class="titre-ico" style="margin:0">${I("chart-line")} ${titre}</h3><p class="doux" style="margin:8px 0 0">Note tes repas : chacun recevra une note sur 10 et des conseils.</p></div>`;
    return `<div class="carte analyse-carte">
      <div class="ligne"><h3 class="titre-ico" style="margin:0">${I("chart-line")} ${titre}</h3>${pastille(j)}</div>
      <div class="analyse-niveau" style="color:${j.niveau.couleur};margin:2px 0 8px">${j.niveau.nom}</div>
      ${j.protCible ? jauge("Protéines", j.p, j.protCible, "g") : ""}
      ${jauge("Fruits et légumes", j.portions, 5, "portions")}
      ${j.fib != null ? jauge("Fibres", j.fib, FIBRES_JOUR, "g") : ""}
      ${jauge("Produits sucrés", j.sucre, Math.max(1, j.kcal * 0.1), "kcal", "moins")}
      ${j.conseils.length ? `<h4 style="margin:12px 0 4px">Conseils</h4>${j.conseils.map((t) => `<div class="analyse-point moins">${I("bulb", 16)}<span>${esc(t)}</span></div>`).join("")}`
        : `<div class="analyse-point plus">${I("check", 16)}<span>Journée bien équilibrée, continue comme ça.</span></div>`}
      <a class="bouton petit secondaire" href="#analyse" style="margin-top:12px">${I("calendar-week", 18)} Ma semaine en un coup d'œil</a>
    </div>`;
  }
  function brancher(racine, analyse) {
    racine.querySelectorAll("[data-analyse-repas]").forEach((b) => (b.onclick = () => {
      const d = racine.querySelector(`[data-detail-repas="${b.dataset.analyseRepas}"]`);
      d.hidden = !d.hidden; b.setAttribute("aria-expanded", String(!d.hidden));
    }));
  }

  // ---------------- Écran « Ma semaine en un coup d'œil » ----------------
  async function ecranSemaine() {
    const { ecran, aujourdhui, ajouterJours, dateFr } = A();
    ecran.innerHTML = `<div class="ligne" style="margin:8px 0 12px"><a class="bouton petit secondaire lien-retour retour-page" tabindex="-1" aria-hidden="true" href="#repas" style="flex:none">‹ Retour</a><b>Analyse de la semaine</b><span></span></div>
      <p class="doux centre">Analyse en cours…</p>`;
    const fin = aujourdhui(), debut = ajouterJours(fin, -6);
    let entrees;
    try { entrees = await A().DB.entreesPeriode(debut); }
    catch (e) { ecran.querySelector("p").textContent = "Analyse impossible : " + e.message; return; }
    if (location.hash.slice(1) !== "analyse") return;
    const jours = [];
    for (let i = 0; i < 7; i++) {
      const date = ajouterJours(debut, i);
      const ctx = await contexte(date);
      jours.push({ date, a: analyserJour(entrees.filter((e) => e.date === date), ctx) });
    }
    const notes = jours.filter((j) => j.a);
    const moyenne = notes.length ? Math.round((notes.reduce((t, j) => t + j.a.note, 0) / notes.length) * 2) / 2 : null;
    // conseils qui reviennent le plus (par thème)
    const THEMES = [
      ["Pas assez de légumes", /legume/], ["Protéines trop justes", /proteines/], ["Féculents le soir", /feculents le soir/],
      ["Boissons sucrées", /boisson sucree/], ["Trop de sucré", /sucre/], ["Repas trop copieux", /copieux|au-dessus/], ["Repas trop gras", /gras/], ["Alcool", /alcool/],
    ];
    const compte = {};
    notes.forEach((j) => {
      const vus = new Set();
      [...j.a.conseils, ...j.a.repas.flatMap((r) => r.moins)].forEach((c) => { const t = THEMES.find(([, re]) => re.test(norm(c))); if (t) vus.add(t[0]); });
      vus.forEach((t) => (compte[t] = (compte[t] || 0) + 1));
    });
    const top = Object.entries(compte).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const moy = (k) => notes.length ? notes.reduce((t, j) => t + (j.a[k] || 0), 0) / notes.length : 0;
    const prot = notes[0]?.a.protCible;
    ecran.innerHTML = `<div class="ligne" style="margin:8px 0 12px"><a class="bouton petit secondaire lien-retour retour-page" tabindex="-1" aria-hidden="true" href="#repas" style="flex:none">‹ Retour</a><b>Analyse de la semaine</b><span></span></div>
      ${moyenne == null ? `<div class="carte"><p class="doux" style="margin:0">Aucun repas noté ces 7 derniers jours.</p></div>` : `
      <div class="carte analyse-carte">
        <div class="ligne"><h3 style="margin:0">Note moyenne</h3>${pastille({ note: moyenne, niveau: niveau(moyenne) })}</div>
        <p class="doux" style="margin:4px 0 0">Sur ${notes.length} jour${notes.length > 1 ? "s" : ""} avec des repas notés.</p>
        <div class="analyse-semaine">${jours.map((j) => `<button class="analyse-jour" data-date="${j.date}" ${j.a ? "" : "disabled"}>
            <span class="doux">${esc(dateFr(j.date, { weekday: "short" }).replace(".", ""))}</span>
            ${j.a ? `<span class="analyse-pastille petite" style="--c:${j.a.niveau.couleur}">${noteTxt(j.a.note)}</span>` : `<span class="analyse-pastille petite vide">–</span>`}
          </button>`).join("")}</div>
      </div>
      <div class="carte">
        <h3 style="margin-top:0">En moyenne par jour</h3>
        ${prot ? jauge("Protéines", moy("p"), prot, "g") : ""}
        ${jauge("Fruits et légumes", moy("portions"), 5, "portions")}
        ${notes.some((j) => j.a.fib != null) ? jauge("Fibres", moy("fib"), FIBRES_JOUR, "g") : ""}
        <p class="doux" style="margin:8px 0 0">${nb(moy("kcal"))} kcal mangées par jour en moyenne.</p>
      </div>
      <div class="carte">
        <h3 style="margin-top:0">À travailler en priorité</h3>
        ${top.length ? top.map(([t, n]) => `<div class="analyse-point moins">${I("bulb", 16)}<span><b>${t}</b> : ${n} jour${n > 1 ? "s" : ""} sur ${notes.length}</span></div>`).join("")
          : `<div class="analyse-point plus">${I("check", 16)}<span>Rien qui revient souvent cette semaine</span></div>`}
      </div>`}
      <p class="doux centre" style="font-size:.75rem">Analyse indicative calculée par l'appli (familles d'aliments Ciqual, recettes de Ma semaine).<br>Elle ne remplace pas l'avis d'un médecin ou d'un diététicien.</p>`;
    A().$$("[data-date]").forEach((b) => (b.onclick = () => { window.EcranRepas.ouvrirJour(b.dataset.date); }));
  }

  window.Analyse = { analyserRepas, analyserJour, contexte, preparer, ligneRepas, carteJour, brancher, ecranSemaine, detailEntree, familleNom };
})();

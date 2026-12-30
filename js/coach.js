// =====================================================================
//  CONSEILS NUTRITION : conseil du jour, hydratation, défis de la semaine
//  - Conseil du jour : d'après les repas d'hier (analyse de js/analyse.js)
//  - Eau : objectif par jour, bouton « + un verre » (sante_jour.eau_ml)
//  - Défis : suivis automatiquement avec le journal des repas
//  Réglages dans Moi › Repas & goûts (profils.pref_repas.coach)
// =====================================================================

(function () {
  const A = () => window.AppAPI;
  const VERRE = 250;   // ml
  const PAR_DEFAUT = { conseil: true, eau: true, eau_obj: 1500, defis: ["legumes5", "zero_soda", "eau"] };
  const reglages = (p) => ({ ...PAR_DEFAUT, ...((p || A().etat.profil)?.pref_repas?.coach || {}) });
  const nb = (v) => Math.round(v || 0).toLocaleString("fr-FR");
  const litres = (ml) => (Math.round((ml || 0) / 50) * 50 / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " L";
  const esc = (t) => A().esc(t);

  // ---------------- Eau ----------------
  const eauDu = (date) => {
    const s = (A().etat.sante || []).find((x) => x.date === date);
    return s && s.eau_ml != null ? Number(s.eau_ml) : null;
  };
  async function ajouterEau(date, ml) {
    const v = await A().DB.ajouterEau(date, ml);
    const etat = A().etat;
    etat.sante ||= [];
    let s = etat.sante.find((x) => x.date === date);
    if (!s) { s = { date, pas: null }; etat.sante.push(s); etat.sante.sort((a, b) => a.date.localeCompare(b.date)); }
    s.eau_ml = v;
    return v;
  }
  function carteEau(date) {
    const r = reglages(), bu = eauDu(date) || 0, obj = r.eau_obj;
    const n = Math.max(Math.ceil(obj / VERRE), Math.ceil(bu / VERRE));
    const pleins = Math.floor(bu / VERRE);
    const verres = Array.from({ length: Math.min(n, 16) }, (_, i) => `<span class="verre ${i < pleins ? "plein" : ""}">${I("droplet", 20)}</span>`).join("");
    return `<div class="carte coach-eau" id="coach-eau">
      <div class="coach-tete"><h3 class="titre-ico" style="margin:0">${I("droplet")} Eau</h3><span class="doux"><b>${litres(bu)}</b> / ${litres(obj)}</span></div>
      <div class="verres" aria-label="${pleins} verres bus">${verres}</div>
      <div class="ligne" style="margin-top:12px;gap:8px">
        <button class="bouton petit secondaire" data-eau="-1" style="flex:none" ${bu ? "" : "disabled"} aria-label="Retirer un verre">${I("minus", 18)}</button>
        <button class="bouton petit" data-eau="1">${I("plus", 18)} Un verre (25 cl)</button>
      </div>
      ${bu >= obj ? `<div class="doux" style="margin-top:8px">Objectif atteint</div>` : ""}
    </div>`;
  }
  function brancherEau(racine, date, apres) {
    racine.querySelectorAll("[data-eau]").forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try {
        await ajouterEau(date, Number(b.dataset.eau) * VERRE);
        const c = racine.querySelector("#coach-eau");
        if (c) { c.outerHTML = carteEau(date); brancherEau(racine, date, apres); }
        apres && apres();
      } catch (e) { A().toast(e.message, 5000); b.disabled = false; }
    }));
  }

  // ---------------- Analyse d'une journée (avec ce qui manque à analyse.js) ----------------
  async function bilanDu(date, entrees) {
    const An = window.Analyse;
    if (!entrees.length) return null;
    const a = An.analyserJour(entrees, await An.contexte(date));
    if (!a) return null;
    const det = a.repas.flatMap((r) => r.det || []);
    a.boissonSucree = det.reduce((t, x) => t + (x.boissonSucree || 0), 0);
    a.alcool = det.reduce((t, x) => t + (x.alcoolKcal || 0), 0);
    const diner = a.repas.find((r) => r.type === "diner");
    a.diner = !!diner;
    a.fecSoir = diner ? diner.fec : 0;
    return a;
  }

  // ---------------- Conseil du jour ----------------
  // conseils généraux quand il n'y a rien à dire sur hier (un par jour, en boucle)
  const ASTUCES = [
    "Commence le déjeuner par une crudité ou une soupe : tu manges plus de légumes et tu as moins faim pour la suite.",
    "Mets des protéines au petit-déjeuner (œufs, skyr, fromage blanc, jambon) : la faim arrive beaucoup moins vite dans la matinée.",
    "Garde une bouteille d'eau sur ton poste de travail : boire régulièrement aide aussi à ne pas confondre soif et faim.",
    "Pour le goûter, un fruit et un yaourt nature tiennent mieux qu'un biscuit, pour les mêmes calories.",
    "Mange lentement : le cerveau met environ 20 minutes à sentir qu'on est rassasié.",
    "Remplis la moitié de ton assiette de légumes, un quart de protéines, un quart de féculents (le midi).",
    "Les légumes surgelés nature sont aussi bons que les frais, et toujours prêts pour le soir.",
    "Pèse l'huile au moins une fois : une cuillère à soupe, c'est 90 kcal. Une cuillère à café suffit souvent pour la poêle.",
    "Envie de sucré après le repas ? Un fruit ou un carré de chocolat noir, puis on passe à autre chose.",
    "Prépare ta gamelle la veille au soir : on craque beaucoup moins sur la boulangerie le midi.",
    "Les sauces industrielles cachent beaucoup de sucre et de gras : moutarde, citron, épices et herbes font le travail.",
    "Une boisson sucrée de 33 cl, c'est environ 7 morceaux de sucre. L'eau pétillante avec du citron est une bonne alternative.",
  ];
  function astuce(date) {
    const j = Math.floor(new Date(date + "T12:00:00").getTime() / 86400000);
    return ASTUCES[j % ASTUCES.length];
  }
  // choisit LE conseil le plus utile d'après hier (le plus gros écart à la cible)
  function choisirConseil(a, eauHier, r, date) {
    if (!a) return { titre: "Astuce du jour", texte: astuce(date), source: null };
    const cands = [];
    const perte = A().etat.profil?.pref_repas?.perte !== false;
    if (a.boissonSucree > 0) cands.push([3, `Hier, ${nb(a.boissonSucree)} kcal de boissons sucrées. Aujourd'hui, essaie l'eau pétillante avec une rondelle de citron, ou une version zéro.`]);
    if (a.protCible && a.p < a.protCible * 0.8) cands.push([2 + (1 - a.p / a.protCible) * 3, `Hier, ${nb(a.p)} g de protéines sur ${a.protCible} g visés. Aujourd'hui, mets-en à chaque repas : 2 œufs ou un skyr le matin, une portion de viande, poisson ou légumineuses le midi et le soir.`]);
    if (a.portions < 4) cands.push([2 + (1 - a.portions / 5) * 3, `Hier, ${a.portions < 1 ? "moins d'une portion" : nb(Math.floor(a.portions)) + " portion" + (a.portions >= 2 ? "s" : "")} de fruits et légumes sur 5. Astuce : une crudité en entrée le midi, un fruit au goûter et des légumes le soir, et tu y es presque.`]);
    if (r.eau && eauHier != null && eauHier < r.eau_obj * 0.7) cands.push([2 + (1 - eauHier / r.eau_obj) * 2, `Hier, ${litres(eauHier)} d'eau sur ${litres(r.eau_obj)}. Bois un verre à chaque repas et un à chaque pause : c'est déjà 6 verres.`]);
    if (a.kcal && a.sucre > a.kcal * 0.1) cands.push([2 + Math.min(2, (a.sucre / a.kcal - 0.1) * 10), `Hier, ${nb(a.sucre)} kcal de produits sucrés (${Math.round((a.sucre / a.kcal) * 100)} % de tes calories, 10 % maximum conseillés). Aujourd'hui, remplace un biscuit ou une viennoiserie par un fruit ou un yaourt nature.`]);
    if (perte && a.diner && a.fecSoir >= 40) cands.push([2.5, `Hier soir, ${nb(a.fecSoir)} g de féculents. Pour perdre du poids, ce soir remplace le riz, les pâtes ou le pain par une double part de légumes.`]);
    if (a.alcool > 0) cands.push([2, `Hier, ${nb(a.alcool)} kcal d'alcool : ce sont des calories qui ne rassasient pas et donnent envie de grignoter. Une journée sans aujourd'hui ?`]);
    cands.sort((x, y) => y[0] - x[0]);
    if (cands.length) return { titre: "Conseil du jour", texte: cands[0][1], source: a };
    return { titre: "Conseil du jour", texte: `Hier, journée bien équilibrée (${a.note.toLocaleString("fr-FR")}/10). Garde le même rythme. ${astuce(date)}`, source: a, bien: true };
  }
  function carteConseil(c) {
    return `<div class="carte coach-conseil">
      <div class="ligne-ico" style="align-items:flex-start"><div class="ico-tuile t-indigo">${I("bulb", 22)}</div>
        <div style="flex:1;min-width:0"><b>${c.titre}</b><div style="margin-top:2px;line-height:1.45">${esc(c.texte)}</div>
        ${c.source ? `<a class="doux" href="#analyse" style="display:inline-block;margin-top:8px">D'après tes repas d'hier · voir&nbsp;l'analyse&nbsp;›</a>` : ""}</div></div>
    </div>`;
  }

  // ---------------- Défis de la semaine ----------------
  // test(a, jour) → true (réussi) / false (raté) ; a = bilan du jour (null si rien noté)
  const DEFIS = [
    { id: "legumes5", nom: "5 fruits et légumes par jour", ico: "apple", test: (a) => a && a.portions >= 5 },
    { id: "zero_soda", nom: "Aucune boisson sucrée", ico: "ban", absence: true, test: (a) => a && !a.boissonSucree },
    { id: "eau", nom: "Mon objectif d'eau", ico: "droplet", eau: true, test: (a, j) => j.eau != null && j.eau >= j.obj },
    { id: "proteines", nom: "Assez de protéines", ico: "barbell", test: (a) => a && a.protCible && a.p >= a.protCible * 0.9 },
    { id: "soir_leger", nom: "Dîner sans féculent", ico: "moon", test: (a) => a && a.diner && a.fecSoir < 40 },
    { id: "sucre", nom: "Sucré sous 10 % des calories", ico: "confetti", test: (a) => a && a.kcal > 0 && a.sucre <= a.kcal * 0.1 },
    { id: "zero_alcool", nom: "Zéro alcool", ico: "ban", absence: true, test: (a) => a && !a.alcool },
  ];
  // état d'un jour : "ok", "rate", "encours" (aujourd'hui, pas encore atteint), "vide" (rien noté), "futur"
  function etatJour(d, date, a, auj, r) {
    if (date > auj) return "futur";
    const j = { eau: eauDu(date), obj: r.eau_obj };
    if (!d.eau && !a) return date === auj ? "encours" : "vide";
    if (d.eau && j.eau == null) return date === auj ? "encours" : "vide";
    const ok = d.test(a, j);
    // « aucune boisson sucrée », « zéro alcool » : aujourd'hui n'est réussi qu'à la fin de la journée
    if (ok) return d.absence && date === auj ? "encours" : "ok";
    return date === auj ? "encours" : "rate";
  }
  function carteDefis(lignes, jours, auj) {
    const lettres = ["L", "M", "M", "J", "V", "S", "D"];
    const SYMB = { ok: I("check", 14), rate: I("x", 14), encours: "", vide: "–", futur: "" };
    return `<div class="carte coach-defis">
      <div class="coach-tete"><h3 class="titre-ico" style="margin:0">${I("trophy")} Défis de la semaine</h3><a class="doux" href="#profil-menus">Choisir ›</a></div>
      ${lignes.map(({ d, etats }) => {
        const reussis = etats.filter((e) => e === "ok").length;
        return `<div class="defi">
          <div class="coach-tete"><span class="titre-ico" style="font-weight:600">${I(d.ico, 18)} ${esc(d.nom)}</span><span class="doux">${reussis}/7</span></div>
          <div class="defi-jours">${etats.map((e, i) => `<span class="defi-jour ${e} ${jours[i] === auj ? "auj" : ""}" title="${jours[i]}"><small>${lettres[i]}</small><i>${SYMB[e]}</i></span>`).join("")}</div>
        </div>`;
      }).join("")}
      <p class="doux" style="margin:8px 0 0;font-size:.8125rem">Suivis tout seuls avec ton journal des repas${lignes.some((l) => l.d.eau) ? " et tes verres d'eau" : ""}.</p>
    </div>`;
  }

  // ---------------- Remplissage de l'écran Aujourd'hui ----------------
  async function remplirAccueil() {
    const { $, aujourdhui, ajouterJours, lundiDe, DB, ecran } = A();
    const r = reglages();
    const zC = $("#coach-conseil"), zD = $("#coach-defis");
    const zE = $("#coach-eau-zone");
    const auj = aujourdhui(), hier = ajouterJours(auj, -1), lundi = lundiDe(auj);
    if (zE) { zE.innerHTML = carteEau(auj); brancherEau(zE, auj, () => majDefis()); }
    if (!zC && !zD) return;
    let entrees;
    try {
      entrees = await DB.entreesPeriode(hier < lundi ? hier : lundi);
      await window.Analyse.preparer();
    } catch (e) { if (zC) zC.innerHTML = ""; if (zD) zD.innerHTML = ""; return; }
    if (!ecran.contains(zC || zD)) return;   // on a changé d'écran entre-temps
    const cache = {};
    const bilan = async (date) => (date in cache ? cache[date] : (cache[date] = await bilanDu(date, entrees.filter((e) => e.date === date))));
    if (zC) zC.innerHTML = carteConseil(choisirConseil(await bilan(hier), eauDu(hier), r, auj));
    const jours = [...Array(7)].map((_, i) => ajouterJours(lundi, i));
    for (const j of jours) if (j <= auj) await bilan(j);
    function majDefis() {
      const z = $("#coach-defis");
      if (!z) return;
      const defis = DEFIS.filter((d) => r.defis.includes(d.id) && (!d.eau || r.eau));
      if (!defis.length) { z.innerHTML = ""; return; }
      z.innerHTML = carteDefis(defis.map((d) => ({ d, etats: jours.map((j) => etatJour(d, j, cache[j] || null, auj, r)) })), jours, auj);
    }
    majDefis();
  }
  // blocs vides posés par l'écran Aujourd'hui (remplis ensuite par remplirAccueil)
  function blocs() {
    const r = reglages();
    return {
      conseil: r.conseil && `<div id="coach-conseil"><div class="carte coach-conseil"><div class="ligne-ico"><div class="ico-tuile t-indigo">${I("bulb", 22)}</div><div class="doux">Conseil du jour…</div></div></div></div>`,
      eau: r.eau && `<div id="coach-eau-zone"></div>`,
      defis: r.defis.length > 0 && `<div id="coach-defis"></div>`,
    };
  }

  // ---------------- Réglages (Moi › Repas & goûts) ----------------
  function etapeReglages(pr) {
    const r = reglages({ pref_repas: pr });
    const objs = [1000, 1250, 1500, 1750, 2000, 2500, 3000];
    if (!objs.includes(r.eau_obj)) objs.push(r.eau_obj), objs.sort((a, b) => a - b);
    return { ico: "bulb", titre: "Conseils et défis", html: `
      <p class="doux" style="margin-top:0">Affichés sur l'écran Aujourd'hui. Tout se calcule avec ton journal des repas.</p>
      <label class="puce" style="display:block"><input type="checkbox" name="coach_conseil" ${r.conseil ? "checked" : ""}><span>Conseil du jour, d'après mes repas d'hier</span></label>
      <label class="puce" style="display:block;margin-top:8px"><input type="checkbox" name="coach_eau" ${r.eau ? "checked" : ""}><span>Suivre l'eau que je bois</span></label>
      <label>Mon objectif d'eau par jour</label>
      <div class="puces">${objs.map((v) => `<label class="puce"><input type="radio" name="coach_eau_obj" value="${v}" ${v === r.eau_obj ? "checked" : ""}><span>${litres(v)}</span></label>`).join("")}</div>
      <p class="doux" style="margin:4px 0 0">1,5 L par jour est le repère conseillé ; plus s'il fait chaud ou les jours de sport. Un verre = 25 cl.</p>
      <label>Mes défis de la semaine</label>
      <div class="puces">${DEFIS.map((d) => `<label class="puce"><input type="checkbox" name="coach_defis" value="${d.id}" ${r.defis.includes(d.id) ? "checked" : ""}><span>${esc(d.nom)}</span></label>`).join("")}</div>
      <p class="doux" style="margin-bottom:0">Chaque jour réussi est coché automatiquement. Décoche tout pour cacher la carte.</p>` };
  }
  function lireReglages(f) {
    return {
      conseil: !!f.get("coach_conseil"),
      eau: !!f.get("coach_eau"),
      eau_obj: Number(f.get("coach_eau_obj")) || PAR_DEFAUT.eau_obj,
      defis: f.getAll("coach_defis"),
    };
  }

  window.Coach = { reglages, blocs, remplirAccueil, etapeReglages, lireReglages, ajouterEau, eauDu, carteEau, brancherEau, choisirConseil, bilanDu, DEFIS, VERRE };
})();

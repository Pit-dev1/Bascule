// =====================================================================
//  PLATS MAISON : un plat cuisiné pour plusieurs repas
//  On note tous les ingrédients et leurs quantités, puis (si possible)
//  le poids du plat une fois cuit. L'appli en déduit les calories pour
//  100 g de plat. Dans le journal, on choisit le plat et on note juste
//  le poids mis dans l'assiette.
// =====================================================================

(function () {
  const A = () => window.AppAPI;
  const R = () => window.EcranRepas;
  const nb = (v) => Math.round(v || 0).toLocaleString("fr-FR");
  const dec = (v) => Number(v || 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  const num = (v) => Number(String(v ?? "").replace(",", ".")) || 0;

  // totaux d'un plat (ingrédients crus) et valeurs pour 100 g de plat cuit
  function totaux(p) {
    const t = { g: 0, kcal: 0, prot: 0, gluc: 0, lip: 0 };
    for (const i of p.ingredients || []) {
      const f = num(i.g) / 100;
      t.g += num(i.g); t.kcal += (i.kcal100 || 0) * f; t.prot += (i.prot100 || 0) * f; t.gluc += (i.gluc100 || 0) * f; t.lip += (i.lip100 || 0) * f;
    }
    const poids = num(p.poids_cuit) || t.g;
    const c = poids > 0 ? 100 / poids : 0, r1 = (v) => Math.round(v * 10) / 10;
    return { ...t, poids, kcal100: Math.round(t.kcal * c), prot100: r1(t.prot * c), gluc100: r1(t.gluc * c), lip100: r1(t.lip * c) };
  }
  // le plat vu comme un aliment du journal (pour la fiche « quantité »)
  function commeAliment(p) {
    const t = totaux(p), parts = Number(p.parts) || 0;
    const part = parts > 0 ? Math.round(t.poids / parts) : 0;
    return {
      source: "maison", code: String(p.id), cle: "maison:" + p.id, nom: p.nom, plat: p,
      kcal100: num(p.kcal100) || t.kcal100, prot100: p.prot100 ?? t.prot100, gluc100: p.gluc100 ?? t.gluc100, lip100: p.lip100 ?? t.lip100,
      portion_g: part || 300, portion_label: part ? `1 part (sur ${parts})` : "1 assiette",
    };
  }
  const resume = (p) => {
    if (!p) return "";
    const t = totaux(p);
    return `${nb(num(p.kcal100) || t.kcal100)} kcal / 100 g · plat de ${nb(t.poids)} g${p.parts ? ` · ${p.parts} parts` : ""}`;
  };

  // ================================================================
  //  CRÉER OU MODIFIER UN PLAT
  //  retour() : rouvre l'écran d'où l'on vient
  // ================================================================
  async function editer(plat, retour) {
    const { ecran, esc } = A();
    const p = plat ? JSON.parse(JSON.stringify(plat)) : { nom: "", ingredients: [], poids_cuit: null, parts: null };
    p.ingredients ||= [];
    let enCours = null;   // résultats de recherche affichés
    window.scrollTo(0, 0);
    ecran.innerHTML = `
      <div class="ligne" style="margin:8px 0 12px"><button class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" id="retour" style="flex:none">‹ Retour</button><b>${plat ? "Modifier le plat" : "Nouveau plat maison"}</b><span></span></div>
      <div class="carte">
        <label for="p-nom">Nom du plat</label>
        <input id="p-nom" placeholder="Ex : chili con carne du dimanche" value="${esc(p.nom)}" autocomplete="off">
        <p class="doux" style="margin:8px 0 0;font-size:.8125rem">Note tout ce qui va dans la marmite, avec les quantités pesées (crues). L'huile et le beurre comptent aussi.</p>
      </div>
      <div class="carte">
        <h3 class="titre-ico" style="margin-top:0">${I("chef-hat")} Ingrédients</h3>
        <div id="p-liste"></div>
        <label for="p-q" style="margin-top:12px">Ajouter un ingrédient</label>
        <input id="p-q" type="search" placeholder="Rechercher (ex : bœuf haché, riz, huile d'olive…)" autocomplete="off" enterkeyhint="search">
        <button class="bouton petit secondaire" id="p-scan" style="margin-top:8px">${I("barcode", 18)} Scanner un code-barres</button>
        <div id="p-zone-scan"></div>
        <div id="p-res"></div>
      </div>
      <div class="carte">
        <h3 style="margin-top:0">Une fois cuit</h3>
        <label for="p-poids">Poids du plat cuit (g)</label>
        <input id="p-poids" type="number" min="0" max="50000" inputmode="decimal" value="${p.poids_cuit || ""}">
        <p class="doux" style="margin:4px 0 0;font-size:.8125rem">Pèse la casserole pleine, puis enlève le poids de la casserole vide. La cuisson fait perdre ou prendre de l'eau (pâtes, riz, viande) : ce poids rend le calcul juste. Laisse vide si tu ne l'as pas pesé : on prend le poids des ingrédients.</p>
        <label for="p-parts">Nombre de parts (facultatif)</label>
        <input id="p-parts" type="number" min="0" max="50" inputmode="numeric" value="${p.parts || ""}" placeholder="Ex : 4">
      </div>
      <div class="carte mise-en-avant" id="p-total"></div>
      <button class="bouton" id="p-ok">${I("check", 18)} Enregistrer le plat</button>
      ${plat ? `<button class="bouton secondaire" id="p-suppr" style="margin-top:8px">${I("trash", 18)} Supprimer ce plat</button>` : ""}
      <p class="doux centre" style="font-size:.75rem">Ingrédients : Anses, table Ciqual 2025 · Open Food Facts (ODbL).</p>`;
    const $ = A().$;
    $("#retour").onclick = () => { R().arreterScan(); retour(); };
    try { await R().ciqual(); } catch (e) { A().toast(e.message, 5000); }

    const total = () => {
      p.poids_cuit = num($("#p-poids").value) || null;
      p.parts = Math.round(num($("#p-parts").value)) || null;
      const t = totaux(p);
      $("#p-poids").placeholder = t.g ? `${nb(t.g)} (poids des ingrédients)` : "";
      const part = p.parts ? t.poids / p.parts : 0;
      $("#p-total").innerHTML = p.ingredients.length
        ? `<div class="doux">Pour 100 g de plat</div><div class="grand">${nb(t.kcal100)} kcal</div>
           <div class="doux" style="margin-top:2px">Protéines ${dec(t.prot100)} g · Glucides ${dec(t.gluc100)} g · Lipides ${dec(t.lip100)} g</div>
           <div class="kcal-ligne" style="margin-top:12px"><span><b>${nb(t.kcal)}</b><br>kcal en tout</span><span><b>${nb(t.poids)} g</b><br>${p.poids_cuit ? "cuit" : "ingrédients"}</span>${part ? `<span><b>${nb(part)} g</b><br>${nb((t.kcal * part) / t.poids)} kcal la part</span>` : ""}</div>`
        : `<div class="doux">Ajoute les ingrédients : les calories du plat s'affichent ici.</div>`;
    };
    const liste = () => {
      $("#p-liste").innerHTML = p.ingredients.length ? p.ingredients.map((i, k) => `<div class="entree plat-ing">
          <div style="flex:1;min-width:0"><div>${esc(i.nom)}</div><div class="doux" data-kcal="${k}">${nb(((i.kcal100 || 0) * num(i.g)) / 100)} kcal</div></div>
          <input type="number" min="0" max="20000" step="any" inputmode="decimal" value="${i.g || ""}" data-g="${k}" aria-label="Quantité de ${esc(i.nom)}" style="width:84px;flex:none">
          <span style="flex:none">${i.unite === "ml" ? "ml" : "g"}</span>
          <button class="echanger" data-retirer="${k}" aria-label="Retirer ${esc(i.nom)}">${I("x", 18)}</button>
        </div>`).join("") : `<p class="doux" style="margin:0">Aucun ingrédient pour l'instant.</p>`;
      A().$$("[data-g]").forEach((c) => (c.oninput = () => {
        const i = p.ingredients[Number(c.dataset.g)]; i.g = num(c.value);
        $(`[data-kcal="${c.dataset.g}"]`).textContent = nb(((i.kcal100 || 0) * i.g) / 100) + " kcal";
        total();
      }));
      A().$$("[data-retirer]").forEach((b) => (b.onclick = () => { p.ingredients.splice(Number(b.dataset.retirer), 1); liste(); total(); }));
      total();
    };
    const ajouter = (al) => {
      p.ingredients.push({ source: al.source, code: al.code, nom: al.nom, g: null, unite: al.unite || null, kcal100: al.kcal100, prot100: al.prot100, gluc100: al.gluc100, lip100: al.lip100 });
      $("#p-q").value = ""; $("#p-res").innerHTML = "";
      liste();
      const champ = A().$$("[data-g]").pop();
      champ?.focus();
    };
    const montrer = (items, vide, extra = "") => {
      enCours = items;
      $("#p-res").innerHTML = (items.length ? items.slice(0, 15).map((a, k) => `<button class="resultat" data-choix="${k}">
          <span style="flex:1;text-align:left">${esc(a.nom)}<br><span class="doux">${nb(a.kcal100)} kcal / 100 ${a.unite === "ml" ? "ml" : "g"}${a.source === "off" ? " · produit du commerce" : ""}</span></span><span aria-hidden="true">+</span></button>`).join("")
        : `<p class="doux centre">${vide}</p>`) + extra;
      A().$$("[data-choix]").forEach((b) => (b.onclick = () => ajouter(enCours[Number(b.dataset.choix)])));
      const off = $("#p-off");
      if (off) off.onclick = async () => {
        off.disabled = true; off.textContent = "Recherche dans Open Food Facts…";
        try { montrer(await R().chercherOFF($("#p-q").value.trim()), "Aucun produit trouvé dans Open Food Facts."); }
        catch (e) { off.disabled = false; off.textContent = "Réessayer dans les produits du commerce"; A().toast(e.message, 5000); }
      };
    };
    let minuteur;
    $("#p-q").oninput = () => {
      clearTimeout(minuteur);
      minuteur = setTimeout(() => {
        const q = $("#p-q").value.trim();
        if (q.length < 2) { $("#p-res").innerHTML = ""; return; }
        montrer(R().chercherCiqual(q), `Aucun aliment « ${esc(q)} » dans la table Ciqual.`,
          `<button class="bouton petit secondaire" id="p-off">${I("search", 18)} Chercher « ${esc(q)} » dans les produits du commerce</button>`);
      }, 150);
    };
    $("#p-scan").onclick = () => R().lancerScan(async (code) => {
      $("#p-res").innerHTML = `<p class="doux centre">Recherche du produit ${esc(code)}…</p>`;
      try {
        const al = await R().produitParCode(code);
        if (al) ajouter(al);
        else $("#p-res").innerHTML = `<div class="alerte">Produit ${esc(code)} inconnu d'Open Food Facts. Cherche-le par son nom.</div>`;
      } catch (e) { $("#p-res").innerHTML = `<div class="alerte">${esc(e.message)}</div>`; }
    }, $("#p-zone-scan"));
    $("#p-poids").oninput = total;
    $("#p-parts").oninput = total;
    $("#p-ok").onclick = async () => {
      p.nom = $("#p-nom").value.trim();
      if (!p.nom) { A().toast("Donne un nom au plat."); $("#p-nom").focus(); return; }
      p.ingredients = p.ingredients.filter((i) => num(i.g) > 0);
      if (!p.ingredients.length) { A().toast("Ajoute au moins un ingrédient avec sa quantité."); liste(); return; }
      total();
      const t = totaux(p);
      const fiche = { id: p.id, nom: p.nom, ingredients: p.ingredients, poids_cuit: p.poids_cuit, parts: p.parts, kcal100: t.kcal100, prot100: t.prot100, gluc100: t.gluc100, lip100: t.lip100 };
      if (!fiche.id) delete fiche.id;
      $("#p-ok").disabled = true;
      try {
        await A().DB.enregistrerPlat(fiche);
        cache = null;
        A().toast(plat ? "Plat modifié" : "Plat enregistré : retrouve-le dans « Mes plats »");
        R().arreterScan(); retour();
      } catch (e) {
        $("#p-ok").disabled = false;
        A().toast(/plats_maison|relation|schema cache/i.test(e.message) ? "Les plats maison ne sont pas encore activés dans la base (mise à jour en cours)." : "Erreur : " + e.message, 6000);
      }
    };
    if (plat) $("#p-suppr").onclick = async () => {
      if (!confirm(`Supprimer « ${plat.nom} » ? Les repas déjà notés restent dans ton journal.`)) return;
      try { await A().DB.supprimerPlat(plat.id); cache = null; A().toast("Plat supprimé"); R().arreterScan(); retour(); }
      catch (e) { A().toast("Erreur : " + e.message, 5000); }
    };
    liste();
  }

  // liste des plats (gardée en mémoire le temps de la session)
  let cache = null;
  async function lister() {
    if (cache) return cache;
    try { cache = await A().DB.listerPlats(); } catch (e) { cache = null; throw e; }
    return cache;
  }

  window.EcranPlats = { editer, lister, totaux, commeAliment, resume, vider: () => (cache = null) };
})();

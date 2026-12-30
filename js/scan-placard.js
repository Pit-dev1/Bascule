// =====================================================================
//  MANGER › PLACARD : scanner les produits de la maison
//  - Lecture du code-barres avec l'appareil photo (même lecteur que le
//    journal des repas : EcranRepas.lancerScan).
//  - Le produit est cherché dans Open Food Facts (gratuit) puis rapproché
//    d'un ingrédient du livre de recettes (mêmes mots que les tickets de
//    caisse). Sinon, il devient un produit libre dans une catégorie.
//  - On indique la quantité : nombre d'emballages × contenance (poids,
//    volume ou nombre de pièces). Elle est gardée dans profils.placard.
//  - Le choix fait pour un code-barres est retenu : le même produit
//    scanné plus tard est reconnu tout de suite.
// =====================================================================

(function () {
  const A = () => window.AppAPI;
  const M = () => window.EcranMenus;
  const RC = () => window.RECETTES;
  const C = () => window.EcranCourses;
  const T = () => window.EcranTickets;
  const OFF = "https://world.openfoodfacts.org";
  const CHAMPS = "code,product_name,product_name_fr,generic_name_fr,brands,quantity,product_quantity,product_quantity_unit,categories";
  const UNITES = [["g", "g"], ["kg", "kg"], ["ml", "ml"], ["cl", "cl"], ["L", "L"], ["pc", "pièce(s)"]];
  const FACTEUR = { g: 1, kg: 1000, ml: 1, cl: 10, L: 1000, pc: 1 };
  const BASE = { g: "g", kg: "g", ml: "ml", cl: "ml", L: "ml", pc: "pc" };
  const nbFr = (x) => (Math.round(x * 1000) / 1000).toLocaleString("fr-FR");
  const vue = { suite: false };

  function bouton(texte = "Scanner un produit", classe = "bouton") {
    return `<button type="button" class="${classe}" data-scan-placard>${I("barcode", 18)} ${texte}</button>`;
  }
  function brancher() {
    A().$$("[data-scan-placard]").forEach((b) => (b.onclick = () => ouvrir()));
  }

  // ---------------- 1) Le scan ----------------
  function ouvrir() {
    const { ecran } = A();
    ecran.innerHTML = `<div class="ligne" style="margin:8px 0 12px"><button class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" id="sp-retour" style="flex:none">‹ Mon placard</button><span></span></div>
      <div class="carte">
        <h3 class="titre-ico" style="margin-top:0">${I("barcode")} Scanner un produit</h3>
        <p class="doux" style="margin-top:0">Vise le code-barres de l'emballage, bien à plat et éclairé.</p>
        <div id="sp-zone"></div>
      </div>`;
    A().$("#sp-retour").onclick = retour;
    window.EcranRepas.lancerScan((code) => trouver(code), A().$("#sp-zone"));
    // « Annuler » du lecteur vide la zone : on revient au placard
    const zone = A().$("#sp-zone");
    new MutationObserver((m, obs) => { if (!zone.isConnected) return obs.disconnect(); if (!zone.innerHTML.trim() && !vue.recherche) { obs.disconnect(); retour(); } })
      .observe(zone, { childList: true });
    window.scrollTo(0, 0);
  }
  function retour() {
    window.EcranRepas.arreterScan?.();
    C().placard();
    window.scrollTo(0, 0);
  }

  // ---------------- 2) Le produit ----------------
  async function produitOFF(code) {
    const r = await fetch(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${CHAMPS}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("Open Food Facts ne répond pas (" + r.status + ")");
    const d = await r.json();
    return d.status === 1 && d.product ? d.product : null;
  }
  // contenance lue sur la fiche : { q, u } (u parmi UNITES) ou null
  function contenance(p) {
    if (!p) return null;
    const txt = String(p.quantity || "").toLowerCase().replace(",", ".");
    // « 6 œufs », « x12 », « 4 x 125 g », « 6 pots »…
    const lot = txt.match(/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\b/);
    if (lot) return { q: Number(lot[1]) * Number(lot[2]), u: lot[3] === "l" ? "L" : lot[3] };
    if (/^\s*[x×]?\s*\d+\s*(oeufs?|œufs?|pi[eè]ces?|pcs?|unit[ée]s?|pots?|tranches?|sachets?)?\s*$/.test(txt) && /\d/.test(txt) && !/(g|ml|cl|l)\b/.test(txt.replace(/oeufs?|œufs?|pi[eè]ces?|pcs?|unit[ée]s?|pots?|tranches?|sachets?/g, "")))
      return { q: Number(txt.match(/\d+/)[0]), u: "pc" };
    const q = Number(p.product_quantity), u = String(p.product_quantity_unit || "").toLowerCase();
    if (q > 0) return { q, u: u === "ml" ? "ml" : u === "cl" ? "cl" : u === "l" ? "L" : u === "kg" ? "kg" : "g" };
    const m = txt.match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\b/);
    return m ? { q: Number(m[1]), u: m[2] === "l" ? "L" : m[2] } : null;
  }
  // ingrédient du livre de recettes qui correspond au produit, ou null
  function deviner(p) {
    if (!p) return null;
    const essais = [p.product_name_fr, p.product_name, p.generic_name_fr,
      ...String(p.categories || "").split(",").map((c) => c.replace(/^[a-z]{2}:/, "").trim()).filter(Boolean).reverse()];
    for (const t of essais) {
      if (!t) continue;
      const id = T().deviner(t);
      if (id) return id;
    }
    return null;
  }

  async function trouver(code) {
    const { ecran } = A();
    vue.recherche = true;
    ecran.innerHTML = `<div class="carte" style="text-align:center;padding:28px 16px">${I("barcode", 40)}
      <p style="margin:12px 0 4px"><b>${code}</b></p><p class="doux" style="margin:0">Recherche du produit…</p></div>`;
    let p = null, erreur = "";
    try { p = await produitOFF(code); } catch (e) { erreur = e.message; }
    vue.recherche = false;
    fiche(code, p, erreur);
  }

  // ---------------- 3) La fiche : ce que c'est et combien ----------------
  function fiche(code, p, erreur) {
    const { ecran, esc } = A();
    const infos = M().placardInfos(), pl = M().placard();
    const marque = (p?.brands || "").split(",")[0].trim();
    const nomProduit = (p?.product_name_fr || p?.product_name || "").trim();
    // déjà rangé une fois avec ce code-barres : on reprend le même choix
    const connu = infos.codes[code];
    const choixConnu = connu && (RC().INGREDIENTS[connu] || connu.startsWith(C().LIBRE)) ? connu : null;
    const id = choixConnu || deviner(p) || "";
    const libre = id.startsWith(C().LIBRE) ? C().lireLibre(id) : null;
    const cont = contenance(p) || (id && RC().INGREDIENTS[id]?.[5]?.startsWith("piece:") ? { q: 1, u: "pc" } : null);
    const ingParRayon = C().RAYONS.map(([r, nom]) => {
      const l = Object.entries(RC().INGREDIENTS).filter(([, v]) => v[2] === r).sort((a, b) => a[1][0].localeCompare(b[1][0]));
      return `<optgroup label="${nom}">${l.map(([k, v]) => `<option value="${k}" ${k === id ? "selected" : ""}>${esc(v[0])}</option>`).join("")}</optgroup>`;
    }).join("");
    const cats = [...C().RAYONS, ["autres", "Mes autres produits"]];
    ecran.innerHTML = `<div class="ligne" style="margin:8px 0 12px"><button class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" id="sp-retour" style="flex:none">‹ Mon placard</button><span></span></div>
      <form class="carte" id="sp-form">
        ${p ? `<h3 style="margin-top:0">${esc(nomProduit || "Produit sans nom")}</h3>
            <p class="doux" style="margin-top:-8px">${esc([marque, p.quantity].filter(Boolean).join(" · "))}${marque || p.quantity ? " · " : ""}code ${esc(code)}</p>`
          : `<h3 style="margin-top:0">Produit inconnu</h3>
            <p class="doux" style="margin-top:-8px">${erreur ? esc(erreur) + ". " : "Ce code-barres (" + esc(code) + ") n'est pas dans Open Food Facts. "}Dis à l'appli ce que c'est : elle s'en souviendra la prochaine fois.</p>`}
        <label>Dans mon placard, c'est</label>
        <select id="sp-quoi">
          <option value="" ${id ? "" : "selected"} disabled>— Choisir —</option>
          ${ingParRayon}
          <optgroup label="Pas dans les recettes"><option value="libre" ${libre ? "selected" : ""}>Autre produit (je lui donne un nom)</option></optgroup>
        </select>
        <p class="doux" id="sp-devine" style="margin:4px 0 0" ${id && !choixConnu && !libre ? "" : "hidden"}>Reconnu automatiquement : vérifie que c'est bien ça.</p>
        <div id="sp-libre" ${libre ? "" : "hidden"}>
          <label>Nom</label><input id="sp-nom" value="${esc(libre ? libre.nom : nomProduit)}" placeholder="ex. : café moulu" autocomplete="off">
          <label>Catégorie</label><select id="sp-cat">${cats.map(([r, n]) => `<option value="${r}" ${(libre ? libre.rayon : "autres") === r ? "selected" : ""}>${n}</option>`).join("")}</select>
        </div>
        <label>Combien ?</label>
        <div class="ligne" style="gap:8px;align-items:center">
          <input id="sp-n" type="number" inputmode="numeric" min="1" max="99" step="1" value="1" style="width:4.5em;flex:none" aria-label="Nombre d'emballages">
          <span style="flex:none">×</span>
          <input id="sp-q" type="number" inputmode="decimal" min="0" step="any" value="${cont ? cont.q : ""}" placeholder="poids" aria-label="Contenance d'un emballage">
          <select id="sp-u" style="width:auto;flex:none" aria-label="Unité">${UNITES.map(([u, t]) => `<option value="${u}" ${(cont ? cont.u : "g") === u ? "selected" : ""}>${t}</option>`).join("")}</select>
        </div>
        <p class="doux" style="margin:4px 0 0">Nombre d'emballages × ce que contient un emballage (poids, volume ou nombre de pièces). Pour un paquet entamé, mets ce qu'il reste à peu près.</p>
        <div id="sp-deja"></div>
        <p class="doux" id="sp-total" style="margin:12px 0 0"></p>
        <button class="bouton" id="sp-suivant" type="submit" style="margin-top:12px">${I("barcode", 18)} Ranger et scanner le suivant</button>
        <button class="bouton secondaire" id="sp-fini" type="button" style="margin-top:8px">${I("check", 18)} Ranger</button>
      </form>`;
    const { $ } = A();
    $("#sp-retour").onclick = retour;
    const cle = () => {
      const v = $("#sp-quoi").value;
      if (v !== "libre") return v;
      const nom = $("#sp-nom").value.trim();
      return nom ? C().LIBRE + $("#sp-cat").value + ":" + nom.charAt(0).toUpperCase() + nom.slice(1) : "";
    };
    const nouveau = () => {
      const n = Math.max(1, Math.round(Number($("#sp-n").value) || 1)), q = Number(String($("#sp-q").value).replace(",", ".")), u = $("#sp-u").value;
      return q > 0 ? { q: n * q * FACTEUR[u], u: BASE[u] } : null;
    };
    // déjà au placard avec une quantité : ajouter ou remplacer
    const maj = () => {
      $("#sp-libre").hidden = $("#sp-quoi").value !== "libre";
      const k = cle(), avant = k && pl.has(k) ? infos.qte[k] : null, nv = nouveau();
      $("#sp-deja").innerHTML = avant ? `<label>Tu en as déjà ${C().texteQte(avant, k)}</label>
        <div class="puces"><label class="puce"><input type="radio" name="sp-mode" value="ajout" ${vue.mode !== "rempl" ? "checked" : ""}><span>Ajouter</span></label>
        <label class="puce"><input type="radio" name="sp-mode" value="rempl" ${vue.mode === "rempl" ? "checked" : ""}><span>Remplacer</span></label></div>` : "";
      A().$$("[name=sp-mode]").forEach((r) => (r.onchange = () => { vue.mode = r.value; maj(); }));
      const total = nv && avant && vue.mode !== "rempl" ? somme(avant, nv, k) : nv;
      $("#sp-total").textContent = !k ? "" : total ? `Au placard : ${C().texteQte(total, k)}` : "Sans quantité : le produit sera juste coché « j'en ai ».";
    };
    vue.mode = "ajout";
    ["#sp-quoi", "#sp-nom", "#sp-cat", "#sp-n", "#sp-q", "#sp-u"].forEach((s) => ($(s).oninput = $(s).onchange = () => { if (s === "#sp-quoi") $("#sp-devine").hidden = true; maj(); }));
    maj();
    const ranger = async (suite) => {
      const k = cle();
      if (!k) { A().toast($("#sp-quoi").value === "libre" ? "Donne un nom au produit." : "Choisis ce que c'est."); return; }
      const nv = nouveau(), avant = pl.has(k) ? infos.qte[k] : null;
      if (nv) infos.qte[k] = avant && vue.mode !== "rempl" ? somme(avant, nv, k) : nv;
      infos.codes[code] = k;
      $("#sp-suivant").disabled = $("#sp-fini").disabled = true;
      await C().sauverPlacard([...M().placard(), k], infos);
      const nom = k.startsWith(C().LIBRE) ? C().lireLibre(k).nom : RC().INGREDIENTS[k][0];
      A().toast(`${nom} rangé au placard${infos.qte[k] ? " : " + C().texteQte(infos.qte[k], k) : ""}`);
      suite ? ouvrir() : retour();
    };
    $("#sp-form").onsubmit = (e) => { e.preventDefault(); ranger(true); };
    $("#sp-fini").onclick = () => ranger(false);
    window.scrollTo(0, 0);
  }

  // additionne deux quantités (en passant par les grammes si les unités diffèrent)
  function somme(a, b, id) {
    if (a.u === b.u) return { q: Math.round((a.q + b.q) * 100) / 100, u: a.u };
    const ga = C().enBase(a, id), gb = C().enBase(b, id);
    if (ga === null || gb === null) return b;
    return { q: Math.round(ga + gb), u: a.u === "pc" ? b.u : a.u };
  }

  window.EcranScanPlacard = { bouton, brancher, ouvrir, contenance, nbFr };
})();

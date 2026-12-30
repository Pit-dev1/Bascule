// =====================================================================
//  MANGER › PLACARD : importer un ticket de caisse
//  - Fichier PDF (ticket dématérialisé, ex. appli U → Partager →
//    Enregistrer dans Fichiers) : on lit le texte du PDF (pdf.js).
//  - Photo d'un ticket papier : lecture du texte par OCR (Tesseract.js).
//  Les deux bibliothèques ne sont téléchargées qu'à la première
//  utilisation (gratuites, rien ne quitte le téléphone).
//  Chaque ligne est rapprochée d'un ingrédient du livre de recettes ;
//  un écran de vérification permet de corriger avant d'ajouter au
//  placard et de noter la dépense (table tickets) pour le budget.
// =====================================================================

(function () {
  const A = () => window.AppAPI;
  const M = () => window.EcranMenus;
  const RC = () => window.RECETTES;
  const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build/";
  const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js";
  const CLE_APPRIS = "bascule-tickets-appris";
  const euros = (v) => (v || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });

  // ---------------- Mots du ticket → ingrédient ----------------
  // Mots (sans accents) qu'on trouve sur les tickets pour chaque ingrédient.
  // Plusieurs mots séparés par un espace = tous doivent être présents.
  // Les mots peuvent être tronqués sur le ticket (CHAMPIG, YAOURT NAT…).
  const ALIAS = {
    pates: "pates|spaghetti|penne|tagliatelle|coquillette|fusilli|macaroni|torsade|farfalle|linguine|rigatoni",
    pates_completes: "pates complet|spaghetti complet|penne complet|fusilli complet|torsade complet|coquillette complet",
    riz: "riz|basmati", semoule: "semoule|couscous", quinoa: "quinoa", boulgour: "boulgour|boulghour",
    lentilles: "lentille|lentille verte", lentilles_corail: "lentille corail", pois_chiches: "pois chiche",
    haricots_rouges: "haricot rouge", flocons_avoine: "flocon avoine|avoine", farine: "farine", muesli: "muesli",
    petales_mais: "petale mais|corn flakes|cornflakes", galette_riz: "galette riz|riz souffle",
    vermicelles_riz: "vermicelle|vermicelle riz", gnocchi: "gnocchi", tortilla: "tortilla|wrap",
    galette_sarrasin: "galette sarrasin|galette ble noir|sarrasin", pate_pizza: "pate pizza", pate_brisee: "pate brisee",
    sucre: "sucre poudre|sucre", miel: "miel", confiture: "confiture", chocolat_noir: "chocolat noir|choc noir|chocolat",
    beurre_cacahuete: "beurre cacahuete|cacahuete", huile_olive: "huile olive", huile_colza: "huile colza",
    vinaigre: "vinaigre", moutarde: "moutarde", sauce_soja: "sauce soja",
    concentre_tomate: "concentre tomate|double concentre", tomates_concassees: "tomate concassee|tomate pelee|pulpe tomate|concassee",
    coulis_tomate: "coulis tomate|sauce tomate|passata|puree tomate", lait_coco: "lait coco|creme coco",
    bouillon: "bouillon", curry: "curry", paprika: "paprika", cumin: "cumin", thon: "thon", sardines: "sardine",
    mais: "mais|mais doux", olives: "olive", pesto: "pesto", amandes: "amande", noix: "noix|cerneau",
    noix_cajou: "noix cajou|cajou", compote: "compote",
    pain: "baguette|pain|tradition|tradi", pain_complet: "pain complet|pain grill complet", pain_mie_complet: "pain mie|pain mie complet|mie complet",
    pain_burger: "burger|pain burger|pain hamburger|buns", pain_pita: "pita|pain pita",
    oeufs: "oeuf", lait: "lait|lait demi|demi ecreme", yaourt: "yaourt|yogourt|yoghourt",
    yaourt_grec: "yaourt grec|grecque|skyr", fromage_blanc: "fromage blanc|faisselle", emmental: "emmental",
    mozzarella: "mozza|mozzarella", feta: "feta", chevre: "chevre|buche chevre", parmesan: "parmesan|parmigiano|grana",
    raclette: "raclette|reblochon", ricotta: "ricotta", fromage_tartiner: "fromage tartiner|carre frais|st moret",
    creme_legere: "creme|creme fraiche|creme legere", beurre: "beurre", jambon: "jambon", blanc_dinde: "blanc dinde",
    lardons: "lardon", tofu: "tofu", houmous: "houmous|hummus",
    poulet: "poulet|filet poulet|aiguillette poulet", poulet_cuisse: "cuisse poulet|haut cuisse",
    dinde: "dinde|escalope dinde", boeuf_hache: "steak hache|hache|viande hachee",
    boeuf_braiser: "bourguignon|boeuf braiser", porc_filet: "filet mignon|porc", saucisse: "saucisse|toulouse|chipolata",
    saumon: "saumon", cabillaud: "cabillaud", merlu: "merlu|colin", crevettes: "crevette",
    tomate: "tomate", tomate_cerise: "tomate cerise|tomate cocktail", concombre: "concombre", carotte: "carotte",
    courgette: "courgette", poivron: "poivron", aubergine: "aubergine", oignon: "oignon", ail: "ail",
    champignons: "champignon|champ paris", brocoli: "brocoli", chou_fleur: "chou fleur", epinards: "epinard",
    haricots_verts: "haricot vert", petits_pois: "petit pois", poireau: "poireau",
    pdt: "pomme terre|pdt|grenaille", patate_douce: "patate douce", courge: "butternut|courge|potimarron",
    salade: "salade|laitue|batavia|mache|roquette|iceberg", avocat: "avocat", citron: "citron",
    persil: "persil", basilic: "basilic", gingembre: "gingembre", pomme: "pomme", banane: "banane",
    orange: "orange", kiwi: "kiwi", poire: "poire", clementine: "clementine|mandarine",
    petit_suisse: "petit suisse|ptit suisse", camembert: "camembert|camembt", fruits_rouges: "fruit rouge|framboise|myrtille",
  };
  // produits qui contiennent un mot connu mais ne sont pas des ingrédients des recettes
  const PAS_PLACARD = /\b(pates? a tartiner|nutella|pain (au )?choc|pain raisin|chocolatine|croissant|brioche|chips|biscuit|gateau|cookie|bonbon|glace|soda|biere|vins?\b|jus\b|sirop|pate pur|pate campagne|pate foie|rillette|terrine|lessive|shampo|savon|dentifrice|papier|sacs?\b)/;
  const VIDES = new Set("de du des la le les au aux et en a l d u x kg g gr cl ml lt bio uht pcs lot".split(" "));
  const normaliser = (s) => s.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD")
    .replace(/[̀-ͯ]/g, "").replace(/[^a-z]+/g, " ").trim();
  // abréviations courantes des tickets (U : « CR.LEG », « BLE CPLT »…)
  const ABREV = { cr: "creme", cplt: "complet", cpl: "complet", grill: "grille" };
  const mots = (s) => normaliser(s).split(" ").filter((m) => m.length > 1 && !VIDES.has(m)).map((m) => ABREV[m] || m);
  let ALIAS_MOTS = null;
  function aliasMots() {
    if (!ALIAS_MOTS) ALIAS_MOTS = Object.entries(ALIAS).flatMap(([id, v]) =>
      RC().INGREDIENTS[id] ? v.split("|").map((a) => ({ id, mots: a.split(" ") })) : []);
    return ALIAS_MOTS;
  }
  // un mot du ticket correspond à un mot connu (le ticket peut tronquer ou mettre au pluriel)
  // renvoie une note : mot entier (ou pluriel) > mot tronqué, 0 si ça ne correspond pas
  const correspond = (t, m) => t === m || (m.length >= 4 && t.startsWith(m) && t.length - m.length <= 2) ? m.length + 0.5
    : t.length >= 4 && m.startsWith(t) ? t.length : 0;
  const appris = () => { try { return JSON.parse(localStorage.getItem(CLE_APPRIS)) || {}; } catch (e) { return {}; } };
  function deviner(libelle) {
    const cle = normaliser(libelle), a = appris();
    if (cle in a) return RC().INGREDIENTS[a[cle]] ? a[cle] : null;
    if (PAS_PLACARD.test(cle)) return null;
    const t = mots(libelle);
    let meilleur = null, score = 0;
    for (const al of aliasMots()) {
      let note = 0;
      for (const m of al.mots) {
        const n = Math.max(0, ...t.map((x) => correspond(x, m)));
        if (!n) { note = 0; break; }
        note += n;
      }
      if (note > score) { meilleur = al.id; score = note; }
    }
    return meilleur;
  }

  // ---------------- Analyse du texte du ticket ----------------
  const PRIX_FIN = /(-?\s?\d{1,4}[.,]\d{2})\s*(?:€|eur(?:os?)?|e)?\s*(?:[a-d0-9]{1,2}|\*)?\s*$/i;
  const NON_ARTICLE = /\b(total|sous[ -]?total|a payer|net a payer|montant|cb|carte|especes|rendu|monnaie|tva|ht|ttc|cagnotte|fidelite|solde|avoir|ticket|caisse|caissier|merci|siret|tel|articles?|paiement|contactless|sans contact|visa|mastercard|debit|credit|autoris|transaction|euros?)\b/;
  const REMISE = /\b(remise|reduc|reduction|promo|bon|coupon|avantage|offre|immediate)\b/;
  const montant = (s) => Number(s.replace(/\s/g, "").replace(",", "."));

  function analyser(texte) {
    const lignes = texte.split(/\r?\n/).map((l) => l.replace(/ /g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
    const articles = [], remises = [];
    let total = null, totalSur = false, date = null, magasin = null, enAttente = null;
    for (const l of lignes) {
      const n = normaliser(l);
      if (!date) {
        const d = l.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})\b/);
        if (d) {
          const an = d[3].length === 2 ? "20" + d[3] : d[3], mo = d[2].padStart(2, "0"), j = d[1].padStart(2, "0");
          if (+mo >= 1 && +mo <= 12 && +j >= 1 && +j <= 31 && +an >= 2015 && +an <= 2100) date = `${an}-${mo}-${j}`;
        }
      }
      if (!magasin && /\b(hyper|super|marche) u\b|\bu express\b|\butile\b|^magasins? u\b/.test(n)) magasin = l.replace(/\s*\d.*$/, "").slice(0, 40);
      const p = l.match(PRIX_FIN);
      if (/\b(a payer|net a payer|montant du|total ttc)\b/.test(n) && p) { total = montant(p[1]); totalSur = true; continue; }
      // 1re ligne TOTAL (pas SOUS-TOTAL ni TOTAL TVA, qui viennent après sur les tickets U)
      if (/\btotal\b/.test(n)) { if (!/sous|tva|ht\b/.test(n) && p && total === null) total = montant(p[1]); continue; }
      if (NON_ARTICLE.test(n)) { enAttente = null; continue; }
      const nom = p ? l.slice(0, p.index).trim() : l;
      const lettres = normaliser(nom).replace(/\b(x|kg|g|eur|e)\b/g, "").replace(/\s/g, "");
      if (lettres.length < 3) {
        // ligne de détail (« 0,850 kg x 1,99 €/kg  1,69 ») : son prix va à l'article d'avant resté sans prix
        if (p && enAttente) { enAttente.prix = montant(p[1]); enAttente = null; }
        continue;
      }
      const prix = p ? montant(p[1]) : null;
      if ((prix !== null && prix < 0) || REMISE.test(n)) { if (prix !== null) remises.push({ libelle: nom, prix: -Math.abs(prix) }); enAttente = null; continue; }
      const art = { libelle: nom.replace(/^\d+\s*x\s+/i, ""), prix };
      articles.push(art);
      enAttente = prix === null ? art : null;
    }
    const lus = articles.filter((x) => x.prix !== null);
    lus.forEach((x) => (x.id = deviner(x.libelle)));
    // tickets U : le nom du magasin n'est pas toujours écrit, seulement la ville
    if (!magasin && /\bcarte u\b|magasin u\b/.test(normaliser(texte))) magasin = "U " + (lignes[0] || "").slice(0, 30);
    const somme = lus.reduce((s, x) => s + (x.prix || 0), 0) + remises.reduce((s, x) => s + x.prix, 0);
    return { articles: lus, remises, total: total ?? Math.round(somme * 100) / 100, date, magasin };
  }

  // ---------------- Lecture du fichier ----------------
  function chargerScript(src) {
    return new Promise((ok, ko) => {
      const s = document.createElement("script");
      s.src = src; s.crossOrigin = "anonymous"; s.onload = ok;
      s.onerror = () => ko(new Error("Téléchargement impossible (pas de réseau ?)"));
      document.head.appendChild(s);
    });
  }
  async function textePdf(fichier, progres) {
    progres("Ouverture du PDF…");
    const pdfjs = await import(PDFJS + "pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs";
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()), isEvalSupported: false }).promise;
    const sortie = [];
    for (let i = 1; i <= doc.numPages; i++) {
      progres(`Lecture de la page ${i} / ${doc.numPages}…`);
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      // regroupe les morceaux de texte par ligne (même hauteur sur la page)
      const lignes = [];
      for (const it of items) {
        if (!it.str || !it.str.trim()) continue;
        const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || 8;
        let l = lignes.find((z) => Math.abs(z.y - y) < h * 0.5);
        if (!l) lignes.push((l = { y, h, morceaux: [] }));
        l.morceaux.push({ x, fin: x + (it.width || 0), s: it.str });
      }
      lignes.sort((a, b) => b.y - a.y);
      for (const l of lignes) {
        l.morceaux.sort((a, b) => a.x - b.x);
        let t = "", fin = null;
        for (const m of l.morceaux) {
          t += fin === null ? m.s : (m.x - fin > l.h * 0.25 ? "  " : "") + m.s;
          fin = m.fin;
        }
        sortie.push(t);
      }
    }
    return sortie.join("\n");
  }
  // image → canevas en niveaux de gris, réduit à 2000 px (plus rapide, et lit les HEIC de l'iPhone)
  async function preparerImage(fichier) {
    const url = URL.createObjectURL(fichier);
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("Image illisible")); i.src = url; });
      const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const ctx = c.getContext("2d");
      ctx.filter = "grayscale(1) contrast(1.4)";
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }
  async function texteImage(fichier, progres) {
    progres("Préparation de la photo…");
    const image = await preparerImage(fichier);
    if (!window.Tesseract) { progres("Téléchargement du lecteur de texte (la 1re fois seulement)…"); await chargerScript(TESSERACT); }
    const worker = await window.Tesseract.createWorker("fra", 1, {
      logger: (m) => { if (m.status === "recognizing text") progres(`Lecture du ticket… ${Math.round(m.progress * 100)} %`); },
    });
    try { return (await worker.recognize(image)).data.text; } finally { worker.terminate(); }
  }

  // ---------------- Écrans ----------------
  const vue = { res: null, texte: "", retour: "#placard" };
  const ingredientsTries = () => Object.entries(RC().INGREDIENTS).sort((a, b) => a[1][0].localeCompare(b[1][0]));

  // bouton à mettre dans un écran : un <label> autour du champ fichier (ouvre directement Fichiers / Photos)
  function bouton(texte = "Importer un ticket de caisse", classe = "bouton") {
    return `<label class="${classe} bouton-ticket">${I("receipt", 18)} ${texte}
      <input type="file" accept="application/pdf,image/*" data-ticket hidden></label>`;
  }
  function brancher(retour) {
    A().$$("[data-ticket]").forEach((c) => (c.onchange = () => { if (c.files[0]) importer(c.files[0], retour); }));
  }

  async function importer(fichier, retour) {
    const { ecran, esc } = A();
    vue.retour = retour || "#placard";
    ecran.innerHTML = `<div class="carte" style="text-align:center;padding:28px 16px">
      <div class="charge-ticket">${I("receipt", 40)}</div>
      <p style="margin:12px 0 4px"><b>${esc(fichier.name || "Ticket")}</b></p>
      <p class="doux" id="progres-ticket" style="margin:0">Lecture…</p></div>`;
    const progres = (t) => { const p = document.getElementById("progres-ticket"); if (p) p.textContent = t; };
    try {
      const pdf = fichier.type === "application/pdf" || /\.pdf$/i.test(fichier.name || "");
      let texte = pdf ? await textePdf(fichier, progres) : "";
      if (pdf && normaliser(texte).length < 20) throw new Error("Ce PDF ne contient pas de texte lisible. Fais plutôt une capture d'écran du ticket et importe l'image.");
      if (!pdf) texte = await texteImage(fichier, progres);
      vue.texte = texte;
      vue.res = analyser(texte);
      await verification();
    } catch (e) {
      ecran.innerHTML = `<div class="alerte">${esc(e.message || String(e))}</div>
        <a class="bouton secondaire" href="${vue.retour}">Retour</a>`;
    }
  }

  async function verification() {
    const { ecran, $, $$, esc, aujourdhui, DB } = A();
    const r = vue.res, ing = ingredientsTries();
    const options = (choisi) => `<option value="">— Pas pour le placard —</option>` +
      ing.map(([k, v]) => `<option value="${k}" ${k === choisi ? "selected" : ""}>${esc(v[0])}</option>`).join("");
    const ligne = (x, i) => `<div class="ticket-ligne">
        <input type="checkbox" data-coche="${i}" ${x.id ? "checked" : ""} aria-label="Ajouter au placard">
        <div class="ticket-texte"><span>${esc(x.libelle)}</span><select data-choix="${i}">${options(x.id)}</select></div>
        <span class="ticket-prix">${x.prix !== null ? euros(x.prix) : ""}</span></div>`;
    const reconnus = r.articles.map((x, i) => [x, i]).filter(([x]) => x.id);
    const autres = r.articles.map((x, i) => [x, i]).filter(([x]) => !x.id);
    let deja = false;
    try { deja = (await DB.listerTickets(r.date || aujourdhui())).some((t) => t.date === (r.date || aujourdhui()) && Math.abs(t.total - r.total) < 0.01); } catch (e) { /* table absente */ }

    ecran.innerHTML = `<a class="lien-retour" href="${vue.retour}">${I("arrow-back-up", 18)} Annuler</a>
      <div class="carte" style="margin-top:12px">
        <h2 style="margin:0 0 4px">Vérifie ton ticket</h2>
        <p class="doux" style="margin:0">${r.articles.length} article${r.articles.length > 1 ? "s" : ""} lu${r.articles.length > 1 ? "s" : ""}, dont <b>${reconnus.length}</b> reconnu${reconnus.length > 1 ? "s" : ""} dans le livre de recettes. Corrige si besoin : l'appli retiendra tes corrections pour les prochains tickets.</p>
      </div>
      ${deja ? `<div class="alerte">Un ticket du même jour et du même montant est déjà enregistré. Décoche « Noter la dépense » pour ne pas le compter deux fois.</div>` : ""}
      ${!r.articles.length ? `<div class="alerte">Aucun article trouvé sur ce ticket. Si c'est une photo, reprends-la bien à plat et éclairée. Tu peux aussi m'envoyer le « texte lu » ci-dessous pour améliorer la lecture.</div>` : ""}
      ${reconnus.length ? `<div class="carte"><h3 style="margin-top:0">Pour le placard</h3>${reconnus.map(([x, i]) => ligne(x, i)).join("")}</div>` : ""}
      ${autres.length ? `<details class="carte" ${reconnus.length ? "" : "open"}><summary><b>Autres articles (${autres.length})</b> <span class="doux">pas dans le livre de recettes</span></summary>${autres.map(([x, i]) => ligne(x, i)).join("")}</details>` : ""}
      ${r.remises.length ? `<p class="doux" style="margin:0 4px 12px">Remises : ${r.remises.map((x) => `${esc(x.libelle)} (${euros(x.prix)})`).join(", ")}</p>` : ""}
      <div class="carte">
        <div class="ligne" style="gap:12px">
          <div style="flex:1"><label>Date</label><input type="date" id="t-date" value="${r.date || aujourdhui()}"></div>
          <div style="flex:1"><label>Total (€)</label><input type="number" id="t-total" step="0.01" min="0" inputmode="decimal" value="${r.total.toFixed(2)}"></div>
        </div>
        <label>Magasin</label><input id="t-magasin" value="${esc(r.magasin || "")}" placeholder="ex. Super U">
        <label class="article" style="border:none;padding-bottom:0"><input type="checkbox" id="t-depense" ${deja ? "" : "checked"}>
          <span class="article-nom">Noter la dépense dans mon budget<span class="doux">visible dans Courses, à côté du budget de la semaine</span></span></label>
      </div>
      <button class="bouton" id="t-valider"></button>
      <details class="carte" style="margin-top:12px"><summary class="doux">Texte lu sur le ticket</summary><pre class="ticket-brut">${esc(vue.texte)}</pre></details>`;

    const majBouton = () => {
      const n = new Set($$("[data-coche]").filter((c) => c.checked).map((c) => $(`[data-choix="${c.dataset.coche}"]`).value).filter(Boolean)).size;
      $("#t-valider").innerHTML = `${I("check", 18)} ${n ? `Ajouter ${n} produit${n > 1 ? "s" : ""} au placard` : "Valider"}`;
    };
    $$("[data-choix]").forEach((s) => (s.onchange = () => {
      const i = s.dataset.choix, x = r.articles[i];
      x.id = s.value || null;
      $(`[data-coche="${i}"]`).checked = !!s.value;
      const a = appris(); a[normaliser(x.libelle)] = s.value || null;
      try { localStorage.setItem(CLE_APPRIS, JSON.stringify(a)); } catch (e) { /* stockage plein */ }
      majBouton();
    }));
    $$("[data-coche]").forEach((c) => (c.onchange = majBouton));
    majBouton();
    $("#t-valider").onclick = () => valider();
  }

  async function valider() {
    const { $, $$, DB, etat, toast } = A();
    const r = vue.res;
    $("#t-valider").disabled = true;
    const ids = [...new Set($$("[data-coche]").filter((c) => c.checked).map((c) => $(`[data-choix="${c.dataset.coche}"]`).value).filter(Boolean))];
    const messages = [];
    if (ids.length) {
      try {
        etat.profil = await DB.enregistrerProfil({ placard: M().placardAEnregistrer([...M().placard(), ...ids]) });
        messages.push(`${ids.length} produit${ids.length > 1 ? "s" : ""} ajouté${ids.length > 1 ? "s" : ""} au placard`);
      } catch (e) { toast(/placard/.test(e.message) ? "Relance installation.sql dans Supabase pour enregistrer ton placard." : "Erreur : " + e.message, 6000); $("#t-valider").disabled = false; return; }
    }
    if ($("#t-depense").checked) {
      const total = Number($("#t-total").value);
      try {
        if (!(total > 0)) throw new Error("Indique le total du ticket.");
        await DB.ajouterTicket({
          date: $("#t-date").value || A().aujourdhui(), magasin: $("#t-magasin").value.trim() || null, total,
          lignes: r.articles.map((x) => ({ l: x.libelle, p: x.prix, id: x.id || null })),
        });
        messages.push(`dépense de ${euros(total)} notée`);
      } catch (e) {
        toast(/tickets/.test(e.message) ? "Relance installation.sql dans Supabase pour enregistrer tes dépenses." : "Erreur : " + e.message, 6000);
        if (!ids.length) { $("#t-valider").disabled = false; return; }
      }
    }
    toast(messages.length ? messages.join(", ").replace(/^./, (c) => c.toUpperCase()) : "Rien à enregistrer");
    vue.res = null;
    location.hash = vue.retour;
    A().router();
  }

  // ---------------- Dépenses déjà notées ----------------
  // total des tickets d'une semaine (lundi → dimanche), null si la table n'existe pas encore
  async function depensesSemaine(lundi) {
    try {
      const fin = A().ajouterJours(lundi, 6);
      return (await A().DB.listerTickets(lundi)).filter((t) => t.date <= fin).reduce((s, t) => s + Number(t.total), 0);
    } catch (e) { return null; }
  }
  // liste des derniers tickets, dans un conteneur de l'écran Placard
  async function derniers(zone) {
    const { esc, dateFr, ajouterJours, aujourdhui, DB, toast } = A();
    let l;
    try { l = (await DB.listerTickets(ajouterJours(aujourdhui(), -60))).slice(-6).reverse(); } catch (e) { return; }
    if (!zone.isConnected) return;
    if (!l.length) { zone.innerHTML = ""; return; }
    zone.innerHTML = `<div class="carte"><h3 style="margin-top:0">Derniers tickets</h3>${l.map((t) => `<div class="ligne-sb ticket-note">
        <span>${dateFr(t.date, { weekday: "short", day: "numeric", month: "short" })}${t.magasin ? ` · ${esc(t.magasin)}` : ""}</span>
        <span><b>${euros(Number(t.total))}</b> <button class="lien" data-suppr-ticket="${t.id}" aria-label="Supprimer">${I("trash", 16)}</button></span></div>`).join("")}</div>`;
    zone.querySelectorAll("[data-suppr-ticket]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Supprimer cette dépense ? (le placard ne change pas)")) return;
      try { await DB.supprimerTicket(b.dataset.supprTicket); derniers(zone); } catch (e) { toast("Erreur : " + e.message, 5000); }
    }));
  }

  window.EcranTickets = { bouton, brancher, importer, analyser, deviner, depensesSemaine, derniers };
})();

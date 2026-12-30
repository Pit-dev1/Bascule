// =====================================================================
//  BILAN DE LA SEMAINE (onglet Accueil > « Ma semaine »)
//  Croise, du lundi au dimanche : poids, calories mangées,
//  calories brûlées (dépense du quotidien + sport) et activité.
// =====================================================================

(function () {
  const A = () => window.AppAPI;
  const K = () => window.Calories;
  const KCAL_PAR_KG = 7700;     // 1 kg de graisse ≈ 7 700 kcal
  const OBJECTIF_ENDURANCE = 150; // minutes / semaine (OMS)
  let decalage = 0;             // 0 = cette semaine, -1 = semaine dernière…

  const kcal = (v) => (v == null ? "—" : Math.round(v).toLocaleString("fr-FR"));
  const signeK = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + kcal(Math.abs(v));

  // Poids connu à une date : dernière pesée (ou poids de départ) jusqu'à ce jour
  function poidsAu(pts, date) {
    const p = [...pts].reverse().find((x) => x.date <= date);
    return p ? p.poids : pts[0].poids;
  }

  // ---------------- Calcul de la semaine ----------------
  async function donneesSemaine(lundi) {
    const { etat, DB, ajouterJours, aujourdhui, points } = A();
    const p = etat.profil, auj = aujourdhui(), pts = points();
    const jours = [...Array(7)].map((_, i) => ajouterJours(lundi, i));
    const dimanche = jours[6];
    const dansSemaine = (x) => x.date >= lundi && x.date <= dimanche;

    const [repas, acts, sante] = await Promise.all([
      DB.repasPeriode(lundi).then((l) => l.filter(dansSemaine)).catch(() => null),
      DB.listerActivites(lundi).then((l) => l.filter(dansSemaine)).catch(() => []),
      DB.listerSante(lundi).then((l) => l.filter(dansSemaine)).catch(() => []),
    ]);
    const part = K().partSport(p);

    const detail = jours.map((j) => {
      const poids = poidsAu(pts, j);
      const obj = K().objectif(p, poids);                 // mb, dépense du quotidien, objectif
      const seance = etat.seances.find((x) => x.date === j && x.terminee);
      const kSeance = seance ? K().kcalSeance(seance, obj.mb) : 0;
      const retenues = K().activitesRetenues(acts.filter((a) => a.date === j), seance?.duree_min);
      const kActs = retenues.reduce((t, a) => t + K().kcalDe(a, obj.mb), 0);
      const montre = K().journeeMontre(sante.find((x) => x.date === j), p, obj.mb);
      const sportReel = Math.max(kSeance + kActs, montre?.surplus || 0);   // le plus grand, jamais la somme
      const sport = Math.round(sportReel * part);         // part du sport comptée (réglage du profil)
      const entrees = repas ? repas.filter((r) => r.date === j) : [];
      const mange = entrees.length ? entrees.reduce((t, r) => t + Number(r.kcal || 0), 0) : null;
      const minutes = (seance?.duree_min || 0) + retenues.reduce((t, a) => t + Number(a.minutes || 0), 0);
      const endurance = retenues.filter(K().estCardio).reduce((t, a) => t + Number(a.minutes) * (Number(a.met) >= 6 ? 2 : 1), 0);
      const pesee = pts.find((x) => x.date === j && !x.depart) || null;
      const s = sante.find((x) => x.date === j);
      return {
        date: j, futur: j > auj, enCours: j === auj, poids, pesee, mange, seance: !!seance,
        quotidien: obj.depense, sport, sportReel, depense: obj.depense + sport,
        budget: obj.valeur + sport, minutes, endurance, pas: s?.pas ?? null,
      };
    });

    // Jours « complets » pour le bilan énergétique : repas notés et journée terminée
    const complets = detail.filter((d) => d.mange != null && !d.futur && !d.enCours);
    const somme = (l, k) => l.reduce((t, d) => t + d[k], 0);
    const mange = somme(complets, "mange"), depense = somme(complets, "depense");
    const ecartBudget = mange - somme(complets, "budget");
    const deficit = depense - mange;                      // > 0 : on a dépensé plus que mangé

    // Poids : pesée quotidienne → moyenne de la semaine comparée à celle de la semaine d'avant
    // (dès 3 pesées dans chacune). Sinon : dernière pesée de la semaine vs dernière avant lundi.
    const avant = [...pts].reverse().find((x) => x.date < lundi);
    const derniere = [...pts].reverse().find((x) => x.date >= lundi && x.date <= dimanche);
    const moyenne = (de, a) => { const l = pts.filter((x) => !x.depart && x.date >= de && x.date <= a); return l.length >= 3 ? { val: l.reduce((t, x) => t + x.poids, 0) / l.length, n: l.length } : null; };
    const moySem = moyenne(lundi, dimanche), moyAvant = moyenne(ajouterJours(lundi, -7), ajouterJours(lundi, -1));
    const parMoyenne = !!(moySem && moyAvant);
    const dPoids = parMoyenne ? moySem.val - moyAvant.val : avant && derniere ? derniere.poids - avant.poids : null;

    const avecPas = detail.filter((d) => d.pas != null);
    return {
      lundi, dimanche, detail, sansRepas: repas == null,
      energie: { jours: complets.length, mange, depense, deficit, ecartBudget, kgTheorique: complets.length ? -deficit / KCAL_PAR_KG : null },
      poids: { avant, derniere, delta: dPoids, parMoyenne, moySem },
      activite: {
        seances: detail.filter((d) => d.seance).length,
        prevues: (p.jours_sport || [1, 3, 5]).length,
        minutes: somme(detail, "minutes"),
        endurance: somme(detail, "endurance"),
        sport: somme(detail, "sportReel"),
        pasMoyens: avecPas.length ? Math.round(somme(avecPas, "pas") / avecPas.length) : null,
      },
    };
  }

  // ---------------- Graphique : mangé / dépensé par jour ----------------
  function graphe(b) {
    const lettres = ["L", "M", "M", "J", "V", "S", "D"];
    const max = Math.max(1, ...b.detail.flatMap((d) => [d.mange || 0, d.futur ? 0 : d.depense])) * 1.1;
    const y = (v) => 130 - (v / max) * 115;
    const barres = b.detail.map((d, i) => {
      const x = 10 + i * 46;
      const h1 = d.mange ? 130 - y(d.mange) : 0, h2 = d.futur ? 0 : 130 - y(d.depense);
      const hSport = d.futur ? 0 : 130 - y(d.sport);
      return `<rect x="${x}" y="${130 - h1}" width="15" height="${h1}" rx="4" fill="var(--principal)"/>
        <rect x="${x + 17}" y="${130 - h2}" width="15" height="${h2}" rx="4" fill="var(--lilas)" opacity=".55"/>
        <rect x="${x + 17}" y="${130 - h2}" width="15" height="${Math.min(h2, hSport)}" rx="4" fill="var(--accent)"/>
        <text x="${x + 16}" y="148" text-anchor="middle" font-size="12" fill="var(--doux)" ${d.enCours ? 'font-weight="600"' : ""}>${lettres[i]}</text>`;
    }).join("");
    return `<svg viewBox="0 0 330 155" class="svg-large" role="img" aria-label="Calories mangées et dépensées chaque jour">${barres}</svg>
      <div class="legende"><span><i style="background:var(--principal)"></i>mangé</span><span><i style="background:var(--lilas);opacity:.55"></i>dépense du quotidien</span><span><i style="background:var(--accent)"></i>sport</span></div>`;
  }

  // Compare ce que disent les calories et ce que dit la balance, sans jamais
  // dire « concordent » quand les deux vont dans des sens opposés ou sur trop peu de jours.
  function phraseVerdict(kgT, delta, jours, nb) {
    const sens = (v) => (Math.abs(v) < 0.05 ? 0 : v < 0 ? -1 : 1);
    const st = sens(kgT), sb = sens(delta);
    const j = `${jours} jour${jours > 1 ? "s" : ""} noté${jours > 1 ? "s" : ""}`;
    const theo = st === 0 ? `D'après tes calories, ton poids aurait dû rester stable sur ${j}`
      : `D'après tes calories, tu aurais dû ${st < 0 ? "perdre" : "prendre"} environ <b>${nb(Math.abs(kgT))} kg</b> sur ${j}`;
    const bal = sb === 0 ? "La balance n'a pas bougé." : `La balance indique <b>${sb < 0 ? "−" : "+"}${nb(Math.abs(delta))} kg</b>.`;
    let suite;
    if (jours < 5)
      suite = `Sur seulement ${jours} jour${jours > 1 ? "s" : ""}, c'est trop tôt pour comparer : l'eau et la digestion font bouger la balance d'environ 1 kg d'un jour à l'autre. Regarde plutôt la tendance sur 1 à 2 semaines.`;
    else if (st === sb && Math.abs(delta - kgT) < 0.5)
      suite = "La balance confirme tes calories.";
    else if (st === sb || st === 0 || sb === 0)
      suite = "L'écart est normal sur une semaine : l'eau, le sel et la digestion font varier le poids d'environ 1 kg. Regarde la tendance sur 2 à 3 semaines.";
    else if (st < 0)
      suite = "La balance va dans l'autre sens, mais c'est normal sur une semaine : l'eau, le sel et la digestion font varier le poids d'environ 1 kg et masquent la perte. Si ça dure 2 à 3 semaines, vérifie que tous tes repas sont bien notés.";
    else
      suite = "La balance va dans l'autre sens : tant mieux, mais sur une semaine l'eau, le sel et la digestion font varier le poids d'environ 1 kg. Regarde la tendance sur 2 à 3 semaines.";
    return `${theo}. ${bal} ${suite}`;
  }

  // ---------------- Écran ----------------
  async function afficher() {
    const { ecran, esc, nb, dateFr, ajouterJours, aujourdhui, lundiDe, etat } = A();
    const lundi = ajouterJours(lundiDe(aujourdhui()), 7 * decalage);
    const debut = lundiDe(etat.profil.date_depart);
    const titre = decalage === 0 ? "Cette semaine" : decalage === -1 ? "Semaine dernière" : `Semaine du ${dateFr(lundi, { day: "numeric", month: "long" })}`;
    ecran.innerHTML = `
      <div class="nav-semaine">
        <button class="bouton petit secondaire" id="sem-prec" ${lundi <= debut ? "disabled" : ""} aria-label="Semaine précédente">‹</button>
        <div><b>${titre}</b><div class="doux">du ${dateFr(lundi, { day: "numeric", month: "short" })} au ${dateFr(ajouterJours(lundi, 6), { day: "numeric", month: "short" })}</div></div>
        <button class="bouton petit secondaire" id="sem-suiv" ${decalage >= 0 ? "disabled" : ""} aria-label="Semaine suivante">›</button>
      </div>
      <div id="bilan-semaine"><div class="carte doux">Chargement…</div></div>`;
    ecran.querySelector("#sem-prec").onclick = () => { decalage--; afficher(); };
    ecran.querySelector("#sem-suiv").onclick = () => { decalage++; afficher(); };

    let b;
    try { b = await donneesSemaine(lundi); }
    catch (e) { ecran.querySelector("#bilan-semaine").innerHTML = `<div class="carte">Impossible de charger la semaine : ${esc(e.message)}</div>`; return; }
    const zone = ecran.querySelector("#bilan-semaine");
    if (!zone) return;   // on a changé d'écran entre-temps

    const e = b.energie, po = b.poids, ac = b.activite;
    const tuile = (label, val, cmp, cls) => `<div class="tuile"><div class="doux">${label}</div><div class="moyen">${val}</div><div class="petit-txt ${cls || ""}">${cmp}</div></div>`;

    // Phrase de synthèse : ce que disent les calories vs ce que dit la balance
    let verdict = "";
    if (e.jours && po.delta != null) verdict = phraseVerdict(e.kgTheorique, po.delta, e.jours, nb);
    else if (e.jours) verdict = `D'après tes calories, ${e.kgTheorique <= 0 ? "perte" : "prise"} théorique d'environ <b>${nb(Math.abs(e.kgTheorique))} kg</b> sur ${e.jours} jour${e.jours > 1 ? "s" : ""} noté${e.jours > 1 ? "s" : ""}. Pèse-toi pour comparer avec la balance.`;
    else verdict = b.sansRepas ? "Suivi des repas non activé : le bilan des calories n'est pas disponible." : "Aucune journée complète avec des repas notés : note tes repas pour obtenir le bilan des calories.";

    zone.innerHTML = `
      <div class="carte mise-en-avant">
        <div class="bilan">
          ${tuile("Poids", po.delta == null ? (po.derniere ? nb(po.derniere.poids) + " kg" : "—") : (po.delta <= 0 ? "−" : "+") + nb(Math.abs(po.delta)) + " kg",
            po.parMoyenne ? `moyenne de ${po.moySem.n} pesées : ${nb(po.moySem.val)} kg, vs semaine d'avant` : po.derniere ? `pesée du ${dateFr(po.derniere.date, { weekday: "short", day: "numeric" })} : ${nb(po.derniere.poids)} kg` : "pas de pesée cette semaine", po.delta != null ? (po.delta <= 0 ? "vert" : "orange") : "")}
          ${tuile("Solde calories", e.jours ? signeK(-e.deficit) : "—", e.jours ? `≈ ${e.kgTheorique <= 0 ? "−" : "+"}${nb(Math.abs(e.kgTheorique))} kg théorique` : "repas à noter", e.jours ? (e.deficit >= 0 ? "vert" : "orange") : "")}
        </div>
        <p style="margin:12px 2px 0">${verdict}</p>
      </div>

      <div class="carte"><h3>Calories</h3>
        <div class="bilan">
          ${tuile("Mangé", e.jours ? kcal(e.mange) : "—", e.jours ? `≈ ${kcal(e.mange / e.jours)} / jour` : "")}
          ${tuile("Dépensé (estimé)", e.jours ? kcal(e.depense) : "—", e.jours ? `≈ ${kcal(e.depense / e.jours)} / jour` : "")}
          ${tuile("Vs objectif + sport", e.jours ? signeK(e.ecartBudget) : "—", e.jours ? (e.ecartBudget <= 0 ? "dans le budget" : "au-dessus du budget") : "", e.jours ? (e.ecartBudget <= 0 ? "vert" : "orange") : "")}
          ${tuile("Brûlé au sport", kcal(ac.sport), `${Math.round(K().partSport(etat.profil) * 100)} % compté dans le budget`)}
        </div>
        <div style="margin-top:12px">${graphe(b)}</div>
      </div>

      <div class="carte"><h3>Activité</h3>
        <div class="bilan">
          ${tuile("Séances", `${ac.seances} / ${ac.prevues}`, "programme", ac.seances >= ac.prevues ? "vert" : "")}
          ${tuile("Temps de sport", `${ac.minutes} min`, "séances + activités libres")}
          ${tuile("Endurance", `${ac.endurance} min`, `objectif ${OBJECTIF_ENDURANCE} min`, ac.endurance >= OBJECTIF_ENDURANCE ? "vert" : "")}
          ${tuile("Pas", ac.pasMoyens == null ? "—" : ac.pasMoyens.toLocaleString("fr-FR"), ac.pasMoyens == null ? "montre non synchronisée" : "moyenne / jour")}
        </div>
      </div>

      <div class="carte"><h3>Jour par jour</h3>
        <div style="overflow-x:auto"><table class="table-bilan">
          <thead><tr><th>Jour</th><th>Mangé</th><th>Dépensé</th><th>Solde</th><th>Sport</th><th>Poids</th></tr></thead>
          <tbody>${b.detail.map((d) => `<tr class="${d.futur ? "futur" : ""}">
            <td>${d.enCours ? "<b>" : ""}${dateFr(d.date, { weekday: "short", day: "numeric" })}${d.enCours ? "</b>" : ""}</td>
            <td>${d.mange == null ? "—" : kcal(d.mange)}</td>
            <td>${d.futur ? "—" : kcal(d.depense)}</td>
            <td class="${d.mange == null || d.futur ? "" : d.mange - d.depense <= 0 ? "vert" : "orange-txt"}">${d.mange == null || d.futur ? "—" : signeK(d.mange - d.depense)}</td>
            <td>${d.minutes ? d.minutes + " min" : "—"}</td>
            <td>${d.pesee ? nb(d.pesee.poids) : "—"}</td></tr>`).join("")}</tbody>
        </table></div>
        <p class="doux" style="margin:12px 2px 0">Dépensé = dépense du quotidien estimée (métabolisme × activité de ton profil) + sport compté. Solde négatif = tu as dépensé plus que mangé. En gras : aujourd'hui (journée en cours, pas encore comptée dans le bilan des calories, qui ne retient que les journées terminées avec des repas notés).</p>
      </div>`;
  }

  window.EcranBilan = { afficher, donneesSemaine };
})();

// =====================================================================
//  CARNET DE PROGRESSION
//  Garde ce qui a été fait à chaque exercice (répétitions, secondes,
//  kilos) et calcule quoi viser à la séance suivante.
//
//  Rangement : dans la séance elle-même (seances.contenu.perf), donc
//  aucune table à ajouter :
//    perf = { idExercice: { unite: "reps"|"temps", series: [12, 12, 10], kg: 20|null, leger: true? } }
//  Pour un exercice d'un seul côté, les valeurs sont « par côté ».
//
//  Règle (double progression) : on ajoute d'abord des répétitions,
//  jusqu'en haut de la fourchette, puis on ajoute un peu de poids et
//  on repart du bas. Douleur ou séance trop dure : on n'augmente pas.
// =====================================================================

(function () {
  // ------------------------------------------------------------------
  //  RÉGLAGES (modifiables)
  // ------------------------------------------------------------------
  const R = {
    margeReps: 3,            // « 12 répétitions » devient la fourchette 12 à 15
    plafondReps: 20,         // sans poids : au-delà, mieux vaut un exercice plus dur
    pasTemps: 5,             // secondes ajoutées d'une séance à l'autre
    plafondTemps: 60,        // au-delà, mieux vaut un exercice plus dur
    pauseJours: 21,          // après une coupure plus longue, on refait comme la dernière fois
    semaineLegere: 6,        // une semaine allégée toutes les 6 semaines du programme…
    seancesAvantLegere: 8,   // …seulement si au moins 8 séances ont été faites dans les 35 jours
    partLegere: 0.7,         // part du travail habituel gardée en semaine allégée
  };
  // Exercices avec une charge : pas = kilos ajoutés d'un coup
  const CHARGES = {
    goblet_squat: 2, souleve_roumain: 2, developpe_halteres_assis: 1, rowing_haltere: 2, curl_halteres: 1, kb_swing: 4,
    presse_cuisses: 5, leg_extension: 5, leg_curl: 5, chest_press: 5, shoulder_press: 2.5, tirage_vertical: 5, rowing_machine: 5, face_pull: 2.5,
  };
  // Exercice un cran plus dur, proposé quand le plafond est atteint
  const PLUS_DUR = {
    assis_debout: "squat_chaise", squat_chaise: "squat", squat: "fente_arriere_appui",
    pompes_mur: "pompes_inclinees", pompes_inclinees: "pompes_genoux", planche_genoux: "planche",
  };

  // ---------------- Outils ----------------
  const exo = (id) => (window.EXERCICES || []).find((e) => e.id === id);
  const jours = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
  const nombre = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : null; };
  const kgFr = (kg) => Number(kg).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " kg";
  const aCharge = (id) => id in CHARGES;
  const pasCharge = (id) => CHARGES[id] || 1;

  // « 12 à 15 répétitions » -> [12, 15] ; « 45 s » -> [45, 60]
  function fourchette(it) {
    const n = (String(it.detail).match(/\d+/g) || []).map(Number);
    const bas = n[0] || (it.mesure === "temps" ? 30 : 10);
    if (it.mesure === "temps") return [bas, Math.max(R.plafondTemps, bas)];
    return [bas, n[1] || bas + R.margeReps];
  }

  // [13, 13, 13] -> « 3 × 13 répétitions · 20 kg »
  function texte(p, id) {
    const s = p.series, mot = p.unite === "temps" ? " s" : s.length === 1 && s[0] === 1 ? " répétition" : " répétitions";
    const v = s.length > 1 && s.every((x) => x === s[0]) ? `${s.length} × ${s[0]}` : s.join(", ");
    return v + mot + (exo(id)?.cotes ? " par côté" : "") + (p.kg ? ` · ${kgFr(p.kg)}` : "");
  }

  // Enlève les cases vides et les valeurs impossibles
  function nettoyer(perf) {
    const res = {};
    for (const [id, p] of Object.entries(perf || {})) {
      const max = p?.unite === "temps" ? 900 : 300;
      const series = (p?.series || []).map((x) => Math.round(nombre(x) || 0)).filter((x) => x > 0 && x <= max);
      if (!series.length) continue;
      const kg = nombre(p.kg);
      res[id] = { unite: p.unite === "temps" ? "temps" : "reps", series, kg: kg && kg <= 500 ? kg : null, ...(p.leger ? { leger: true } : {}) };
    }
    return res;
  }

  // ---------------- Historique ----------------
  // Du plus récent au plus ancien, avant la date donnée
  function historique(seances, id, avant) {
    return (seances || [])
      .filter((s) => s.terminee && (!avant || s.date < avant) && s.contenu?.perf?.[id])
      .map((s) => ({ date: s.date, ressenti: s.ressenti, douleur: s.douleur, ...nettoyer({ [id]: s.contenu.perf[id] })[id] }))
      .filter((h) => h.series)
      .sort((a, b) => b.date.localeCompare(a.date));
  }
  function semaineLegere(seance, seances) {
    if (!seance.semaine || seance.semaine % R.semaineLegere !== 0) return false;
    return (seances || []).filter((s) => s.terminee && s.date < seance.date && jours(s.date, seance.date) <= 35).length >= R.seancesAvantLegere;
  }

  // ---------------- Objectif du jour pour un exercice ----------------
  // Renvoie { unite, bas, series|null, kg, raison, derniere, leger, plusDur }
  function objectif(it, tours, seances, date, legere) {
    const [bas, haut] = fourchette(it), temps = it.mesure === "temps", charge = aCharge(it.id);
    const res = { unite: temps ? "temps" : "reps", bas, series: null, kg: null };
    const passe = historique(seances, it.id, date);
    if (!passe.length) return res;
    // une séance allégée exprès ne sert pas de point de départ
    const d = passe.find((h) => !h.leger) || passe[0];
    res.derniere = { date: d.date, unite: d.unite, series: d.series, kg: d.kg };
    if (d.unite !== res.unite) return res;

    // on part de la dernière fois, ramenée au nombre de tours d'aujourd'hui
    const min = Math.min(...d.series);
    const base = [...Array(tours)].map((_, i) => d.series[i] ?? min);
    const pose = (series, kg, raison, plus) => Object.assign(res, { series: series.map((x) => Math.max(1, Math.round(x))), kg: kg || null, raison }, plus);
    const pas = pasCharge(it.id);
    const arrondir = (kg) => Math.max(pas, Math.floor(kg / pas) * pas);
    const memeChose = (raison) => pose(base, d.kg, raison);

    if (d.douleur) return pose(base.map((x) => x * 0.8), d.kg && Math.min(d.kg, arrondir(d.kg * 0.9)), "Douleur signalée la dernière fois : on allège. Arrête l'exercice si elle revient.");
    if (legere) return pose(base.map((x) => x * R.partLegere), d.kg, "Semaine allégée : tu en fais moins pour récupérer.", { leger: true });
    if (jours(d.date, date) > R.pauseJours) return memeChose("Ça fait un moment : refais comme la dernière fois.");
    const derniereSeance = (seances || []).filter((s) => s.terminee && s.date < date).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (derniereSeance?.douleur) return memeChose("Douleur signalée à ta dernière séance : on n'augmente pas aujourd'hui.");
    if (charge && d.kg > pas && min < bas - 3 && d.ressenti >= 4) return pose(base.map(() => bas), Math.min(d.kg - pas, arrondir(d.kg - pas)), "C'était trop lourd : un peu moins de poids, plus de répétitions.");
    if (d.ressenti >= 5) return memeChose("C'était trop dur : refais la même chose avant d'augmenter.");

    const plafond = temps ? haut : charge ? haut : Math.max(haut, R.plafondReps);
    if (base.every((x) => x >= plafond) && d.series.length >= tours) {
      if (charge && d.kg) return pose(base.map(() => bas), d.kg + pas, `Tu as fait ${plafond} partout : ajoute environ ${kgFr(pas)} et repars à ${bas}.`);
      if (charge) return pose(base.map(() => bas), null, "Tu as fait le maximum partout : prends un peu plus lourd et note tes kilos.");
      return pose(base.map((x) => Math.min(x, Math.max(plafond, min))), null, `Tu es en haut de l'échelle : ${temps ? "garde cette durée" : "descends plus lentement (3 secondes)"} ou passe à un exercice plus dur.`, { plusDur: PLUS_DUR[it.id] || null });
    }
    // sinon : un peu plus sur les tours les plus faibles, ou partout s'ils sont égaux
    const plus = temps ? R.pasTemps : 1, max = Math.max(...base), egaux = base.every((x) => x === max);
    return pose(base.map((x) => (egaux || x < max ? Math.max(x, Math.min(plafond, x + plus)) : x)), d.kg,
      egaux ? `${plus}${temps ? " s" : " répétition"} de plus par tour que la dernière fois.` : "Rapproche-toi de ton meilleur tour.");
  }

  // Ajoute l'objectif à chaque exercice de renforcement de la séance
  function preparer(seance, seances) {
    if (!seance || seance.type === "repos") return seance;
    const legere = semaineLegere(seance, seances);
    let allege = false;
    seance.blocs.filter((b) => b.type === "circuit").forEach((b) => b.items.forEach((it) => {
      if (!it.id) return;
      it.objectif = objectif(it, b.tours || 2, seances, seance.date, legere);
      allege ||= !!it.objectif.leger;
    }));
    if (allege) (seance.conseils ||= []).unshift("Semaine allégée : mêmes exercices, mais environ un tiers de moins. C'est prévu, ton corps récupère avant de repartir.");
    return seance;
  }

  // ---------------- Notes du jour (gardées sur l'appareil jusqu'à la validation) ----------------
  const cle = (date) => "perf_" + date;
  // enreg : séance déjà enregistrée ce jour-là (rouverte avec « Modifier »)
  function lireNotes(date, enreg) {
    try { const n = JSON.parse(localStorage.getItem(cle(date)) || "null"); if (n) return n; } catch (e) {}
    return enreg?.contenu?.perf ? JSON.parse(JSON.stringify(enreg.contenu.perf)) : {};
  }
  const ecrireNotes = (date, notes) => localStorage.setItem(cle(date), JSON.stringify(notes));
  function noter(date, enreg, id, perf) {
    const n = lireNotes(date, enreg);
    if (perf) n[id] = perf; else delete n[id];
    ecrireNotes(date, n);
  }
  // Un seul tour, depuis la séance guidée
  function noterTour(date, enreg, p, valeur, kg) {
    const n = lireNotes(date, enreg), e = n[p.id]?.unite === p.unite ? n[p.id] : { unite: p.unite, series: [] };
    while (e.series.length < p.tour) e.series.push(null);
    e.series[p.tour - 1] = valeur;
    e.kg = kg || null;
    if (p.leger) e.leger = true;
    n[p.id] = e;
    ecrireNotes(date, n);
  }
  const oublierNotes = (date) => localStorage.removeItem(cle(date));

  // ---------------- Carnet : tout ce qui a été noté, exercice par exercice ----------------
  function carnet(seances) {
    const ids = new Set((seances || []).filter((s) => s.terminee).flatMap((s) => Object.keys(nettoyer(s.contenu?.perf))));
    return [...ids].filter(exo).map((id) => {
      const h = historique(seances, id);
      const meilleur = h.reduce((a, x) => ((x.kg || 0) > (a.kg || 0) || ((x.kg || 0) === (a.kg || 0) && Math.max(...x.series) > Math.max(...a.series)) ? x : a));
      return { id, nom: exo(id).nom, historique: h, meilleur: { ...meilleur, series: [Math.max(...meilleur.series)] } };
    }).sort((a, b) => b.historique[0].date.localeCompare(a.historique[0].date) || a.nom.localeCompare(b.nom));
  }

  window.Progression = { R, objectif, preparer, historique, carnet, texte, nettoyer, nombre, kgFr, aCharge, pasCharge, lireNotes, noter, noterTour, oublierNotes };
})();

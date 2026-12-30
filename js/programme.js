// =====================================================================
//  MOTEUR DU PROGRAMME SPORTIF
//  Construit la séance du jour à partir du profil, du matériel coché
//  et du ressenti des séances précédentes.
//
//  Bases utilisées (voir README) :
//   - OMS / HAS : 150 à 300 min/semaine d'endurance modérée
//     + renforcement musculaire au moins 2 fois/semaine
//   - HAS obésité 2022 : commencer progressivement, privilégier les
//     activités en décharge / faible impact, adapter à la douleur
//   - ACSM : monter progressivement vers 250 min/semaine pour une
//     perte de poids significative
// =====================================================================

(function () {
  const C = window.APP_CONFIG;

  // ---- Paramètres de renforcement par niveau (0 = grand débutant) ----
  // Modifie ces valeurs pour rendre le programme plus doux / plus dur.
  const RENFO = [
  //  tours    : nombre de tours proposé par défaut dans la séance guidée
  //  dureeReps: temps (s) laissé pour un exercice en répétitions dans le chrono
    { series: "1 à 2", tours: 1, reps: "8 à 10",  secondes: 15, dureeReps: 40, repos: 90, nbExos: 4 },
    { series: "2",     tours: 2, reps: "10 à 12", secondes: 20, dureeReps: 40, repos: 75, nbExos: 5 },
    { series: "2 à 3", tours: 2, reps: "12",      secondes: 30, dureeReps: 45, repos: 60, nbExos: 6 },
    { series: "3",     tours: 3, reps: "12 à 15", secondes: 40, dureeReps: 45, repos: 60, nbExos: 6 },
    { series: "3 à 4", tours: 3, reps: "12 à 15", secondes: 45, dureeReps: 50, repos: 45, nbExos: 7 },
  ];
  const NIVEAU_BASE = { sedentaire: 0, debutant: 1, intermediaire: 2, confirme: 3 };
  const NOMS_NIVEAU = ["Grand débutant", "Débutant", "Intermédiaire", "Avancé", "Confirmé"];
  const ORDRE_GROUPES = ["jambes", "poussee", "tirage", "hanches", "gainage", "jambes", "tirage"];

  // ---------------- Outils ----------------
  function imc(poids, tailleCm) {
    const t = tailleCm / 100;
    return poids / (t * t);
  }
  function classeImc(v) {
    if (v < 18.5) return "Maigreur";
    if (v < 25) return "Poids normal";
    if (v < 30) return "Surpoids";
    if (v < 35) return "Obésité modérée (classe I)";
    if (v < 40) return "Obésité sévère (classe II)";
    return "Obésité massive (classe III)";
  }
  function age(dateNaissance) {
    if (!dateNaissance) return null;
    const d = new Date(dateNaissance), n = new Date();
    let a = n.getFullYear() - d.getFullYear();
    if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
    return a;
  }
  // Générateur pseudo-aléatoire reproductible (même jour = même séance)
  function rng(seedStr) {
    let h = 2166136261;
    for (const c of seedStr) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function melange(liste, r) {
    const a = liste.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };

  // ---------------- Adaptation à la personne ----------------
  function niveauEffectif(profil) {
    let n = NIVEAU_BASE[profil.niveau] ?? 0;
    const a = age(profil.date_naissance);
    if (a && a >= 65) n -= 1;
    n += profil.palier || 0;                 // ajusté selon le ressenti
    return Math.max(0, Math.min(4, n));
  }
  function impactsAutorises(profil, imcActuel) {
    const lim = profil.limitations || [];
    if (imcActuel >= C.imcFaibleImpact || lim.includes("genoux") || lim.includes("dos")) return ["faible"];
    if (imcActuel >= 30) return ["faible", "moyen"];
    return ["faible", "moyen", "fort"];
  }
  function semaineDuProgramme(profil, date) {
    const debut = new Date(profil.programme_debut || profil.date_depart || date);
    return Math.max(1, Math.floor((new Date(date) - debut) / (7 * 864e5)) + 1);
  }
  function cardioHebdo(profil, semaine) {
    const dep = C.cardioMinutesDepart[profil.niveau] ?? 60;
    return Math.min(C.cardioMinutesObjectif, Math.max(dep, dep + C.cardioProgressionHebdo * (semaine - 1)));
  }

  function exercicesDisponibles(profil, lieu, niveau, impacts) {
    const materiel = new Set(lieu === "salle" ? profil.materiel_salle || [] : profil.materiel_maison || []);
    const lim = profil.limitations || [];
    return window.EXERCICES.filter((e) =>
      e.lieux.includes(lieu) &&
      e.materiel.every((m) => materiel.has(m)) &&
      impacts.includes(e.impact) &&
      niveau >= e.niveau[0] && niveau <= e.niveau[1] &&
      !e.eviter.some((x) => lim.includes(x))
    );
  }

  // ---------------- Construction de la séance ----------------
  // options.variante     : n° de tirage (bouton "Changer la séance")
  // options.remplacements : { idExerciceOrigine: idNouvelExercice } (bouton « remplacer » sur un exercice)
  function seanceDuJour(profil, dateStr, poidsActuel, lieuChoisi, options = {}) {
    const date = new Date(dateStr + "T12:00:00");
    const jour = date.getDay();               // 0 = dimanche
    const joursSport = (profil.jours_sport || [1, 3, 5]).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const lieu = lieuChoisi || profil.lieu || "maison";
    const imcActuel = imc(poidsActuel, profil.taille_cm);
    const niveau = niveauEffectif(profil);
    const impacts = impactsAutorises(profil, imcActuel);
    const semaine = semaineDuProgramme(profil, date);
    const r = rng(dateStr + (profil.id || "") + lieu + (options.variante ? ":" + options.variante : ""));
    const dispo = exercicesDisponibles(profil, lieu, niveau, impacts);
    const parGroupe = (g) => melange(dispo.filter((e) => e.groupe === g), r);
    const p = RENFO[niveau];
    const cardioSemaine = cardioHebdo(profil, semaine);
    const dureeMax = profil.duree_seance || 45;

    const base = { date: dateStr, lieu, semaine, niveau, nomNiveau: NOMS_NIVEAU[niveau], cardioSemaine, impacts, blocs: [], conseils: [] };

    // ---- Jour de repos : repos actif ----
    if (!joursSport.includes(jour)) {
      base.type = "repos";
      base.titre = "Repos actif";
      base.blocs.push({ titre: "Au programme", type: "info", items: [
        { nom: "Marche tranquille", detail: "15 à 30 min si l'envie est là", consigne: "Aucune obligation : le repos fait partie du programme." },
        { nom: "Bouger 1 min toutes les heures", detail: "Se lever, marcher, s'étirer", consigne: "La HAS recommande de couper les longues périodes assises." },
      ]});
      const etir = parGroupe("etirement").slice(0, 3);
      if (etir.length) base.blocs.push({ titre: "Mobilité (facultatif, 5 min)", type: "retour", items: etir.map((e) => item(e, "30 s", null, 30)) });
      if (options.cardioFait?.minutes) base.conseils.push(`Séance libre enregistrée : ${options.cardioFait.libelle}.`);
      base.dureeEstimee = 20;
      return base;
    }

    const index = joursSport.indexOf(jour);
    const type = joursSport.length <= 2 ? "complet" : index % 2 === 0 ? "renfo" : "cardio";
    base.type = type;
    base.titre = { complet: "Séance complète", renfo: "Renforcement + cardio", cardio: "Endurance + gainage" }[type];

    // Échauffement
    base.blocs.push({ titre: "Échauffement (5 min)", type: "echauffement", items: parGroupe("echauffement").slice(0, 3).map((e) => item(e, "1 à 2 min", null, 100)) });

    // Minutes de cardio de la séance
    let cardioMin = Math.round(cardioSemaine / joursSport.length / 5) * 5;
    if (type === "cardio") cardioMin = Math.round((cardioMin * 1.3) / 5) * 5;
    if (type === "renfo") cardioMin = Math.round((cardioMin * 0.7) / 5) * 5;
    cardioMin = Math.max(10, Math.min(cardioMin, dureeMax - 15));

    // Renforcement (retiré si une séance libre de renforcement a déjà été faite ce jour-là)
    let nbRenfo = 0;
    if (type !== "cardio" && options.renfoFait) {
      base.renfoFait = true;
      base.conseils.push(`Renforcement déjà fait aujourd'hui (${options.renfoFait.libelle}) : il est retiré du programme, il reste l'endurance et les étirements.`);
      base.titre = "Endurance + mobilité";
    }
    if (type !== "cardio" && !options.renfoFait) {
      let nb = p.nbExos;
      if (dureeMax <= 30) nb = Math.min(nb, 4);
      const choisis = choisirRenfo(parGroupe, nb);
      nbRenfo = choisis.length;
      base.blocs.push({
        titre: `Renforcement en circuit — ${p.series} tour(s), repos ${p.repos} s`,
        type: "circuit", tours: p.tours, repos: p.repos,
        items: choisis.map((e) => item(e, e.mesure === "reps" ? `${p.reps} répétitions` : `${p.secondes} s`, null, e.mesure === "reps" ? p.dureeReps : p.secondes)),
      });
    }

    // Cardio
    const cardios = parGroupe("cardio");
    const cardio = cardios[0] || window.EXERCICES.find((e) => e.id === "cardio_maison");
    const blocCardio = { titre: `Endurance — ${cardioMin} min`, type: "cardio", minutes: cardioMin, intensite: null, fractionne: niveau >= 3 && type === "cardio", items: [] };
    const intensite = niveau >= 3 && type === "cardio"
      ? "Fractionné doux : 2 min à 7/10 d'essoufflement puis 2 min à 5/10"
      : "Intensité modérée : essoufflement 5-6/10 (on peut parler, pas chanter)";
    blocCardio.intensite = intensite;
    blocCardio.items.push(item(cardio, `${cardioMin} min`, intensite, cardioMin * 60));
    if (cardioMin >= 30 && cardios[1]) blocCardio.note = `Tu peux couper en deux : ${Math.round(cardioMin / 2)} min de ${cardio.nom.toLowerCase()} + ${Math.round(cardioMin / 2)} min de ${cardios[1].nom.toLowerCase()}.`;

    // Séance libre déjà faite ce jour-là (marche, course…) : l'endurance prévue
    // est raccourcie, ou retirée si elle est couverte.
    const fait = options.cardioFait;
    let cardioRestant = cardioMin;
    if (fait && fait.minutes > 0) {
      cardioRestant = cardioMin - fait.minutes;
      if (cardioRestant < 10) {
        cardioRestant = 0;
        base.enduranceFaite = true;
        base.conseils.push(`Endurance du jour couverte par ta séance libre (${fait.libelle}). Le cardio est retiré du programme.`);
        if (type === "cardio") base.titre = "Gainage + mobilité";
        else if (base.renfoFait) base.titre = "Mobilité (séance faite en libre)";
      } else {
        blocCardio.minutes = cardioRestant;
        blocCardio.titre = `Endurance — ${cardioRestant} min (${fait.minutes} min déjà faites)`;
        blocCardio.items[0] = { ...blocCardio.items[0], detail: `${cardioRestant} min`, duree: cardioRestant * 60 };
        delete blocCardio.note;
        base.conseils.push(`Ta séance libre (${fait.libelle}) compte déjà ${fait.minutes} min d'endurance.`);
      }
    }
    if (cardioRestant > 0) base.blocs.push(blocCardio);

    // Gainage en séance endurance
    if (type === "cardio") {
      const g = parGroupe("gainage").slice(0, 2);
      if (g.length) base.blocs.push({ titre: "Gainage — 2 tours", type: "circuit", tours: 2, repos: 45, items: g.map((e) => item(e, e.mesure === "reps" ? `${p.reps} répétitions` : `${p.secondes} s`, null, e.mesure === "reps" ? p.dureeReps : p.secondes)) });
    }

    // Retour au calme
    base.blocs.push({ titre: "Retour au calme (5 min)", type: "retour", items: parGroupe("etirement").slice(0, 3).map((e) => item(e, "30 s", null, 30)) });

    appliquerRemplacements(base, options.remplacements, p);
    base.variante = options.variante || 0;

    // Conseils personnalisés
    if (imcActuel >= C.imcFaibleImpact) base.conseils.push("Programme sans sauts ni course pour protéger tes articulations (IMC ≥ " + C.imcFaibleImpact + ").");
    if ((profil.limitations || []).length) base.conseils.push("Exercices adaptés à : " + profil.limitations.join(", ") + ". Arrête un exercice s'il réveille une douleur.");
    base.conseils.push(`Objectif endurance cette semaine : ${cardioSemaine} min (semaine ${semaine} du programme).`);

    base.dureeEstimee = 10 + cardioRestant + (type === "cardio" ? 8 : nbRenfo * 3);
    return base;
  }

  // Remplace les exercices choisis par la personne (en gardant séries / durées du bloc)
  function appliquerRemplacements(seance, rem, p) {
    if (!rem || !Object.keys(rem).length) return;
    seance.blocs.forEach((b) => {
      b.items = b.items.map((it) => {
        const e = rem[it.id] && window.EXERCICES.find((x) => x.id === rem[it.id]);
        if (!e) return it;
        if (b.type === "circuit") return { ...item(e, e.mesure === "reps" ? `${p.reps} répétitions` : `${p.secondes} s`, null, e.mesure === "reps" ? p.dureeReps : p.secondes), origine: it.id };
        if (b.type === "cardio") return { ...item(e, it.detail, b.intensite, it.duree), origine: it.id };
        return { ...item(e, it.detail, null, it.duree), origine: it.id };
      });
    });
  }

  // Exercices compatibles pour remplacer un exercice de la séance (même famille)
  function alternatives(profil, seance, idExercice, poidsActuel) {
    const ex = window.EXERCICES.find((x) => x.id === idExercice);
    if (!ex) return [];
    const imcActuel = imc(poidsActuel, profil.taille_cm);
    const dispo = exercicesDisponibles(profil, seance.lieu, niveauEffectif(profil), impactsAutorises(profil, imcActuel));
    const presents = new Set(seance.blocs.flatMap((b) => b.items.map((i) => i.id)));
    return dispo.filter((e) => e.groupe === ex.groupe && !presents.has(e.id));
  }

  function choisirRenfo(parGroupe, nb) {
    const pools = {};
    const res = [], pris = new Set();
    for (const g of ORDRE_GROUPES) {
      if (res.length >= nb) break;
      pools[g] = pools[g] || parGroupe(g);
      const e = pools[g].find((x) => !pris.has(x.id));
      if (e) { res.push(e); pris.add(e.id); }
    }
    return res;
  }

  // duree = secondes utilisées par le chrono de la séance guidée
  function item(e, detail, extra, duree) {
    return { id: e.id, nom: e.nom, detail: e.cotes && detail ? detail + " par côté" : detail, mesure: e.mesure, duree, consigne: extra ? extra + ". " + e.consigne : e.consigne };
  }

  // ---------------- Ajustement selon le ressenti ----------------
  // ressenti : 1 trop facile, 2 facile, 3 bien, 4 dur, 5 trop dur
  // Renvoie -1, 0 ou +1 à ajouter au "palier" du profil.
  function ajustementPalier(seances, profil) {
    const faites = seances.filter((s) => s.terminee && s.ressenti).sort((a, b) => b.date.localeCompare(a.date));
    if (profil.palier_maj && faites.length && faites[0].date <= profil.palier_maj) return 0;
    const recentes = faites.filter((s) => !profil.palier_maj || s.date > profil.palier_maj);
    if (recentes.length && recentes[0].douleur) return -1;
    if (recentes.length >= 2 && recentes.slice(0, 2).every((s) => s.ressenti >= 5)) return -1;
    if (recentes.length >= 3 && recentes.slice(0, 3).every((s) => s.ressenti <= 2)) return +1;
    return 0;
  }

  window.Programme = { imc, classeImc, age, seanceDuJour, alternatives, ajustementPalier, niveauEffectif, semaineDuProgramme, cardioHebdo, iso, NOMS_NIVEAU };
})();

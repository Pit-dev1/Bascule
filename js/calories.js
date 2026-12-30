// =====================================================================
//  CALORIES : réglages et calculs (modifiables)
//  - objectif calorique du jour
//  - calories brûlées par les séances et les activités
//  - portions par défaut des aliments
// =====================================================================

(function () {
  // ------------------------------------------------------------------
  //  RÉGLAGES DE L'OBJECTIF
  // ------------------------------------------------------------------
  const R = {
    // Activité de la journée HORS sport (le sport est compté à part)
    activites: {
      assis: { nom: "Plutôt assis (bureau, voiture)", facteur: 1.2 },
      debout: { nom: "Souvent debout / je marche (atelier, magasin)", facteur: 1.375 },
      physique: { nom: "Travail physique (chantier, manutention)", facteur: 1.55 },
    },
    deficit: 500,              // kcal retirées chaque jour si aucun rythme n'est choisi
    // Rythme de perte visé : 1 kg de graisse ≈ 7 700 kcal → déficit/jour = kg/sem × 7700 / 7
    rythmes: { "0.5": { nom: "≈ 0,5 kg par semaine (conseillé pour démarrer)", deficit: 550 }, "0.75": { nom: "≈ 0,75 kg par semaine", deficit: 825 }, "1": { nom: "≈ 1 kg par semaine (maximum conseillé)", deficit: 1100 } },
    // Part des calories du sport ajoutée au budget (les estimations sont souvent trop hautes)
    partsSport: { "100": "Toutes (100 %)", "50": "La moitié (50 %), conseillé", "0": "Aucune (0 %)" },
    plancher: { homme: 1500, femme: 1200 }, // l'objectif ne descend jamais en dessous
    ageParDefaut: 40,          // si la date de naissance n'est pas renseignée
  };

  // ------------------------------------------------------------------
  //  INTENSITÉ DES ACTIVITÉS (MET, d'après le Compendium of Physical
  //  Activities 2024). 1 MET = repos. Valeurs moyennes, modifiables.
  // ------------------------------------------------------------------
  const MET = {
    echauffement: 2.5,
    circuit: 3.5,          // renforcement en circuit, effort léger à modéré
    gainage: 3.0,
    retour: 2.0,           // étirements, retour au calme
    transition: 2.0,
    // cardio (par identifiant d'exercice de exercices.js)
    marche_ext: 3.5, tapis_marche: 4.5, velo: 4.8, velo_allonge: 4.0, elliptique: 5.0,
    rameur: 4.8, stepper: 6.8, natation: 5.8, cardio_maison: 4.0, jogging: 7.0,
    cardioParDefaut: 4.5,
  };

  // Activités libres que l'on peut ajouter dans l'onglet Repas
  // cardio: true = compte pour l'endurance du programme (séance libre)
  // Équivalence OMS : 1 min d'effort soutenu (MET ≥ 6) = 2 min d'effort modéré
  const ACTIVITES_LIBRES = [
    { id: "marche_rapide", nom: "Marche rapide", met: 4.3, cardio: true },
    { id: "randonnee", nom: "Randonnée", met: 6.0, cardio: true },
    { id: "course_lente", nom: "Footing / course lente", met: 7.0, cardio: true },
    { id: "course", nom: "Course à pied", met: 9.0, cardio: true },
    { id: "velo_balade", nom: "Vélo (balade)", met: 5.8, cardio: true },
    { id: "velo_sport", nom: "Vélo sportif", met: 8.0, cardio: true },
    { id: "velo_appart", nom: "Vélo d'appartement", met: 4.8, cardio: true },
    { id: "elliptique", nom: "Vélo elliptique", met: 5.0, cardio: true },
    { id: "rameur", nom: "Rameur", met: 4.8, cardio: true },
    { id: "natation", nom: "Natation tranquille", met: 5.8, cardio: true },
    { id: "aquagym", nom: "Aquagym", met: 5.5, cardio: true },
    { id: "danse", nom: "Danse", met: 5.0, cardio: true },
    { id: "foot", nom: "Football loisir", met: 7.0, cardio: true },
    { id: "escaliers", nom: "Montée d'escaliers", met: 8.0, cardio: true },
    // renfo: true = remplace le renforcement musculaire du programme ce jour-là
    { id: "musculation", nom: "Musculation / renforcement", met: 3.5, renfo: true },
    { id: "circuit_training", nom: "Circuit training / CrossFit", met: 8.0, cardio: true, renfo: true },
    { id: "yoga", nom: "Yoga / Pilates / étirements", met: 2.8 },
    { id: "marche_lente", nom: "Marche tranquille", met: 2.8 },
    // Activités ≥ 3 MET : comptent comme effort modéré pour l'endurance (OMS)
    { id: "jardinage", nom: "Jardinage", met: 3.8, cardio: true },
    { id: "bricolage", nom: "Bricolage / travaux", met: 3.5, cardio: true },
    { id: "menage", nom: "Ménage", met: 3.0 },
    { id: "autre", nom: "Autre activité modérée", met: 4.0, cardio: true },
    { id: "montre", nom: "Montre (minutes d'exercice)", met: 4.0, cardio: true, cache: true }, // envoyé par le raccourci Santé
  ];
  const estCardio = (a) => !!ACTIVITES_LIBRES.find((x) => x.id === a.type)?.cardio;
  const estRenfo = (a) => !!ACTIVITES_LIBRES.find((x) => x.id === a.type)?.renfo;

  // Activités retenues pour un jour. La montre compte déjà TOUT l'exercice de la journée,
  // y compris la séance du programme et les séances libres saisies. On garde donc la séance
  // et les séances libres, et la montre n'apporte que ce qu'elle a mesuré EN PLUS :
  // montre retenue = minutes montre − séance validée − séances libres (jamais négatif).
  // Garmin : un renforcement enregistré sur la montre le jour où la séance du programme est
  // validée, c'est cette séance (déjà comptée) : on ne le compte pas une 2e fois.
  function activitesRetenues(acts, dureeSeance = 0) {
    const montre = acts.find((a) => a.type === "montre");
    const autres = acts.filter((a) => a.type !== "montre" && !(dureeSeance > 0 && a.source === "garmin" && estRenfo(a)));
    if (!montre) return autres;
    const saisies = autres.reduce((t, a) => t + Number(a.minutes || 0), 0);
    const minutesMontre = Math.max(0, Number(montre.minutes) - (Number(dureeSeance) || 0) - saisies);
    return minutesMontre > 0 ? [...autres, { ...montre, minutes: minutesMontre, retenue: true }] : autres;
  }



  // ------------------------------------------------------------------
  //  PORTIONS PAR DÉFAUT (grammes) selon la famille Ciqual,
  //  puis exceptions par mot-clé (prioritaires, testées dans l'ordre)
  // ------------------------------------------------------------------
  const PORTION_FAMILLE = {
    "0101": 150, "0102": 250, "0103": 300, "0104": 150, "0105": 200, "0106": 100,
    "0201": 150, "0202": 200, "0203": 150, "0204": 150, "0205": 30,
    "0301": 200, "0302": 50, "0303": 30, "0304": 30, "0305": 50,
    "0401": 120, "0402": 120, "0403": 50, "0404": 100, "0405": 130, "0406": 130,
    "0407": 100, "0408": 100, "0409": 100, "0410": 50,
    "0501": 250, "0502": 125, "0503": 30, "0504": 30,
    "0601": 250, "0602": 250, "0603": 125,
    "0701": 10, "0702": 20, "0703": 20, "0704": 20, "0705": 60, "0706": 25,
    "0707": 40, "0708": 25, "0709": 80, "0801": 100, "0802": 100, "0803": 100,
    "0901": 10, "0902": 10, "0903": 10, "0904": 10, "0905": 10,
    "1001": 20, "1002": 10, "1003": 10, "1004": 2, "1005": 2, "1006": 2, "1007": 10,
  };
  const PORTION_MOTS = [
    [/\boeufs?\b|\bœufs?\b/i, 50, "1 œuf"],
    [/yaourt|yogourt/i, 125, "1 pot"],
    [/baguette/i, 50, "1/5 de baguette"],
    [/pain de mie/i, 25, "1 tranche"],
    [/\bpain\b/i, 40, "1 tranche"],
    [/jambon/i, 45, "1 tranche"],
    [/\bpomme\b(?! de terre)/i, 150, "1 pomme"],
    [/banane/i, 120, "1 banane"],
    [/orange|poire|pêche|nectarine/i, 150, "1 fruit"],
    [/clémentine|mandarine|kiwi|abricot/i, 80, "1 fruit"],
    [/café|thé|tisane/i, 150, "1 tasse"],
    [/bière/i, 250, "1 demi"],
    [/\bvin\b|champagne/i, 125, "1 verre"],
    [/whisky|rhum|vodka|pastis|apéritif/i, 40, "1 verre"],
    [/soda|cola|jus/i, 250, "1 verre"],
    [/beurre/i, 10, "1 noisette"],
    [/huile/i, 10, "1 c. à soupe"],
    [/sucre/i, 5, "1 morceau"],
    [/miel|confiture/i, 20, "1 c. à soupe"],
    [/pâtes|riz|semoule|quinoa|boulgour/i, 0, null], // géré plus bas (cru ou cuit)
    [/camembert|brie|comté|emmental|gruyère|fromage/i, 30, "1 portion"],
    [/croissant/i, 60, "1 croissant"],
    [/pain au chocolat|chocolatine/i, 70, "1 pain au choc."],
    [/biscuit|cookie|gâteau sec/i, 10, "1 biscuit"],
    [/carré de chocolat|chocolat noir|chocolat au lait/i, 10, "1 carré"],
    [/pizza/i, 150, "1/3 de pizza"],
    [/steak|escalope|côte|filet/i, 120, "1 pièce"],
  ];

  function portion(aliment, groupes) {
    const nom = aliment.nom || "";
    for (const [re, g, label] of PORTION_MOTS) {
      if (!re.test(nom)) continue;
      if (g === 0) return /cru|sec/i.test(nom) ? { g: 80, label: "1 assiette (sec)" } : { g: 200, label: "1 assiette" };
      return { g, label };
    }
    const fam = groupes?.[aliment.groupe]?.[0];
    return { g: PORTION_FAMILLE[fam] || 100, label: "1 portion" };
  }

  // ------------------------------------------------------------------
  //  CALCULS
  // ------------------------------------------------------------------
  // Métabolisme de base (formule de Mifflin-St Jeor), kcal / jour
  function metabolismeBase(profil, poids) {
    const age = window.Programme.age(profil.date_naissance) || R.ageParDefaut;
    const base = 10 * poids + 6.25 * Number(profil.taille_cm) - 5 * age;
    return Math.round(profil.sexe === "femme" ? base - 161 : base + 5);
  }
  // Journée mesurée par la montre Garmin : calories actives (tout ce qui dépasse le repos)
  // moins ce que l'objectif prévoit déjà pour le quotidien (facteur d'activité). Le surplus
  // inclut les séances portées avec la montre : on garde le plus grand des deux, jamais la somme.
  function journeeMontre(sante, profil, mb) {
    if (sante?.source !== "garmin" || sante.kcal_actives == null) return null;
    const f = (R.activites[profil.activite_quotidienne] || R.activites.assis).facteur;
    const prevu = Math.round(mb * (f - 1)), kcal = Number(sante.kcal_actives) || 0;
    return { kcal, prevu, surplus: Math.max(0, kcal - prevu) };
  }
  const deficitDe = (profil) => R.rythmes[String(Number(profil.rythme_perte))]?.deficit ?? R.deficit;
  const partSport = (profil) => (profil.part_sport == null ? 100 : Number(profil.part_sport)) / 100;
  function objectifAuto(profil, poids) {
    const mb = metabolismeBase(profil, poids);
    const f = (R.activites[profil.activite_quotidienne] || R.activites.assis).facteur;
    const plancher = R.plancher[profil.sexe === "femme" ? "femme" : "homme"];
    const deficit = deficitDe(profil);
    const brut = Math.round(mb * f - deficit);
    return { mb, deficit, depense: Math.round(mb * f), objectif: Math.max(plancher, Math.round(brut / 10) * 10), plancher, auPlancher: brut < plancher };
  }
  function objectif(profil, poids) {
    const auto = objectifAuto(profil, poids);
    const perso = Number(profil.objectif_kcal) > 0 ? Number(profil.objectif_kcal) : null;
    return { ...auto, valeur: perso || auto.objectif, perso: !!perso };
  }

  // kcal NETTES brûlées en plus du repos (MET "corrigés" : on utilise le
  // métabolisme de base réel de la personne au lieu de la valeur standard)
  const kcalActivite = (met, minutes, mb) => Math.max(0, Math.round((met - 1) * (mb / 1440) * minutes));
  // kcal nettes d'une activité : celles mesurées par la montre Garmin (moins le repos) si on les a
  const kcalDe = (a, mb) => (a.source === "garmin" && Number(a.kcal) > 0 && a.type !== "montre"
    ? Math.max(0, Math.round(Number(a.kcal) - (mb / 1440) * Number(a.minutes)))
    : kcalActivite(Number(a.met), Number(a.minutes), mb));

  // MET moyen d'une séance du programme, pondéré par la durée de chaque bloc
  function metSeance(contenu) {
    let total = 0, duree = 0;
    for (const b of contenu?.blocs || []) {
      const t = window.Chrono?.typeBloc?.(b) || b.type;
      if (t === "info") continue;
      let min, met;
      if (t === "cardio") {
        min = b.minutes || 20;
        met = MET[b.items?.[0]?.id] || MET.cardioParDefaut;
        if (b.fractionne) met += 1;
      } else if (t === "circuit") {
        const tours = b.tours || 2;
        min = ((b.items || []).reduce((s, it) => s + (it.duree || 40), 0) * tours + (b.repos || 60) * (tours - 1)) / 60;
        met = /gainage/i.test(b.titre) ? MET.gainage : MET.circuit;
      } else {
        min = (b.items || []).reduce((s, it) => s + (it.duree || 30), 0) / 60;
        met = t === "echauffement" ? MET.echauffement : MET.retour;
      }
      total += met * min; duree += min;
    }
    return duree ? total / duree : MET.circuit;
  }
  function kcalSeance(seance, mb) {
    const minutes = seance.duree_min || seance.contenu?.dureeEstimee || 30;
    return kcalActivite(metSeance(seance.contenu), minutes, mb);
  }

  window.Calories = { R, partSport, deficitDe, estRenfo, MET, ACTIVITES_LIBRES, activitesRetenues, estCardio, portion, metabolismeBase, objectif, kcalActivite, kcalDe, kcalSeance, journeeMontre };
})();

// =====================================================================
//  BIBLIOTHÈQUE D'EXERCICES  —  tu peux en ajouter / modifier librement
// =====================================================================
//
//  Chaque exercice :
//   id        : identifiant unique (sans espace ni accent)
//   nom       : nom affiché
//   groupe    : echauffement | jambes | hanches | poussee | tirage | gainage | cardio | etirement
//   lieux     : ["maison"], ["salle"] ou les deux
//   materiel  : liste du matériel OBLIGATOIRE ([] = aucun, poids du corps)
//   impact    : "faible" | "moyen" | "fort"  (chocs sur les articulations)
//   niveau    : [min, max]  de 0 (grand débutant) à 4 (confirmé)
//   eviter    : limitations pour lesquelles on ne le propose pas
//               (genoux | dos | epaules | poignets)
//   mesure    : "reps" (répétitions) ou "temps" (secondes / minutes)
//   consigne  : explication courte
//   sequence  : (cardio, facultatif) mouvements enchaînés par le chrono
//               ex : [["Genoux hauts", 60], ["Pas chassés", 60]]
//
//  Le programme ne propose QUE les exercices compatibles avec le matériel
//  coché, le niveau et les limitations de la personne.
// =====================================================================

// Matériel proposé dans le profil (id : libellé). "lieux" = où il apparaît.
window.MATERIEL = [
  { id: "chaise",          nom: "Chaise solide",                 lieux: ["maison"] },
  { id: "tapis_sol",       nom: "Tapis de sol",                  lieux: ["maison", "salle"] },
  { id: "halteres",        nom: "Haltères",                      lieux: ["maison", "salle"] },
  { id: "elastiques",      nom: "Élastiques de résistance",      lieux: ["maison", "salle"] },
  { id: "kettlebell",      nom: "Kettlebell",                    lieux: ["maison", "salle"] },
  { id: "step",            nom: "Step / marche d'escalier",      lieux: ["maison", "salle"] },
  { id: "ballon",          nom: "Swiss ball",                    lieux: ["maison", "salle"] },
  { id: "velo",            nom: "Vélo d'appartement / vélo de salle", lieux: ["maison", "salle"] },
  { id: "velo_allonge",    nom: "Vélo semi-allongé",             lieux: ["maison", "salle"] },
  { id: "elliptique",      nom: "Vélo elliptique",               lieux: ["maison", "salle"] },
  { id: "rameur",          nom: "Rameur",                        lieux: ["maison", "salle"] },
  { id: "tapis_course",    nom: "Tapis de course / marche",      lieux: ["maison", "salle"] },
  { id: "stepper",         nom: "Stepper / escalier",            lieux: ["salle"] },
  { id: "presse",          nom: "Presse à cuisses",              lieux: ["salle"] },
  { id: "leg_curl",        nom: "Leg curl (ischios)",            lieux: ["salle"] },
  { id: "leg_ext",         nom: "Leg extension (quadriceps)",    lieux: ["salle"] },
  { id: "chest_press",     nom: "Développé pectoraux (machine)", lieux: ["salle"] },
  { id: "tirage_vertical", nom: "Tirage vertical (machine)",     lieux: ["salle"] },
  { id: "rowing_machine",  nom: "Rowing assis (machine)",        lieux: ["salle"] },
  { id: "shoulder_press",  nom: "Développé épaules (machine)",   lieux: ["salle"] },
  { id: "poulie",          nom: "Poulie / vis-à-vis",            lieux: ["salle"] },
  { id: "banc",            nom: "Banc de musculation",           lieux: ["maison", "salle"] },
  { id: "piscine",         nom: "Piscine (natation / aquagym)",  lieux: ["salle"] },
  { id: "exterieur",       nom: "Possibilité de marcher dehors", lieux: ["maison", "salle"] },
];

window.EXERCICES = [
  // ---------------- ÉCHAUFFEMENT ----------------
  { id: "marche_place", nom: "Marche sur place en balançant les bras", groupe: "echauffement", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Lever les genoux à hauteur confortable, respirer calmement." },
  { id: "cercles_bras", nom: "Cercles des bras et des épaules", groupe: "echauffement", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Petits puis grands cercles, vers l'avant puis vers l'arrière." },
  { id: "rotations_bassin", nom: "Rotations du bassin", groupe: "echauffement", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Mains sur les hanches, cercles lents dans les deux sens." },
  { id: "pas_chasses", nom: "Pas chassés latéraux", groupe: "echauffement", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [1,4], eviter: [], mesure: "temps",
    consigne: "Petits pas sur le côté, genoux légèrement fléchis." },

  // ---------------- JAMBES ----------------
  { id: "assis_debout", nom: "Assis-debout sur chaise", groupe: "jambes", lieux: ["maison","salle"], materiel: ["chaise"], impact: "faible", niveau: [0,2], eviter: [], mesure: "reps",
    consigne: "Se lever sans les mains, se rasseoir lentement (3 secondes). Pieds largeur de hanches." },
  { id: "squat_chaise", nom: "Squat touché-chaise", groupe: "jambes", lieux: ["maison","salle"], materiel: ["chaise"], impact: "faible", niveau: [1,3], eviter: [], mesure: "reps",
    consigne: "Descendre jusqu'à effleurer la chaise puis remonter, sans s'asseoir." },
  { id: "squat", nom: "Squat poids du corps", groupe: "jambes", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [2,4], eviter: ["genoux"], mesure: "reps",
    consigne: "Dos droit, genoux dans l'axe des pieds, descendre à une hauteur confortable." },
  { id: "goblet_squat", nom: "Goblet squat haltère", groupe: "jambes", lieux: ["maison","salle"], materiel: ["halteres"], impact: "faible", niveau: [2,4], eviter: ["genoux"], mesure: "reps",
    consigne: "Haltère tenu contre la poitrine, descendre en gardant le buste droit." },
  { id: "montee_step", cotes: true, nom: "Montées de marche", groupe: "jambes", lieux: ["maison","salle"], materiel: ["step"], impact: "faible", niveau: [1,4], eviter: ["genoux"], mesure: "reps",
    consigne: "Monter avec une jambe, redescendre en contrôlant. Se tenir à un mur si besoin." },
  { id: "fente_arriere_appui", cotes: true, nom: "Fente arrière avec appui", groupe: "jambes", lieux: ["maison","salle"], materiel: ["chaise"], impact: "faible", niveau: [2,4], eviter: ["genoux"], mesure: "reps",
    consigne: "Main sur le dossier, reculer une jambe et fléchir doucement." },
  { id: "chaise_murale", nom: "Chaise contre le mur", groupe: "jambes", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [1,4], eviter: ["genoux"], mesure: "temps",
    consigne: "Dos au mur, genoux pliés à 45° (pas plus bas au début)." },
  { id: "presse_cuisses", nom: "Presse à cuisses", groupe: "jambes", lieux: ["salle"], materiel: ["presse"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Charge légère, ne pas verrouiller les genoux en haut, amplitude confortable." },
  { id: "leg_extension", nom: "Leg extension", groupe: "jambes", lieux: ["salle"], materiel: ["leg_ext"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Tendre les jambes lentement, redescendre en 3 secondes." },
  { id: "leg_curl", nom: "Leg curl", groupe: "jambes", lieux: ["salle"], materiel: ["leg_curl"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Plier les genoux en contrôlant, sans décoller le bassin." },
  { id: "extension_genou_assis", cotes: true, nom: "Extension de jambe assis (élastique)", groupe: "jambes", lieux: ["maison","salle"], materiel: ["chaise","elastiques"], impact: "faible", niveau: [0,2], eviter: [], mesure: "reps",
    consigne: "Assis, élastique à la cheville, tendre la jambe puis revenir lentement." },

  // ---------------- HANCHES / FESSIERS ----------------
  { id: "pont_fessier", nom: "Pont fessier", groupe: "hanches", lieux: ["maison","salle"], materiel: ["tapis_sol"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Allongé, genoux pliés, monter le bassin en serrant les fessiers, tenir 2 s." },
  { id: "abduction_debout", cotes: true, nom: "Écarté de jambe debout", groupe: "hanches", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,3], eviter: [], mesure: "reps",
    consigne: "Se tenir à un appui, monter la jambe sur le côté sans pencher le buste." },
  { id: "abduction_elastique", nom: "Pas latéraux avec élastique", groupe: "hanches", lieux: ["maison","salle"], materiel: ["elastiques"], impact: "faible", niveau: [1,4], eviter: [], mesure: "reps",
    consigne: "Élastique au-dessus des genoux, petits pas de côté, genoux légèrement fléchis." },
  { id: "souleve_roumain", nom: "Soulevé de terre roumain haltères", groupe: "hanches", lieux: ["maison","salle"], materiel: ["halteres"], impact: "faible", niveau: [2,4], eviter: ["dos"], mesure: "reps",
    consigne: "Dos plat, pousser les fesses en arrière, haltères le long des cuisses." },
  { id: "kb_swing", nom: "Kettlebell swing", groupe: "hanches", lieux: ["maison","salle"], materiel: ["kettlebell"], impact: "moyen", niveau: [3,4], eviter: ["dos"], mesure: "reps",
    consigne: "Mouvement de hanches (pas de squat), bras relâchés, dos gainé." },

  // ---------------- POUSSÉE (pectoraux / épaules / triceps) ----------------
  { id: "pompes_mur", nom: "Pompes contre le mur", groupe: "poussee", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,2], eviter: [], mesure: "reps",
    consigne: "Mains au mur à hauteur d'épaules, corps gainé, plier les coudes." },
  { id: "pompes_inclinees", nom: "Pompes inclinées (mains sur table/banc)", groupe: "poussee", lieux: ["maison","salle"], materiel: ["banc"], impact: "faible", niveau: [1,4], eviter: ["poignets"], mesure: "reps",
    consigne: "Plus l'appui est haut, plus c'est facile." },
  { id: "pompes_genoux", nom: "Pompes sur les genoux", groupe: "poussee", lieux: ["maison","salle"], materiel: ["tapis_sol"], impact: "faible", niveau: [2,4], eviter: ["poignets","epaules"], mesure: "reps",
    consigne: "Genoux au sol, corps aligné des genoux à la tête." },
  { id: "developpe_halteres_assis", nom: "Développé épaules haltères assis", groupe: "poussee", lieux: ["maison","salle"], materiel: ["halteres","chaise"], impact: "faible", niveau: [1,4], eviter: ["epaules"], mesure: "reps",
    consigne: "Dos contre le dossier, pousser au-dessus de la tête sans cambrer." },
  { id: "developpe_elastique", nom: "Développé devant avec élastique", groupe: "poussee", lieux: ["maison","salle"], materiel: ["elastiques"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Élastique dans le dos, pousser les mains devant soi." },
  { id: "chest_press", nom: "Développé pectoraux machine", groupe: "poussee", lieux: ["salle"], materiel: ["chest_press"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Poignées à hauteur de poitrine, pousser sans verrouiller les coudes." },
  { id: "shoulder_press", nom: "Développé épaules machine", groupe: "poussee", lieux: ["salle"], materiel: ["shoulder_press"], impact: "faible", niveau: [1,4], eviter: ["epaules"], mesure: "reps",
    consigne: "Charge légère, dos bien calé." },

  // ---------------- TIRAGE (dos / biceps) ----------------
  { id: "rowing_elastique", nom: "Rowing avec élastique", groupe: "tirage", lieux: ["maison","salle"], materiel: ["elastiques"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Élastique accroché devant, tirer les coudes vers l'arrière, serrer les omoplates." },
  { id: "rowing_haltere", cotes: true, nom: "Rowing haltère appui sur chaise", groupe: "tirage", lieux: ["maison","salle"], materiel: ["halteres","chaise"], impact: "faible", niveau: [1,4], eviter: ["dos"], mesure: "reps",
    consigne: "Une main sur la chaise, dos plat, tirer l'haltère vers la hanche." },
  { id: "tirage_vertical", nom: "Tirage vertical machine", groupe: "tirage", lieux: ["salle"], materiel: ["tirage_vertical"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Tirer la barre vers le haut de la poitrine, buste légèrement incliné." },
  { id: "rowing_machine", nom: "Rowing assis machine", groupe: "tirage", lieux: ["salle"], materiel: ["rowing_machine"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Dos droit, tirer vers le nombril en serrant les omoplates." },
  { id: "face_pull", nom: "Tirage poulie vers le visage", groupe: "tirage", lieux: ["salle"], materiel: ["poulie"], impact: "faible", niveau: [1,4], eviter: [], mesure: "reps",
    consigne: "Corde à hauteur du visage, tirer en écartant les mains." },
  { id: "curl_halteres", nom: "Curl biceps haltères", groupe: "tirage", lieux: ["maison","salle"], materiel: ["halteres"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Coudes collés au corps, monter et descendre lentement." },

  // ---------------- GAINAGE ----------------
  { id: "gainage_mur", nom: "Gainage debout contre le mur", groupe: "gainage", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,1], eviter: [], mesure: "temps",
    consigne: "Avant-bras au mur, corps incliné et droit, rentrer le ventre." },
  { id: "dead_bug", nom: "Dead bug (bras/jambes alternés allongé)", groupe: "gainage", lieux: ["maison","salle"], materiel: ["tapis_sol"], impact: "faible", niveau: [0,4], eviter: [], mesure: "reps",
    consigne: "Dos plaqué au sol, tendre bras et jambe opposés lentement." },
  { id: "bird_dog", nom: "Bird dog (quadrupédie)", groupe: "gainage", lieux: ["maison","salle"], materiel: ["tapis_sol"], impact: "faible", niveau: [1,4], eviter: ["poignets"], mesure: "reps",
    consigne: "À quatre pattes, tendre bras et jambe opposés sans bouger le bassin." },
  { id: "planche_genoux", nom: "Planche sur les genoux", groupe: "gainage", lieux: ["maison","salle"], materiel: ["tapis_sol"], impact: "faible", niveau: [2,4], eviter: ["epaules"], mesure: "temps",
    consigne: "Avant-bras et genoux au sol, corps aligné." },
  { id: "planche", nom: "Planche", groupe: "gainage", lieux: ["maison","salle"], materiel: ["tapis_sol"], impact: "faible", niveau: [3,4], eviter: ["epaules","dos"], mesure: "temps",
    consigne: "Sur avant-bras et pointes de pieds, ne pas creuser le dos." },
  { id: "pallof", cotes: true, nom: "Pallof press (anti-rotation)", groupe: "gainage", lieux: ["maison","salle"], materiel: ["elastiques"], impact: "faible", niveau: [1,4], eviter: [], mesure: "reps",
    consigne: "Élastique fixé sur le côté, pousser les mains devant sans laisser le buste tourner. Se retourner pour faire l'autre côté." },

  // ---------------- CARDIO (endurance) ----------------
  { id: "marche_ext", nom: "Marche active dehors", groupe: "cardio", lieux: ["maison","salle"], materiel: ["exterieur"], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Bonnes chaussures, terrain plat au début, bras actifs." },
  { id: "velo", nom: "Vélo", groupe: "cardio", lieux: ["maison","salle"], materiel: ["velo"], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Selle réglée à hauteur de hanche, résistance légère à modérée." },
  { id: "velo_allonge", nom: "Vélo semi-allongé", groupe: "cardio", lieux: ["maison","salle"], materiel: ["velo_allonge"], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Idéal pour soulager le dos et les genoux." },
  { id: "elliptique", nom: "Elliptique", groupe: "cardio", lieux: ["maison","salle"], materiel: ["elliptique"], impact: "faible", niveau: [1,4], eviter: [], mesure: "temps",
    consigne: "Mouvement fluide, se tenir aux poignées fixes au début." },
  { id: "rameur", nom: "Rameur", groupe: "cardio", lieux: ["maison","salle"], materiel: ["rameur"], impact: "faible", niveau: [1,4], eviter: ["dos"], mesure: "temps",
    consigne: "Pousser d'abord avec les jambes, puis tirer avec les bras. Cadence calme." },
  { id: "tapis_marche", nom: "Marche sur tapis (légère pente)", groupe: "cardio", lieux: ["maison","salle"], materiel: ["tapis_course"], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Vitesse confortable, pente 1 à 5 %, sans se tenir aux barres si possible." },
  { id: "stepper", nom: "Stepper / escalier", groupe: "cardio", lieux: ["salle"], materiel: ["stepper"], impact: "moyen", niveau: [3,4], eviter: ["genoux"], mesure: "temps",
    consigne: "Rythme régulier, ne pas s'appuyer de tout son poids sur les bras." },
  { id: "natation", nom: "Natation / aquagym", groupe: "cardio", lieux: ["salle"], materiel: ["piscine"], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Activité en décharge : excellente pour les articulations." },
  { id: "cardio_maison", nom: "Circuit cardio doux sans matériel", groupe: "cardio", lieux: ["maison"], materiel: [], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Enchaîner 1 min marche sur place genoux hauts / 1 min pas chassés / 1 min boxe dans le vide.",
    // sequence : le chrono enchaîne ces mouvements [nom, secondes, animation] en boucle, avec bip à chaque changement
    sequence: [["Marche sur place genoux hauts", 60, "genoux_hauts"], ["Pas chassés", 60, "pas_chasses"], ["Boxe dans le vide", 60, "boxe"], ["Montées de genoux alternées", 60, "genoux_hauts"], ["Marche sur place + bras en l'air", 60, "marche_bras"]] },
  { id: "jogging", nom: "Footing léger", groupe: "cardio", lieux: ["maison","salle"], materiel: ["exterieur"], impact: "fort", niveau: [3,4], eviter: ["genoux","dos"], mesure: "temps",
    consigne: "Alterner course lente et marche." },

  // ---------------- ÉTIREMENTS / RETOUR AU CALME ----------------
  { id: "etir_mollets", cotes: true, nom: "Étirement des mollets au mur", groupe: "etirement", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Une jambe en arrière, talon au sol, 20-30 s par côté." },
  { id: "etir_cuisses", cotes: true, nom: "Étirement avant de cuisse (appui)", groupe: "etirement", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,4], eviter: ["genoux"], mesure: "temps",
    consigne: "Tenir sa cheville derrière soi (ou une sangle), se tenir à un appui." },
  { id: "etir_ischios_assis", cotes: true, nom: "Étirement arrière de cuisse assis", groupe: "etirement", lieux: ["maison","salle"], materiel: ["chaise"], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Assis au bord de la chaise, une jambe tendue, pencher le buste dos droit." },
  { id: "etir_pectoraux", nom: "Ouverture de poitrine (cadre de porte)", groupe: "etirement", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Les deux avant-bras sur le cadre, un de chaque côté, avancer doucement le buste." },
  { id: "respiration", nom: "Respiration abdominale", groupe: "etirement", lieux: ["maison","salle"], materiel: [], impact: "faible", niveau: [0,4], eviter: [], mesure: "temps",
    consigne: "Inspirer 4 s par le nez en gonflant le ventre, expirer 6 s." },
];

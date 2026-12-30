// =====================================================================
//  ANIMATIONS DES GESTES EN 3D : un bonhomme en volume qui montre le mouvement
//  - Squelette en 3D : x = avant/arrière, y = hauteur (vers le bas), z = côté
//    (z positif = côté proche de nous). Os de longueur fixe.
//  - Genoux et coudes placés par cinématique inverse 3D.
//  - Vue de trois quarts projetée en SVG (dessin du plus loin au plus proche).
//    On peut faire tourner la vue du doigt (glisser à gauche / à droite).
//  - Chaque geste = quelques positions clés, lissées et jouées en boucle.
//  Pour ajouter un exercice : une entrée dans ANIM, puis son id dans GESTE_DE.
// =====================================================================
(function () {
  const OS = { torse: 48, cuisse: 34, tibia: 34, bras: 26, avbras: 24, pied: 13, cou: 21 };
  const LARG = { hanche: 9, epaule: 15, pied: 10, main: 17 };
  const SOL = 182;
  const rad = (d) => (d * Math.PI) / 180;
  const pol = (p, l, a) => [p[0] + l * Math.cos(rad(a)), p[1] + l * Math.sin(rad(a))];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lon = (a) => Math.hypot(a[0], a[1], a[2]);
  const nrm = (a) => { const l = lon(a) || 1; return mul(a, 1 / l); };

  // genou ou coude en 3D : chaîne de 2 os de S vers T, plié du côté du vecteur « pole »
  function ik3(S, T, L1, L2, pole) {
    const d = sub(T, S), dl = Math.max(0.01, Math.min(lon(d), L1 + L2 - 0.01)), u = nrm(d);
    const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + dl * dl - L2 * L2) / (2 * L1 * dl))));
    let v = sub(pole, mul(u, dot(pole, u)));
    if (lon(v) < 1e-3) v = Math.abs(u[1]) < 0.9 ? [0, -1, 0] : [1, 0, 0];
    v = nrm(v);
    return add(S, add(mul(u, L1 * Math.cos(a)), mul(v, L1 * Math.sin(a))));
  }
  // sens de pliage « comme en 2D » (kb / eb = -1 ou 1) dans le plan avant/arrière
  const pole2 = (S, T, bend) => [-(T[1] - S[1]) * bend, (T[0] - S[0]) * bend, 0];

  // ---------------- Décor en 3D ----------------
  const GRIS = "#c9ced6", GRIS_F = "#aeb5bf", BOIS = "#c8a27a", BOIS_F = "#a98559", MUR = "#e3e1db", METAL = "#3c4654";
  const quad = (pts, c) => ({ q: pts, c });
  const ligne = (a, b, w, c) => ({ l: [a, b], w, c });
  function boite(x1, x2, y1, y2, z1, z2, c, cf) {
    return [
      quad([[x1, y1, z1], [x2, y1, z1], [x2, y1, z2], [x1, y1, z2]], c),
      quad([[x1, y1, z2], [x2, y1, z2], [x2, y2, z2], [x1, y2, z2]], cf),
      quad([[x1, y1, z1], [x2, y1, z1], [x2, y2, z1], [x1, y2, z1]], cf),
      quad([[x1, y1, z1], [x1, y1, z2], [x1, y2, z2], [x1, y2, z1]], cf),
      quad([[x2, y1, z1], [x2, y1, z2], [x2, y2, z2], [x2, y2, z1]], cf),
    ];
  }
  // chaise : assise de x1 à x2 à la hauteur y, dossier en x = dos
  function chaise(x1, x2, y = 149, dos = x1) {
    const z = 17, p = [...boite(x1, x2, y, y + 4, -z, z, BOIS, BOIS_F)];
    [[x1 + 3, -z + 3], [x2 - 3, -z + 3], [x1 + 3, z - 3], [x2 - 3, z - 3]].forEach(([x, zz]) => p.push(ligne([x, y + 4, zz], [x, SOL, zz], 3.5, BOIS_F)));
    p.push(...boite(dos - 2, dos + 2, y - 48, y, -z, z, BOIS, BOIS_F));
    return p;
  }
  const mur = (x) => [{ ...quad([[x, 14, -55], [x, 14, 14], [x, SOL, 14], [x, SOL, -55]], MUR), fond: true }];
  const banc = (x1, x2, y) => { const p = boite(x1, x2, y, y + 5, -20, 20, BOIS, BOIS_F); [[x1 + 3, -17], [x2 - 3, -17], [x1 + 3, 17], [x2 - 3, 17]].forEach(([x, z]) => p.push(ligne([x, y + 5, z], [x, SOL, z], 3.5, BOIS_F))); return p; };
  const marche = (x1, x2, y) => boite(x1, x2, y, SOL, -24, 24, GRIS, GRIS_F);
  const tapis = (x1, x2) => [quad([[x1, SOL - 0.5, -22], [x2, SOL - 0.5, -22], [x2, SOL - 0.5, 22], [x1, SOL - 0.5, 22]], "#9fb9d4")];
  // décor : machines et appareils
  const roue = (cx, cy, r, w = 2.5) => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * 2 * Math.PI, b = ((i + 1) / 14) * 2 * Math.PI; return ligne([cx + r * Math.cos(a), cy + r * Math.sin(a), 0], [cx + r * Math.cos(b), cy + r * Math.sin(b), 0], w, METAL); });
  function siege(x1, x2, y, dos, incl = -90) {          // assise de machine + dossier (incliné de incl °)
    const p = banc(x1, x2, y), z = 18, b = [dos, y], h = pol(b, 50, incl);
    p.push(quad([[b[0], b[1], -z], [b[0], b[1], z], [h[0], h[1], z], [h[0], h[1], -z]], BOIS_F));
    return p;
  }
  const cadrePorte = (x) => [...boite(x - 2, x + 2, 14, SOL, 38, 44, MUR, GRIS), ...boite(x - 2, x + 2, 14, SOL, -44, -38, MUR, GRIS), ...boite(x - 2, x + 2, 10, 14, -44, 44, MUR, GRIS)];
  const eau = () => [{ ...quad([[14, 118, -46], [206, 118, -46], [206, 118, 46], [14, 118, 46]], "rgba(142,197,240,.55)"), fond: true }];
  // charges tenues (dessinées à chaque image)
  const VERT = "#3BA776";
  const haltere = (pr, m) => { pr.push(ligne(add(m, [0, 0, -8]), add(m, [0, 0, 8]), 3, METAL), ligne(add(m, [0, 0, -11]), add(m, [0, 0, -7]), 9, METAL), ligne(add(m, [0, 0, 7]), add(m, [0, 0, 11]), 9, METAL)); };
  const elast = (pr, a, b) => pr.push({ l: [a, b], w: 2.2, c: VERT, deco: true });
  const milieu = (a, b) => mul(add(a, b), 0.5);
  const barre = (pr, a, b, k = 8) => { const d = nrm(sub(b, a)); pr.push({ l: [sub(a, mul(d, k)), add(b, mul(d, k))], w: 3, c: METAL, deco: true }); };
  const coussin = (pr, a, b) => { const m = milieu(a, b); pr.push({ l: [add(m, [0, 0, -16]), add(m, [0, 0, 16])], w: 8, c: METAL, deco: true }); };

  // ---------------- Gestes ----------------
  // per : durée d'un cycle (ms) · f : sens du regard (1 = vers la droite) · kb / eb : pliage genou / coude
  // fa : décalage avant/arrière du pied du fond · pied : angle du pied · deco : décor · vue : angle de vue (°)
  // k : [moment 0→1, { hip, t (angle du buste), ank / ank2 (pied proche / du fond), ha / ha2 (mains)
  //      ou hr / hr2 (mains par rapport à l'épaule), tete }] — 3e nombre facultatif = position de côté (z)
  const DEBOUT = { hip: [97, 108], t: -88, ank: [98, 176], hr: [40, 12] };
  const tenir = (t, p) => [t, p];
  const ANIM = {
    chaise: { per: 4200, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: chaise(30, 76, 149, 32),
      k: [tenir(0, DEBOUT), tenir(0.12, DEBOUT), [0.32, { hip: [82, 127], t: -62, ank: [98, 176], hr: [42, 4] }], [0.46, { hip: [66, 140], t: -76, ank: [98, 176], hr: [40, 8] }], [0.6, { hip: [66, 140], t: -76, ank: [98, 176], hr: [40, 8] }], [0.76, { hip: [82, 127], t: -60, ank: [98, 176], hr: [42, 4] }], tenir(0.92, DEBOUT), tenir(1, DEBOUT)] },
    squat: { per: 3800, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [],
      k: [tenir(0, DEBOUT), tenir(0.1, DEBOUT), [0.45, { hip: [74, 140], t: -58, ank: [98, 176], hr: [44, 2] }], [0.58, { hip: [74, 140], t: -58, ank: [98, 176], hr: [44, 2] }], tenir(0.92, DEBOUT), tenir(1, DEBOUT)] },
    chaise_murale: { per: 5000, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: mur(46),
      k: [[0, { hip: [62, 140], t: -90, ank: [96, 176], hr: [16, 34] }], [0.5, { hip: [62, 139], t: -90, ank: [96, 176], hr: [16, 34], tete: -4 }], [1, { hip: [62, 140], t: -90, ank: [96, 176], hr: [16, 34] }]] },
    mur: { per: 3600, fa: 0, f: 1, kb: -1, eb: 1, pied: 38, deco: mur(182),
      k: [[0, { hip: [97, 120], t: -55, ank: [58, 176], ha: [175, 84] }], [0.12, { hip: [97, 120], t: -55, ank: [58, 176], ha: [175, 84] }], [0.5, { hip: [104, 126], t: -47, ank: [58, 176], ha: [175, 84] }], [0.62, { hip: [104, 126], t: -47, ank: [58, 176], ha: [175, 84] }], [1, { hip: [97, 120], t: -55, ank: [58, 176], ha: [175, 84] }]] },
    inclinee: { per: 3600, fa: 0, f: 1, kb: -1, eb: 1, pied: 60, deco: banc(150, 206, 136),
      k: [[0, { hip: [92, 146], t: -29, ank: [40, 176], ha: [168, 131] }], [0.12, { hip: [92, 146], t: -29, ank: [40, 176], ha: [168, 131] }], [0.5, { hip: [98, 152], t: -20, ank: [40, 176], ha: [168, 131] }], [0.62, { hip: [98, 152], t: -20, ank: [40, 176], ha: [168, 131] }], [1, { hip: [92, 146], t: -29, ank: [40, 176], ha: [168, 131] }]] },
    planche: { per: 4400, fa: 0, f: -1, kb: 1, eb: 1, pied: 96, deco: tapis(60, 205),
      k: [[0, { hip: [120, 162], t: -168, ank: [186, 176], ha: [97, 178] }], [0.5, { hip: [120, 159], t: -166, ank: [186, 176], ha: [97, 178], tete: -6 }], [1, { hip: [120, 162], t: -168, ank: [186, 176], ha: [97, 178] }]] },
    pont: { per: 4000, fa: 0, f: -1, kb: -1, eb: 1, pied: 96, deco: tapis(40, 190),
      k: [[0, { hip: [112, 168], t: 178, ank: [150, 176], ha: [100, 178] }], [0.12, { hip: [112, 168], t: 178, ank: [150, 176], ha: [100, 178] }], [0.45, { hip: [114, 140], t: 152, ank: [150, 176], ha: [100, 178] }], [0.6, { hip: [114, 140], t: 152, ank: [150, 176], ha: [100, 178] }], [0.92, { hip: [112, 168], t: 178, ank: [150, 176], ha: [100, 178] }], [1, { hip: [112, 168], t: 178, ank: [150, 176], ha: [100, 178] }]] },
    marche: { per: 1700, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [],
      k: [[0, { hip: [97, 106], t: -88, ank: [126, 146], ank2: [96, 176], hr: [-10, 46], hr2: [20, 42] }],
        [0.25, { hip: [97, 109], t: -89, ank: [98, 176], ank2: [97, 176], hr: [5, 49], hr2: [5, 49] }],
        [0.5, { hip: [97, 106], t: -88, ank: [97, 176], ank2: [126, 146], hr: [20, 42], hr2: [-10, 46] }],
        [0.75, { hip: [97, 109], t: -89, ank: [98, 176], ank2: [97, 176], hr: [5, 49], hr2: [5, 49] }],
        [1, { hip: [97, 106], t: -88, ank: [126, 146], ank2: [96, 176], hr: [-10, 46], hr2: [20, 42] }]] },
    // circuit cardio doux : genoux hauts, boxe dans le vide, marche bras en l'air
    genoux_hauts: { per: 1300, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [],
      k: [[0, { hip: [97, 104], t: -88, ank: [112, 136], ank2: [96, 176], hr: [-14, 44], hr2: [26, 30] }],
        [0.25, { hip: [97, 108], t: -89, ank: [98, 176], ank2: [97, 176], hr: [5, 48], hr2: [5, 48] }],
        [0.5, { hip: [97, 104], t: -88, ank: [96, 176], ank2: [112, 136], hr: [26, 30], hr2: [-14, 44] }],
        [0.75, { hip: [97, 108], t: -89, ank: [98, 176], ank2: [97, 176], hr: [5, 48], hr2: [5, 48] }],
        [1, { hip: [97, 104], t: -88, ank: [112, 136], ank2: [96, 176], hr: [-14, 44], hr2: [26, 30] }]] },
    boxe: { per: 1400, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [], vue: 40,
      k: [[0, { hip: [97, 110], t: -86, ank: [108, 176, 10], ank2: [86, 176, -10], hr: [16, 16, 6], hr2: [16, 16, -6] }],
        [0.18, { hip: [98, 110], t: -85, ank: [108, 176, 10], ank2: [86, 176, -10], hr: [46, 6, -4], hr2: [16, 16, -6] }],
        [0.36, { hip: [97, 110], t: -86, ank: [108, 176, 10], ank2: [86, 176, -10], hr: [16, 16, 6], hr2: [16, 16, -6] }],
        [0.5, { hip: [97, 110], t: -86, ank: [108, 176, 10], ank2: [86, 176, -10], hr: [16, 16, 6], hr2: [16, 16, -6] }],
        [0.68, { hip: [98, 110], t: -85, ank: [108, 176, 10], ank2: [86, 176, -10], hr: [16, 16, 6], hr2: [46, 6, 4] }],
        [0.86, { hip: [97, 110], t: -86, ank: [108, 176, 10], ank2: [86, 176, -10], hr: [16, 16, 6], hr2: [16, 16, -6] }],
        [1, { hip: [97, 110], t: -86, ank: [108, 176, 10], ank2: [86, 176, -10], hr: [16, 16, 6], hr2: [16, 16, -6] }]] },
    marche_bras: { per: 1700, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [], vue: 45,
      k: [[0, { hip: [97, 106], t: -88, ank: [120, 150], ank2: [96, 176], hr: [2, -44, 8], hr2: [2, -44, -8] }],
        [0.25, { hip: [97, 109], t: -89, ank: [98, 176], ank2: [97, 176], hr: [2, -46, 8], hr2: [2, -46, -8] }],
        [0.5, { hip: [97, 106], t: -88, ank: [97, 176], ank2: [120, 150], hr: [2, -44, 8], hr2: [2, -44, -8] }],
        [0.75, { hip: [97, 109], t: -89, ank: [98, 176], ank2: [97, 176], hr: [2, -46, 8], hr2: [2, -46, -8] }],
        [1, { hip: [97, 106], t: -88, ank: [120, 150], ank2: [96, 176], hr: [2, -44, 8], hr2: [2, -44, -8] }]] },
    step: { per: 3400, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: marche(112, 174, 156),
      k: [[0, { hip: [96, 110], t: -86, ank: [132, 152], ank2: [94, 176], hr: [8, 48] }], [0.1, { hip: [96, 110], t: -86, ank: [132, 152], ank2: [94, 176], hr: [8, 48] }],
        [0.42, { hip: [130, 88], t: -88, ank: [134, 152], ank2: [146, 152], hr: [6, 48] }], [0.58, { hip: [130, 88], t: -88, ank: [134, 152], ank2: [146, 152], hr: [6, 48] }],
        [0.9, { hip: [96, 110], t: -86, ank: [132, 152], ank2: [94, 176], hr: [8, 48] }], [1, { hip: [96, 110], t: -86, ank: [132, 152], ank2: [94, 176], hr: [8, 48] }]] },
    fente: { per: 3800, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: chaise(152, 190, 149, 154),
      k: [[0, { hip: [100, 108], t: -88, ank: [104, 176], ank2: [96, 176], ha: [154, 102, 12] }], [0.1, { hip: [100, 108], t: -88, ank: [104, 176], ank2: [96, 176], ha: [154, 102, 12] }],
        [0.45, { hip: [88, 132], t: -86, ank: [114, 176], ank2: [44, 172], ha: [154, 104, 12] }], [0.6, { hip: [88, 132], t: -86, ank: [114, 176], ank2: [44, 172], ha: [154, 104, 12] }],
        [0.92, { hip: [100, 108], t: -88, ank: [104, 176], ank2: [96, 176], ha: [154, 102, 12] }], [1, { hip: [100, 108], t: -88, ank: [104, 176], ank2: [96, 176], ha: [154, 102, 12] }]] },
    mollets: { per: 5000, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: mur(182),
      k: [[0, { hip: [110, 112], t: -72, ank: [142, 176], ank2: [62, 176], ha: [176, 78] }], [0.5, { hip: [116, 114], t: -70, ank: [142, 176], ank2: [62, 176], ha: [176, 78], tete: -4 }], [1, { hip: [110, 112], t: -72, ank: [142, 176], ank2: [62, 176], ha: [176, 78] }]] },
    cuisse: { per: 5000, fa: 0, f: 1, kb: -1, eb: -1, pied: 0, deco: mur(160),
      k: [[0, { hip: [100, 108], t: -88, ank: [74, 128], ank2: [102, 176], ha: [76, 124], ha2: [156, 80] }], [0.5, { hip: [100, 108], t: -86, ank: [72, 124], ank2: [102, 176], ha: [74, 120], ha2: [156, 80], tete: -3 }], [1, { hip: [100, 108], t: -88, ank: [74, 128], ank2: [102, 176], ha: [76, 124], ha2: [156, 80] }]] },
    ischios: { per: 5200, fa: 0, f: 1, kb: -1, eb: 1, pied: -70, deco: chaise(42, 88, 149, 44),
      k: [[0, { hip: [78, 140], t: -70, ank: [146, 172], ank2: [104, 176], ha: [124, 150] }], [0.5, { hip: [78, 140], t: -48, ank: [146, 172], ank2: [104, 176], ha: [138, 158] }], [1, { hip: [78, 140], t: -70, ank: [146, 172], ank2: [104, 176], ha: [124, 150] }]] },
    bras: { per: 2600, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [], vue: 55,
      k: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const a = (i / 8) * 360 - 90, h = [Math.cos(rad(a)) * 44, Math.sin(rad(a)) * 44]; return [i / 8, { hip: [97, 108], t: -88, ank: [98, 176], hr: [h[0], h[1], 26], hr2: [h[0], h[1], -26] }]; }) },
    bassin: { per: 3600, rond: true, fa: 0, f: 1, kb: -1, eb: 1, ez: 300, pied: 0, deco: [], vue: 40,
      // le bassin dessine un cercle, les épaules restent en place, mains sur les hanches (coudes écartés)
      k: Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 2 * Math.PI, hx = 97 + 8 * Math.cos(a), hz = 8 * Math.sin(a);
        return [i / 12, { hip: [hx, 108, hz], cz: 0, t: -90 - Math.asin((hx - 97) / 48) * 57.3, ank: [98, 176, 11], ank2: [98, 176, -11], ha: [hx + 2, 104, hz + 15], ha2: [hx + 2, 104, hz - 15] }]; }) },
    respiration: { per: 6000, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: chaise(30, 76, 149, 32),
      k: [[0, { hip: [66, 140], t: -90, ank: [104, 176], ha: [80, 128, 6] }], [0.4, { hip: [66, 140], t: -94, ank: [104, 176], ha: [82, 126, 6], tete: -6 }], [1, { hip: [66, 140], t: -90, ank: [104, 176], ha: [80, 128, 6] }]] },
    // ---------- Lot 3 : jambes et hanches ----------
    lateral: { per: 3200, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [], vue: 70,
      k: [[0, { hip: [97, 112, 0], t: -86, ank: [98, 176, 12], ank2: [97, 176, -12], hr: [12, 40] }],
        [0.13, { hip: [97, 112, 5], t: -86, ank: [98, 166, 26], ank2: [97, 176, -12], hr: [12, 40] }],
        [0.25, { hip: [97, 112, 11], t: -86, ank: [98, 176, 34], ank2: [97, 176, -12], hr: [12, 40] }],
        [0.38, { hip: [97, 112, 17], t: -86, ank: [98, 176, 34], ank2: [97, 166, 2], hr: [12, 40] }],
        [0.5, { hip: [97, 112, 22], t: -86, ank: [98, 176, 34], ank2: [97, 176, 10], hr: [12, 40] }],
        [0.63, { hip: [97, 112, 17], t: -86, ank: [98, 176, 34], ank2: [97, 166, -4], hr: [12, 40] }],
        [0.75, { hip: [97, 112, 11], t: -86, ank: [98, 176, 34], ank2: [97, 176, -12], hr: [12, 40] }],
        [0.88, { hip: [97, 112, 5], t: -86, ank: [98, 166, 20], ank2: [97, 176, -12], hr: [12, 40] }],
        [1, { hip: [97, 112, 0], t: -86, ank: [98, 176, 12], ank2: [97, 176, -12], hr: [12, 40] }]] },
    abduction: { per: 3400, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: chaise(140, 178, 149, 142), vue: 62,
      k: [[0, { hip: [100, 108], t: -86, ank: [100, 176, 10], ank2: [100, 176, -10], ha: [142, 100, 12], ha2: [142, 100, -12] }], [0.12, { hip: [100, 108], t: -86, ank: [100, 176, 10], ank2: [100, 176, -10], ha: [142, 100, 12], ha2: [142, 100, -12] }],
        [0.45, { hip: [100, 108, -3], t: -86, ank: [100, 164, 44], ank2: [100, 176, -10], ha: [142, 100, 12], ha2: [142, 100, -12] }], [0.6, { hip: [100, 108, -3], t: -86, ank: [100, 164, 44], ank2: [100, 176, -10], ha: [142, 100, 12], ha2: [142, 100, -12] }],
        [0.92, { hip: [100, 108], t: -86, ank: [100, 176, 10], ank2: [100, 176, -10], ha: [142, 100, 12], ha2: [142, 100, -12] }], [1, { hip: [100, 108], t: -86, ank: [100, 176, 10], ank2: [100, 176, -10], ha: [142, 100, 12], ha2: [142, 100, -12] }]] },
    presse: { per: 3600, fa: 0, f: 1, kb: -1, eb: 1, pied: -60, vue: 36,
      deco: [...siege(46, 86, 152, 54, -128), ligne([96, 176, 0], [176, 96, 0], 4, METAL), ligne([46, 176, 0], [96, 176, 0], 4, METAL)],
      charge: (sq, pr) => { const m = milieu(sq.pres.ank, sq.loin.ank); pr.push(quad([add(m, [6, 12, -22]), add(m, [6, 12, 22]), add(m, [14, -10, 22]), add(m, [14, -10, -22])], METAL)); },
      k: [[0, { hip: [70, 146], t: -128, ank: [126, 116], ha: [76, 150, 22] }], [0.12, { hip: [70, 146], t: -128, ank: [126, 116], ha: [76, 150, 22] }], [0.45, { hip: [70, 146], t: -128, ank: [104, 124], ha: [76, 150, 22] }], [0.6, { hip: [70, 146], t: -128, ank: [104, 124], ha: [76, 150, 22] }], [1, { hip: [70, 146], t: -128, ank: [126, 116], ha: [76, 150, 22] }]] },
    leg_ext: { per: 3600, fa: 0, f: 1, kb: -1, eb: 1, pied: 10, deco: siege(46, 94, 142, 48),
      charge: (sq, pr) => coussin(pr, sq.pres.ank, sq.loin.ank),
      k: [[0, { hip: [70, 135], t: -92, ank: [104, 170], ha: [74, 144, 22] }], [0.1, { hip: [70, 135], t: -92, ank: [104, 170], ha: [74, 144, 22] }], [0.4, { hip: [70, 135], t: -92, ank: [136, 130], ha: [74, 144, 22] }], [0.55, { hip: [70, 135], t: -92, ank: [136, 130], ha: [74, 144, 22] }], [1, { hip: [70, 135], t: -92, ank: [104, 170], ha: [74, 144, 22] }]] },
    ext_genou: { per: 3800, fa: 0, f: 1, kb: -1, eb: 1, pied: 10, deco: chaise(30, 76, 149, 32),
      charge: (sq, pr) => elast(pr, sq.pres.ank, [72, 176, 14]),
      k: [[0, { hip: [64, 140], t: -90, ank: [102, 174], ank2: [100, 176], ha: [70, 146, 20] }], [0.1, { hip: [64, 140], t: -90, ank: [102, 174], ank2: [100, 176], ha: [70, 146, 20] }], [0.42, { hip: [64, 140], t: -90, ank: [130, 136], ank2: [100, 176], ha: [70, 146, 20] }], [0.56, { hip: [64, 140], t: -90, ank: [130, 136], ank2: [100, 176], ha: [70, 146, 20] }], [1, { hip: [64, 140], t: -90, ank: [102, 174], ank2: [100, 176], ha: [70, 146, 20] }]] },
    leg_curl: { per: 3600, fa: 0, f: -1, kb: 1, eb: 1, pied: 180, deco: banc(40, 162, 142),
      charge: (sq, pr) => coussin(pr, sq.pres.ank, sq.loin.ank),
      k: [[0, { hip: [124, 134], t: 180, ank: [190, 137], ha: [50, 144, 14] }], [0.1, { hip: [124, 134], t: 180, ank: [190, 137], ha: [50, 144, 14] }], [0.42, { hip: [124, 134], t: 180, ank: [152, 102], ha: [50, 144, 14] }], [0.56, { hip: [124, 134], t: 180, ank: [152, 102], ha: [50, 144, 14] }], [1, { hip: [124, 134], t: 180, ank: [190, 137], ha: [50, 144, 14] }]] },
    roumain: { per: 4000, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [],
      charge: (sq, pr) => { haltere(pr, sq.pres.main); haltere(pr, sq.loin.main); },
      k: [[0, { hip: [97, 108], t: -88, ank: [98, 176], hr: [4, 46] }], [0.1, { hip: [97, 108], t: -88, ank: [98, 176], hr: [4, 46] }], [0.45, { hip: [82, 113], t: -32, ank: [98, 176], hr: [-6, 48] }], [0.56, { hip: [82, 113], t: -32, ank: [98, 176], hr: [-6, 48] }], [0.92, { hip: [97, 108], t: -88, ank: [98, 176], hr: [4, 46] }], [1, { hip: [97, 108], t: -88, ank: [98, 176], hr: [4, 46] }]] },
    swing: { per: 1800, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [],
      charge: (sq, pr) => { const m = milieu(sq.pres.main, sq.loin.main); pr.push(ligne(add(m, [0, 0, -5]), add(m, [0, 0, 5]), 3, METAL), { b: add(m, [0, 9, 0]), r: 7.5, c: METAL }); },
      k: [[0, { hip: [84, 114], t: -40, ank: [98, 176], hr: [-22, 43, 4] }], [0.5, { hip: [100, 108], t: -90, ank: [98, 176], hr: [47, 6, 4] }], [1, { hip: [84, 114], t: -40, ank: [98, 176], hr: [-22, 43, 4] }]] },
    goblet: { per: 3800, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [],
      charge: (sq, pr) => { const m = milieu(sq.pres.main, sq.loin.main); pr.push({ l: [add(m, [0, -7, 0]), add(m, [0, 7, 0])], w: 3, c: METAL, deco: true }, { l: [add(m, [0, -10, 0]), add(m, [0, -6, 0])], w: 10, c: METAL, deco: true }, { l: [add(m, [0, 6, 0]), add(m, [0, 10, 0])], w: 10, c: METAL, deco: true }); },
      k: [tenir(0, { hip: [97, 108], t: -88, ank: [98, 176], hr: [22, 20, 4] }), tenir(0.1, { hip: [97, 108], t: -88, ank: [98, 176], hr: [22, 20, 4] }), [0.45, { hip: [74, 140], t: -62, ank: [98, 176], hr: [22, 20, 4] }], [0.58, { hip: [74, 140], t: -62, ank: [98, 176], hr: [22, 20, 4] }], tenir(0.92, { hip: [97, 108], t: -88, ank: [98, 176], hr: [22, 20, 4] }), tenir(1, { hip: [97, 108], t: -88, ank: [98, 176], hr: [22, 20, 4] })] },

    // ---------- Lot 4 : haut du corps et gainage ----------
    pompes_genoux: { per: 3400, fa: 0, f: -1, kb: 1, eb: 1, pied: 170, deco: tapis(60, 205),
      k: [[0, { hip: [134, 152], t: -156, ank: [192, 170], ha: [90, 178] }], [0.12, { hip: [134, 152], t: -156, ank: [192, 170], ha: [90, 178] }], [0.5, { hip: [132, 161], t: -169, ank: [192, 170], ha: [90, 178] }], [0.62, { hip: [132, 161], t: -169, ank: [192, 170], ha: [90, 178] }], [1, { hip: [134, 152], t: -156, ank: [192, 170], ha: [90, 178] }]] },
    planche_genoux: { per: 4400, fa: 0, f: -1, kb: 1, eb: -1, pied: 170, deco: tapis(50, 205),
      k: [[0, { hip: [138, 162], t: -170, ank: [196, 170], ha: [66, 177] }], [0.5, { hip: [138, 160], t: -169, ank: [196, 170], ha: [66, 177], tete: -5 }], [1, { hip: [138, 162], t: -170, ank: [196, 170], ha: [66, 177] }]] },
    developpe: { per: 3400, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: chaise(30, 76, 149, 32), vue: 55,
      charge: (sq, pr) => { haltere(pr, sq.pres.main); haltere(pr, sq.loin.main); },
      k: [[0, { hip: [62, 140], t: -90, ank: [102, 176], hr: [4, -2, 30] }], [0.1, { hip: [62, 140], t: -90, ank: [102, 176], hr: [4, -2, 30] }], [0.45, { hip: [62, 140], t: -90, ank: [102, 176], hr: [2, -46, 20] }], [0.56, { hip: [62, 140], t: -90, ank: [102, 176], hr: [2, -46, 20] }], [1, { hip: [62, 140], t: -90, ank: [102, 176], hr: [4, -2, 30] }]] },
    pousse_elast: { per: 3000, fa: 14, f: 1, kb: -1, eb: 1, pied: 0, deco: [], vue: 40,
      charge: (sq, pr) => { elast(pr, sq.pres.main, add(sq.pres.S, [-6, 4, 0])); elast(pr, sq.loin.main, add(sq.loin.S, [-6, 4, 0])); elast(pr, add(sq.pres.S, [-6, 4, 0]), add(sq.loin.S, [-6, 4, 0])); },
      k: [[0, { hip: [97, 108], t: -88, ank: [104, 176], ank2: [86, 176], hr: [14, 8, 20] }], [0.1, { hip: [97, 108], t: -88, ank: [104, 176], ank2: [86, 176], hr: [14, 8, 20] }], [0.45, { hip: [97, 108], t: -88, ank: [104, 176], ank2: [86, 176], hr: [47, 4, 12] }], [0.56, { hip: [97, 108], t: -88, ank: [104, 176], ank2: [86, 176], hr: [47, 4, 12] }], [1, { hip: [97, 108], t: -88, ank: [104, 176], ank2: [86, 176], hr: [14, 8, 20] }]] },
    pousse_assis: { per: 3000, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: siege(46, 90, 142, 48), vue: 40,
      charge: (sq, pr) => { barre(pr, sq.pres.main, sq.loin.main, 3); },
      k: [[0, { hip: [66, 134], t: -92, ank: [104, 176], hr: [14, 8, 20] }], [0.1, { hip: [66, 134], t: -92, ank: [104, 176], hr: [14, 8, 20] }], [0.45, { hip: [66, 134], t: -92, ank: [104, 176], hr: [47, 4, 14] }], [0.56, { hip: [66, 134], t: -92, ank: [104, 176], hr: [47, 4, 14] }], [1, { hip: [66, 134], t: -92, ank: [104, 176], hr: [14, 8, 20] }]] },
    tirage_elast: { per: 3000, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [...boite(196, 202, 70, SOL, -4, 4, GRIS, GRIS_F)], vue: 40,
      charge: (sq, pr) => { elast(pr, sq.pres.main, [196, 92, 0]); elast(pr, sq.loin.main, [196, 92, 0]); },
      k: [[0, { hip: [97, 110], t: -86, ank: [100, 176], hr: [48, 10, 10] }], [0.1, { hip: [97, 110], t: -86, ank: [100, 176], hr: [48, 10, 10] }], [0.45, { hip: [97, 110], t: -88, ank: [100, 176], hr: [6, 26, 20] }], [0.56, { hip: [97, 110], t: -88, ank: [100, 176], hr: [6, 26, 20] }], [1, { hip: [97, 110], t: -86, ank: [100, 176], hr: [48, 10, 10] }]] },
    tirage_assis: { per: 3200, fa: 0, f: 1, kb: -1, eb: 1, pied: -70, vue: 36,
      deco: [...boite(40, 110, 150, 158, -16, 16, BOIS, BOIS_F), ligne([50, 158, 0], [50, SOL, 0], 4, METAL), ligne([100, 158, 0], [100, SOL, 0], 4, METAL), ...boite(150, 156, 130, SOL, -18, 18, GRIS, GRIS_F), ...boite(196, 204, 40, SOL, -6, 6, GRIS, GRIS_F)],
      charge: (sq, pr) => { const m = milieu(sq.pres.main, sq.loin.main); barre(pr, sq.pres.main, sq.loin.main, 3); pr.push({ l: [m, [196, 120, 0]], w: 1.6, c: METAL, deco: true }); },
      k: [[0, { hip: [76, 142], t: -76, ank: [146, 160], hr: [48, 14, 8] }], [0.1, { hip: [76, 142], t: -76, ank: [146, 160], hr: [48, 14, 8] }], [0.45, { hip: [76, 142], t: -92, ank: [146, 160], hr: [8, 30, 16] }], [0.56, { hip: [76, 142], t: -92, ank: [146, 160], hr: [8, 30, 16] }], [1, { hip: [76, 142], t: -76, ank: [146, 160], hr: [48, 14, 8] }]] },
    rowing_haltere: { per: 3200, fa: 0, f: 1, kb: -1, eb: -1, pied: 0, deco: banc(120, 172, 149),
      charge: (sq, pr) => haltere(pr, sq.pres.main),
      k: [[0, { hip: [82, 112], t: -16, ank: [96, 176, 12], ank2: [110, 176, -12], ha: [122, 150, 14], ha2: [134, 147, -12] }], [0.1, { hip: [82, 112], t: -16, ank: [96, 176, 12], ank2: [110, 176, -12], ha: [122, 150, 14], ha2: [134, 147, -12] }],
        [0.45, { hip: [82, 112], t: -16, ank: [96, 176, 12], ank2: [110, 176, -12], ha: [104, 114, 18], ha2: [134, 147, -12] }], [0.56, { hip: [82, 112], t: -16, ank: [96, 176, 12], ank2: [110, 176, -12], ha: [104, 114, 18], ha2: [134, 147, -12] }],
        [1, { hip: [82, 112], t: -16, ank: [96, 176, 12], ank2: [110, 176, -12], ha: [122, 150, 14], ha2: [134, 147, -12] }]] },
    tirage_vertical: { per: 3200, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [...siege(46, 90, 142, 48, -90).slice(0, 9), ...boite(46, 54, 14, SOL, -6, 6, GRIS, GRIS_F)], vue: 55,
      charge: (sq, pr) => { const m = milieu(sq.pres.main, sq.loin.main); barre(pr, sq.pres.main, sq.loin.main, 10); pr.push({ l: [m, [m[0], 14, 0]], w: 1.6, c: METAL, deco: true }); },
      k: [[0, { hip: [68, 135], t: -84, ank: [104, 176], hr: [4, -47, 30] }], [0.1, { hip: [68, 135], t: -84, ank: [104, 176], hr: [4, -47, 30] }], [0.45, { hip: [68, 135], t: -80, ank: [104, 176], hr: [10, -2, 26] }], [0.56, { hip: [68, 135], t: -80, ank: [104, 176], hr: [10, -2, 26] }], [1, { hip: [68, 135], t: -84, ank: [104, 176], hr: [4, -47, 30] }]] },
    face_pull: { per: 3000, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [...boite(196, 202, 30, SOL, -4, 4, GRIS, GRIS_F)], vue: 45,
      charge: (sq, pr) => { elast(pr, sq.pres.main, [196, 50, 0]); elast(pr, sq.loin.main, [196, 50, 0]); },
      k: [[0, { hip: [97, 108], t: -86, ank: [100, 176], hr: [47, -10, 8] }], [0.1, { hip: [97, 108], t: -86, ank: [100, 176], hr: [47, -10, 8] }], [0.45, { hip: [97, 108], t: -90, ank: [100, 176], hr: [10, -16, 30] }], [0.56, { hip: [97, 108], t: -90, ank: [100, 176], hr: [10, -16, 30] }], [1, { hip: [97, 108], t: -86, ank: [100, 176], hr: [47, -10, 8] }]] },
    curl: { per: 3000, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [], vue: 40,
      charge: (sq, pr) => { haltere(pr, sq.pres.main); haltere(pr, sq.loin.main); },
      k: [[0, { hip: [97, 108], t: -88, ank: [98, 176], hr: [6, 48, 18] }], [0.1, { hip: [97, 108], t: -88, ank: [98, 176], hr: [6, 48, 18] }], [0.45, { hip: [97, 108], t: -88, ank: [98, 176], hr: [20, 6, 18] }], [0.56, { hip: [97, 108], t: -88, ank: [98, 176], hr: [20, 6, 18] }], [1, { hip: [97, 108], t: -88, ank: [98, 176], hr: [6, 48, 18] }]] },
    dead_bug: { per: 5200, fa: 0, f: -1, kb: -1, eb: 1, pied: 260, deco: tapis(30, 200),
      k: [[0, { hip: [124, 170], t: 180, ank: [158, 136], ank2: [158, 136], ha: [76, 122, 16], ha2: [76, 122, -16] }], [0.08, { hip: [124, 170], t: 180, ank: [158, 136], ank2: [158, 136], ha: [76, 122, 16], ha2: [76, 122, -16] }],
        [0.3, { hip: [124, 170], t: 180, ank: [188, 160], ank2: [158, 136], ha: [76, 122, 16], ha2: [30, 164, -16] }], [0.42, { hip: [124, 170], t: 180, ank: [158, 136], ank2: [158, 136], ha: [76, 122, 16], ha2: [76, 122, -16] }],
        [0.58, { hip: [124, 170], t: 180, ank: [158, 136], ank2: [158, 136], ha: [76, 122, 16], ha2: [76, 122, -16] }],
        [0.8, { hip: [124, 170], t: 180, ank: [158, 136], ank2: [188, 160], ha: [30, 164, 16], ha2: [76, 122, -16] }], [0.92, { hip: [124, 170], t: 180, ank: [158, 136], ank2: [158, 136], ha: [76, 122, 16], ha2: [76, 122, -16] }],
        [1, { hip: [124, 170], t: 180, ank: [158, 136], ank2: [158, 136], ha: [76, 122, 16], ha2: [76, 122, -16] }]] },
    bird_dog: { per: 5200, fa: 0, f: 1, kb: -1, eb: 1, pied: 170, deco: tapis(30, 190),
      k: [[0, { hip: [80, 140], t: -2, ank: [46, 176], ank2: [46, 176], ha: [128, 178, 14], ha2: [128, 178, -14] }], [0.08, { hip: [80, 140], t: -2, ank: [46, 176], ank2: [46, 176], ha: [128, 178, 14], ha2: [128, 178, -14] }],
        [0.3, { hip: [80, 140], t: -2, ank: [46, 176], ank2: [14, 138], ha: [174, 128, 16], ha2: [128, 178, -14] }], [0.42, { hip: [80, 140], t: -2, ank: [46, 176], ank2: [46, 176], ha: [128, 178, 14], ha2: [128, 178, -14] }],
        [0.58, { hip: [80, 140], t: -2, ank: [46, 176], ank2: [46, 176], ha: [128, 178, 14], ha2: [128, 178, -14] }],
        [0.8, { hip: [80, 140], t: -2, ank: [14, 138], ank2: [46, 176], ha: [128, 178, 14], ha2: [174, 128, -16] }], [0.92, { hip: [80, 140], t: -2, ank: [46, 176], ank2: [46, 176], ha: [128, 178, 14], ha2: [128, 178, -14] }],
        [1, { hip: [80, 140], t: -2, ank: [46, 176], ank2: [46, 176], ha: [128, 178, 14], ha2: [128, 178, -14] }]] },
    pallof: { per: 3400, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [...boite(94, 102, 50, SOL, -78, -70, GRIS, GRIS_F)], vue: 40,
      charge: (sq, pr) => elast(pr, milieu(sq.pres.main, sq.loin.main), [98, 84, -70]),
      k: [[0, { hip: [97, 110], t: -88, ank: [98, 176, 16], ank2: [98, 176, -16], hr: [14, 22, 3] }], [0.1, { hip: [97, 110], t: -88, ank: [98, 176, 16], ank2: [98, 176, -16], hr: [14, 22, 3] }], [0.45, { hip: [97, 110], t: -88, ank: [98, 176, 16], ank2: [98, 176, -16], hr: [46, 16, 2] }], [0.56, { hip: [97, 110], t: -88, ank: [98, 176, 16], ank2: [98, 176, -16], hr: [46, 16, 2] }], [1, { hip: [97, 110], t: -88, ank: [98, 176, 16], ank2: [98, 176, -16], hr: [14, 22, 3] }]] },

    // ---------- Lot 5 : cardio, machines, étirement ----------
    marche_avant: { per: 1300, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [],
      k: [[0, { hip: [98, 107], t: -87, ank: [116, 176], ank2: [80, 174], hr: [-12, 46], hr2: [14, 46] }],
        [0.25, { hip: [98, 109], t: -87, ank: [98, 176], ank2: [100, 164], hr: [1, 48], hr2: [1, 48] }],
        [0.5, { hip: [98, 107], t: -87, ank: [80, 174], ank2: [116, 176], hr: [14, 46], hr2: [-12, 46] }],
        [0.75, { hip: [98, 109], t: -87, ank: [100, 164], ank2: [98, 176], hr: [1, 48], hr2: [1, 48] }],
        [1, { hip: [98, 107], t: -87, ank: [116, 176], ank2: [80, 174], hr: [-12, 46], hr2: [14, 46] }]] },
    jogging: { per: 760, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: [],
      k: [[0, { hip: [100, 106], t: -80, ank: [120, 176], ank2: [74, 158], hr: [-14, 30], hr2: [18, 26] }],
        [0.25, { hip: [100, 102], t: -80, ank: [92, 168], ank2: [112, 152], hr: [2, 32], hr2: [2, 32] }],
        [0.5, { hip: [100, 106], t: -80, ank: [74, 158], ank2: [120, 176], hr: [18, 26], hr2: [-14, 30] }],
        [0.75, { hip: [100, 102], t: -80, ank: [112, 152], ank2: [92, 168], hr: [2, 32], hr2: [2, 32] }],
        [1, { hip: [100, 106], t: -80, ank: [120, 176], ank2: [74, 158], hr: [-14, 30], hr2: [18, 26] }]] },
    tapis_course: { per: 1300, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, vue: 36,
      deco: [...boite(44, 176, 170, SOL, -24, 24, "#4a5563", METAL), ligne([168, 170, 22], [160, 98, 22], 3, METAL), ligne([168, 170, -22], [160, 98, -22], 3, METAL), ...boite(154, 166, 92, 100, -24, 24, GRIS, GRIS_F)],
      k: [[0, { hip: [98, 101], t: -86, ank: [116, 170], ank2: [80, 168], hr: [-12, 46], hr2: [14, 46] }],
        [0.25, { hip: [98, 103], t: -86, ank: [98, 170], ank2: [100, 158], hr: [1, 48], hr2: [1, 48] }],
        [0.5, { hip: [98, 101], t: -86, ank: [80, 168], ank2: [116, 170], hr: [14, 46], hr2: [-12, 46] }],
        [0.75, { hip: [98, 103], t: -86, ank: [100, 158], ank2: [98, 170], hr: [1, 48], hr2: [1, 48] }],
        [1, { hip: [98, 101], t: -86, ank: [116, 170], ank2: [80, 168], hr: [-12, 46], hr2: [14, 46] }]] },
    velo: { per: 1500, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, vue: 30,
      deco: [...roue(52, 158, 23), ...roue(168, 158, 23), ligne([52, 158, 0], [110, 158, 0], 3, METAL), ligne([110, 158, 0], [84, 112, 0], 3.5, METAL), ligne([84, 112, 0], [146, 110, 0], 3.5, METAL), ligne([110, 158, 0], [146, 112, 0], 3.5, METAL), ligne([146, 106, 0], [168, 158, 0], 3, METAL), ligne([146, 112, 0], [148, 98, 0], 3, METAL), ligne([148, 98, -16], [148, 98, 16], 3, METAL), ligne([76, 110, 0], [92, 110, 0], 5, "#2A2A36")],
      k: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const a = rad((i / 8) * 360); return [i / 8, { hip: [86, 105], t: -57, ank: [110 + 15 * Math.cos(a), 158 + 15 * Math.sin(a), 9], ank2: [110 - 15 * Math.cos(a), 158 - 15 * Math.sin(a), -9], ha: [148, 98, 15], ha2: [148, 98, -15] }]; }) },
    velo_allonge: { per: 1600, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, vue: 30,
      deco: [...siege(52, 92, 150, 56, -118), ligne([92, 160, 0], [126, 146, 0], 4, METAL), ...boite(40, 150, 176, SOL, -20, 20, GRIS, GRIS_F), ligne([72, 160, 0], [72, 176, 0], 4, METAL)],
      k: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const a = rad((i / 8) * 360); return [i / 8, { hip: [74, 144], t: -116, ank: [128 + 13 * Math.cos(a), 142 + 13 * Math.sin(a), 9], ank2: [128 - 13 * Math.cos(a), 142 - 13 * Math.sin(a), -9], ha: [80, 150, 22], ha2: [80, 150, -22] }]; }) },
    elliptique: { per: 1800, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, vue: 34,
      deco: [...boite(50, 170, 174, SOL, -20, 20, GRIS, GRIS_F), ligne([160, 174, 0], [152, 70, 0], 4, METAL), ...boite(146, 158, 62, 72, -12, 12, "#4a5563", METAL)],
      charge: (sq, pr) => { pr.push(ligne(sq.pres.main, [150, 150, 20], 3, METAL), ligne(sq.loin.main, [150, 150, -20], 3, METAL)); },
      k: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const a = rad((i / 8) * 360); return [i / 8, { hip: [98, 103], t: -86, ank: [100 + 18 * Math.cos(a), 166 + 5 * Math.sin(a), 10], ank2: [100 - 18 * Math.cos(a), 166 - 5 * Math.sin(a), -10], ha: [124 - 10 * Math.cos(a), 86, 18], ha2: [124 + 10 * Math.cos(a), 86, -18] }]; }) },
    rameur: { per: 3000, fa: 0, f: 1, kb: -1, eb: -1, pied: -60, vue: 34,
      deco: [...boite(30, 190, 166, 172, -6, 6, GRIS, GRIS_F), ligne([40, 172, 0], [40, SOL, 0], 4, METAL), ligne([180, 172, 0], [180, SOL, 0], 4, METAL), ...boite(176, 192, 120, 166, -14, 14, "#4a5563", METAL)],
      charge: (sq, pr) => { const m = milieu(sq.pres.main, sq.loin.main); barre(pr, sq.pres.main, sq.loin.main, 4); pr.push({ l: [m, [176, 138, 0]], w: 1.4, c: METAL, deco: true }); },
      k: [[0, { hip: [104, 158], t: -64, ank: [150, 160], ha: [150, 132, 12] }], [0.3, { hip: [86, 158], t: -66, ank: [150, 160], ha: [130, 134, 12] }], [0.48, { hip: [84, 158], t: -106, ank: [150, 160], ha: [96, 130, 14] }], [0.56, { hip: [84, 158], t: -106, ank: [150, 160], ha: [96, 130, 14] }], [0.75, { hip: [86, 158], t: -66, ank: [150, 160], ha: [132, 134, 12] }], [1, { hip: [104, 158], t: -64, ank: [150, 160], ha: [150, 132, 12] }]] },
    stepper: { per: 1400, rond: true, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, vue: 34,
      deco: [...boite(76, 132, 172, SOL, -22, 22, GRIS, GRIS_F), ligne([128, 172, 20], [128, 100, 20], 3, METAL), ligne([128, 172, -20], [128, 100, -20], 3, METAL)],
      k: [[0, { hip: [98, 104], t: -86, ank: [104, 154], ank2: [104, 168], ha: [128, 100, 20], ha2: [128, 100, -20] }], [0.5, { hip: [98, 104], t: -86, ank: [104, 168], ank2: [104, 154], ha: [128, 100, 20], ha2: [128, 100, -20] }], [1, { hip: [98, 104], t: -86, ank: [104, 154], ank2: [104, 168], ha: [128, 100, 20], ha2: [128, 100, -20] }]] },
    natation: { per: 2400, rond: true, fa: 0, f: -1, kb: 1, eb: 1, pied: 180, deco: eau(), vue: 28,
      k: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const a = rad(180 - (i / 8) * 360), b = a + Math.PI, j = i % 2 ? 1 : -1;
        return [i / 8, { hip: [132, 122], t: 182, ank: [198, 122 + 6 * j], ank2: [198, 122 - 6 * j], hr: [46 * Math.cos(a), 46 * Math.sin(a) * 0.8, 16], hr2: [46 * Math.cos(b), 46 * Math.sin(b) * 0.8, -16] }]; }) },
    pecs: { per: 5000, fa: 0, f: 1, kb: -1, eb: 1, pied: 0, deco: cadrePorte(114), vue: 55,
      k: [[0, { hip: [96, 108], t: -88, ank: [96, 176, 10], ank2: [96, 176, -10], ha: [112, 36, 40], ha2: [112, 36, -40] }], [0.45, { hip: [104, 108], t: -84, ank: [96, 176, 10], ank2: [96, 176, -10], ha: [112, 36, 40], ha2: [112, 36, -40], tete: -4 }], [0.6, { hip: [104, 108], t: -84, ank: [96, 176, 10], ank2: [96, 176, -10], ha: [112, 36, 40], ha2: [112, 36, -40], tete: -4 }], [1, { hip: [96, 108], t: -88, ank: [96, 176, 10], ank2: [96, 176, -10], ha: [112, 36, 40], ha2: [112, 36, -40] }]] },
  };
  ANIM.lateral_bande = { ...ANIM.lateral, k: ANIM.lateral.k.map(([t, p]) => [t, { ...p, hip: [p.hip[0], p.hip[1] + 6, p.hip[2]] }]), charge: (sq, pr) => elast(pr, sq.pres.genou, sq.loin.genou) };
  // exercice (id de exercices.js) → geste
  const GESTE_DE = {
    assis_debout: "chaise", squat_chaise: "chaise", squat: "squat", goblet_squat: "goblet",
    chaise_murale: "chaise_murale", pompes_mur: "mur", gainage_mur: "mur",
    pompes_inclinees: "inclinee", planche: "planche", pont_fessier: "pont",
    marche_place: "marche", cardio_maison: "genoux_hauts", montee_step: "step", fente_arriere_appui: "fente",
    etir_mollets: "mollets", etir_cuisses: "cuisse", etir_ischios_assis: "ischios", cercles_bras: "bras",
    rotations_bassin: "bassin", respiration: "respiration",
    pas_chasses: "lateral", abduction_elastique: "lateral_bande", abduction_debout: "abduction",
    presse_cuisses: "presse", leg_extension: "leg_ext", extension_genou_assis: "ext_genou", leg_curl: "leg_curl",
    souleve_roumain: "roumain", kb_swing: "swing",
    pompes_genoux: "pompes_genoux", planche_genoux: "planche_genoux", developpe_halteres_assis: "developpe", shoulder_press: "developpe",
    developpe_elastique: "pousse_elast", chest_press: "pousse_assis", rowing_elastique: "tirage_elast", rowing_machine: "tirage_assis",
    rowing_haltere: "rowing_haltere", tirage_vertical: "tirage_vertical", face_pull: "face_pull", curl_halteres: "curl",
    dead_bug: "dead_bug", bird_dog: "bird_dog", pallof: "pallof",
    marche_ext: "marche_avant", jogging: "jogging", tapis_marche: "tapis_course", velo: "velo", velo_allonge: "velo_allonge",
    elliptique: "elliptique", rameur: "rameur", stepper: "stepper", natation: "natation", etir_pectoraux: "pecs",
  };

  // ---------------- Interpolation des positions clés ----------------
  const ease = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
  const CLES = ["hip", "ank", "ank2", "ha", "ha2", "hr", "hr2"];
  // A.rond : mouvement continu (cercle, marche, pédalage) → courbe lisse qui passe par
  // toutes les positions clés, sans arrêt à chacune (Catmull-Rom, en boucle)
  const cr = (p0, p1, p2, p3, x) => 0.5 * (2 * p1 + (p2 - p0) * x + (2 * p0 - 5 * p1 + 4 * p2 - p3) * x * x + (3 * p1 - p0 - 3 * p2 + p3) * x * x * x);
  function pose(A, u) {
    const K = A.k, n = K.length - 1; let i = 0;
    while (i < n - 1 && u > K[i + 1][0]) i++;
    const [t0, a] = K[i], [t1, b] = K[i + 1], x0 = Math.max(0, Math.min(1, (u - t0) / (t1 - t0 || 1)));
    if (A.rond) {
      const c0 = K[i > 0 ? i - 1 : n - 1][1], c3 = K[i + 2 <= n ? i + 2 : 1][1];
      const sc = (k, d = 0) => cr(c0[k] ?? d, a[k] ?? d, b[k] ?? d, c3[k] ?? d, x0);
      const vc = (k) => (a[k] ? a[k].map((v, j) => (b[k]?.[j] === undefined ? v : cr(c0[k]?.[j] ?? v, v, b[k][j], c3[k]?.[j] ?? b[k][j], x0))) : b[k]);
      const P = { t: sc("t"), tete: sc("tete"), cz: a.cz === undefined ? undefined : sc("cz") };
      CLES.forEach((c) => (P[c] = vc(c)));
      return P;
    }
    const x = A.lin ? x0 : ease(x0);
    const m = (p, q) => p + (q - p) * x;
    const mm = (p, q) => (p && q ? p.map((v, j) => (q[j] === undefined ? v : m(v, q[j]))) : p || q);
    const P = { t: m(a.t, b.t), tete: m(a.tete || 0, b.tete || 0), cz: a.cz === undefined ? undefined : m(a.cz, b.cz ?? a.cz) };
    CLES.forEach((c) => (P[c] = mm(a[c], b[c])));
    return P;
  }

  // ---------------- Squelette 3D ----------------
  function squelette(A, P) {
    const f = A.f, hz = P.hip[2] || 0;
    const bassin = [P.hip[0], P.hip[1], hz];
    const cz = P.cz ?? hz, sh2 = pol(P.hip, OS.torse, P.t), cou = [sh2[0], sh2[1], cz];
    const tete2 = pol(sh2, OS.cou, P.t + P.tete * f), tete = [tete2[0], tete2[1], cz];
    const cote = (s) => {
      const H = [bassin[0], bassin[1], hz + s * LARG.hanche], S = [cou[0], cou[1], cz + s * LARG.epaule];
      const ak = s > 0 ? P.ank : P.ank2 || [P.ank[0] + A.fa * f, P.ank[1]];
      const ank = [ak[0], ak[1], ak[2] !== undefined ? ak[2] : hz + s * LARG.pied];
      // main : absolue (ha), relative à l'épaule (hr), sinon copie de la main proche
      let src = s > 0 ? P.ha || null : P.ha2 || null, rel = s > 0 ? P.hr : P.hr2;
      if (s < 0 && !src && !rel) { if (P.ha) src = [P.ha[0], P.ha[1], P.ha[2] !== undefined ? -P.ha[2] : undefined]; else rel = P.hr && [P.hr[0], P.hr[1], P.hr[2] !== undefined ? -P.hr[2] : undefined]; }
      const main = src ? [src[0], src[1], src[2] !== undefined ? src[2] : s * LARG.main] : [cou[0] + rel[0], cou[1] + rel[1], rel[2] !== undefined ? cz + rel[2] : cz + s * LARG.main];
      const genou = ik3(H, ank, OS.cuisse, OS.tibia, add(pole2(H, ank, A.kb), [0, 0, s * 2]));
      const coude = ik3(S, main, OS.bras, OS.avbras, add(pole2(S, main, A.eb), [0, 0, s * (A.ez ?? 6)]));
      const o2 = pol(ank, OS.pied, f > 0 ? A.pied : 180 - A.pied), orteil = [o2[0], o2[1], ank[2]];
      return { H, S, genou, ank, orteil, coude, main };
    };
    return { bassin, cou, tete, f, pres: cote(1), loin: cote(-1) };
  }

  // ---------------- Caméra et dessin ----------------
  // mannequin neutre, comme le mannequin 3D : corps gris clair, articulations corail (pas d'habits, pas de cheveux)
  const C = { corps: ["#D5DBE3", "#B7C1CD"], art: ["#FF6B5A", "#E0574A"] };
  function camera(yaw) {
    const cy = Math.cos(rad(yaw)), sy = Math.sin(rad(yaw)), PITCH = rad(18), sp = Math.sin(PITCH), cp = Math.cos(PITCH);
    return (p) => {
      const dx = p[0] - 110, z = p[2];
      const X = dx * cy - z * sy, D = dx * sy + z * cy;
      return [110 + X, SOL + (p[1] - SOL) * cp + D * sp * 0.6, D];
    };
  }
  const fx = (n) => n.toFixed(1);
  const solPts = (pr) => [[14, -46], [206, -46], [206, 46], [14, 46]].map(([x, z]) => pr([x, SOL, z]).slice(0, 2).map(fx).join(",")).join(" ");
  function dessiner(svg, A, P, yaw) {
    const pr = camera(yaw), sq = squelette(A, P), prims = [];
    let biais = 0;
    const seg = (a, b, w, c) => prims.push({ l: [a, b], w, c, dz: biais });
    (A.deco || []).forEach((d) => prims.push({ ...d, deco: true }));
    [["loin", 1], ["pres", 0]].forEach(([k, i]) => {
      const m = sq[k];
      biais = i ? -4 : 4;
      seg(m.H, m.genou, 12, C.corps[i]);
      seg(m.genou, m.ank, 9.5, C.corps[i]);
      seg(m.ank, m.orteil, 7.5, C.corps[i]);
      seg(m.S, m.coude, 9.5, C.corps[i]);
      seg(m.coude, m.main, 8, C.corps[i]);
      prims.push({ b: m.main, r: 4.6, c: C.corps[i], dz: biais });
      prims.push({ b: m.genou, r: 5.4, c: C.art[i], dz: biais + 0.3 });
      prims.push({ b: m.coude, r: 4.6, c: C.art[i], dz: biais + 0.3 });
    });
    biais = 0;
    const P1 = sq.pres, P2 = sq.loin;
    prims.push({ q: [P2.H, P1.H, P1.S, P2.S], c: C.corps[0], corps: true, w: 10 });
    prims.push({ q: [P2.H, P1.H, add(P1.H, mul(sub(P1.S, P1.H), 0.16)), add(P2.H, mul(sub(P2.S, P2.H), 0.16))], c: C.art[0], corps: true, w: 9, dz: 0.2 });
    seg(sq.cou, add(sq.cou, mul(sub(sq.tete, sq.cou), 0.5)), 7, C.corps[0]);
    prims.push({ tete: true });
    if (A.charge) A.charge(sq, prims);

    const prof = (pts) => pts.reduce((t, p) => t + pr(p)[2], 0) / pts.length;
    prims.forEach((o) => {
      o.d = o.tete ? pr(sq.tete)[2] + 0.5 : (o.q ? prof(o.q) : o.l ? prof(o.l) : prof([o.b])) + (o.dz || 0);
      if (o.deco && o.q) o.d -= 0.5;
      if (o.fond) o.d = -1e9;
    });
    prims.sort((a, b) => a.d - b.d);
    let h = "";
    for (const o of prims) {
      if (o.q) {
        const pts = o.q.map((p) => pr(p).slice(0, 2).map(fx).join(",")).join(" ");
        h += o.corps ? `<polygon points="${pts}" fill="${o.c}" stroke="${o.c}" stroke-width="${o.w}" stroke-linejoin="round"/>`
          : `<polygon points="${pts}" fill="${o.c}" stroke="rgba(14,34,56,.2)" stroke-width=".8" stroke-linejoin="round"/>`;
      } else if (o.l) {
        const a = pr(o.l[0]), b = pr(o.l[1]), xy = `x1="${fx(a[0])}" y1="${fx(a[1])}" x2="${fx(b[0])}" y2="${fx(b[1])}"`;
        if (!o.deco) h += `<line ${xy} stroke="rgba(14,34,56,.3)" stroke-width="${o.w + 2.4}"/>`;
        h += `<line ${xy} stroke="${o.c}" stroke-width="${o.w}"/>`;
      } else if (o.b) {
        const a = pr(o.b); h += `<circle cx="${fx(a[0])}" cy="${fx(a[1])}" r="${o.r}" fill="${o.c}"/>`;
      } else if (o.tete) h += teteSVG(sq, pr, svg.dataset.n);
    }
    const om = pr([sq.bassin[0], SOL, sq.bassin[2]]);
    svg.querySelector("[data-ombre]").setAttribute("cx", fx(om[0]));
    svg.querySelector("[data-ombre]").setAttribute("cy", fx(om[1] + 1));
    svg.querySelector("[data-corps]").innerHTML = h;
  }
  function teteSVG(sq, pr, n) {
    const c = pr(sq.tete);
    let h = `<circle cx="${fx(c[0])}" cy="${fx(c[1])}" r="13.3" fill="rgba(14,34,56,.3)"/><circle cx="${fx(c[0])}" cy="${fx(c[1])}" r="12" fill="url(#g-peau${n})"/>`;
    return h;
  }

  // ---------------- Composant ----------------
  const geste = (id) => GESTE_DE[id] || (ANIM[id] ? id : null);
  // Exercices qui ont une vraie capture de mouvement (Mixamo) → nom du mouvement dans le fichier 3D.
  // Les autres gardent le bonhomme dessiné (aussi affiché en attendant le chargement, ou hors connexion).
  const MOCAP = {
    squat: "squat", goblet_squat: "squat", kb_swing: "swing", curl_halteres: "curl",
    marche_place: "marche", marche_ext: "marche", tapis_marche: "marche", jogging: "jogging", natation: "natation", pas_chasses: "lateral",
  };
  // Exercices joués par le mannequin 3D musclé (bibliothèque libre TalktoFit, voir data/gestes/LICENSE ;
  // les mouvements « bascule-… » ont été ajoutés pour cette appli)
  // → nom du mouvement dans data/gestes/clips. Prioritaire sur la capture Mixamo ci-dessus.
  const EXOS3D = {
    squat: "bodyweight-squat", goblet_squat: "dumbbell-goblet-squat", assis_debout: "bascule-sit-to-stand",
    squat_chaise: "bascule-chair-squat", montee_step: "bodyweight-step-up", fente_arriere_appui: "bascule-supported-reverse-lunge",
    chaise_murale: "wall-sit", presse_cuisses: "machine-leg-press", leg_extension: "machine-leg-extension",
    leg_curl: "seated-leg-curl", pont_fessier: "glute-bridge", abduction_debout: "bascule-supported-hip-abduction",
    abduction_elastique: "banded-monster-walk", souleve_roumain: "dumbbell-stiff-leg-deadlift", kb_swing: "kettlebell-swing",
    pompes_inclinees: "incline-push-up", pompes_genoux: "bodyweight-knee-push-ups", developpe_halteres_assis: "dumbbell-seated-overhead-press",
    chest_press: "machine-chest-press", shoulder_press: "selectorized-overhead-press-machine", rowing_haltere: "dumbbell-single-arm-row",
    tirage_vertical: "lat-pulldown", rowing_machine: "machine-seated-cable-row", face_pull: "cable-rope-face-pulls",
    curl_halteres: "dumbbell-curl", dead_bug: "dead-bug", bird_dog: "bird-dog",
    planche: "front-plank-on-elbows", pallof: "pallof-press", marche_place: "bascule-march-in-place",
    marche_ext: "bascule-brisk-walk", velo: "upright-stationary-bike", elliptique: "elliptical",
    rameur: "steady-state-rowing-machine", tapis_marche: "incline-treadmill-walk", stepper: "stair-climber",
    natation: "freestyle-swim", jogging: "long-run", cercles_bras: "arm-circles-front-back",
    boxe: "shadow-boxing", etir_pectoraux: "bascule-doorway-chest-stretch", pompes_mur: "bascule-wall-push-up",
    gainage_mur: "bascule-wall-plank", cardio_maison: "bascule-high-knees-march", genoux_hauts: "bascule-high-knees-march",
    marche_bras: "bascule-march-arms-up", etir_mollets: "bascule-wall-calf-stretch", etir_cuisses: "bascule-standing-quad-stretch",
    etir_ischios_assis: "bascule-seated-hamstring-stretch", rotations_bassin: "bascule-hip-circles", respiration: "bascule-belly-breathing",
    pas_chasses: "bascule-side-steps", extension_genou_assis: "bascule-seated-leg-extension", planche_genoux: "bascule-knee-plank",
    developpe_elastique: "bascule-band-chest-press", rowing_elastique: "bascule-band-standing-row", velo_allonge: "bascule-recumbent-bike",
  };
  let nId = 0;
  function figure(id, taille = 160) {
    const g = geste(id); if (!g) return "";
    const n = ++nId, vue = ANIM[g].vue ?? 32, mo = MOCAP[id], ex = EXOS3D[id];
    return `<svg class="geste" data-geste="${g}"${ex ? ` data-exo="${ex}"` : ""}${mo ? ` data-mocap="${mo}"` : ""} data-vue="${vue}" data-n="${n}" viewBox="0 0 220 210" width="${taille}" height="${Math.round((taille * 210) / 220)}" role="img" aria-label="Animation 3D du mouvement, glisser pour tourner" style="touch-action:pan-y">
      <defs><radialGradient id="g-peau${n}" cx="38%" cy="35%" r="70%"><stop offset="0" stop-color="#EEF1F5"/><stop offset="1" stop-color="#BCC5D1"/></radialGradient>
      <radialGradient id="g-ombre${n}"><stop offset="0" stop-color="rgba(14,34,56,.3)"/><stop offset="1" stop-color="rgba(14,34,56,0)"/></radialGradient></defs>
      <polygon data-sol points="${solPts(camera(vue))}" fill="rgba(14,59,102,.07)" stroke="rgba(14,59,102,.14)"/>
      <ellipse data-ombre cx="110" cy="${SOL + 2}" rx="34" ry="8" fill="url(#g-ombre${n})"/>
      <g data-corps stroke-linecap="round" stroke-linejoin="round"></g></svg>`;
  }

  // une seule boucle pour toutes les animations à l'écran (rien ne tourne s'il n'y en a pas)
  const calme = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  let tourne = false;
  function poser(svg, u) {
    const A = ANIM[svg.dataset.geste]; if (!A) return;
    const yaw = Number(svg.dataset.vue);
    if (svg.dataset.vueSol !== String(yaw)) { svg.querySelector("[data-sol]").setAttribute("points", solPts(camera(yaw))); svg.dataset.vueSol = String(yaw); }
    dessiner(svg, A, pose(A, u), yaw);
  }
  // ---------- capture de mouvement (chargée à la demande) ----------
  const ICI = document.currentScript?.src || location.href;
  let mocap = null, mocapEtat = "";   // "" → pas encore tenté, "charge", "ok", "non"
  function chargerMocap() {
    if (mocapEtat) return;
    const DB = window.DB;
    if (!DB?.gestes3d || typeof WebGLRenderingContext === "undefined") { mocapEtat = "non"; return; }
    mocapEtat = "charge";
    import(new URL("mocap.js", ICI).href)
      .then((m) => m.charger(() => DB.gestes3d()))
      .then((r) => { mocap = r; mocapEtat = r ? "ok" : "non"; })
      .catch((e) => { console.warn("Gestes 3D indisponibles :", e); mocapEtat = "non"; });
  }
  // ---------- mannequin 3D musclé (chargé à la demande, exercice par exercice) ----------
  let exos = null, exosEtat = "";
  function chargerExos() {
    if (exosEtat) return;
    if (typeof WebGLRenderingContext === "undefined") { exosEtat = "non"; return; }
    exosEtat = "charge";
    import(new URL("exos3d.js", ICI).href)
      .then((m) => { exos = m.creer(new URL("../data/gestes", ICI).href); exosEtat = "ok"; })
      .catch((e) => { console.warn("Exercices 3D indisponibles :", e); exosEtat = "non"; });
  }
  function toileExo(svg) {
    if (svg._toile) return svg._toile;
    const t = document.createElement("canvas");
    t.className = "geste geste-3d";
    t.dataset.toileMocap = ""; t.dataset.vue = "0";
    t.style.setProperty("--l", svg.getAttribute("width") + "px");
    t.width = Number(svg.getAttribute("width")); t.height = Number(svg.getAttribute("height"));
    t.setAttribute("role", "img"); t.setAttribute("aria-label", "Animation 3D du mouvement, glisser pour tourner");
    return (svg._toile = t);
  }
  // remplace le bonhomme dessiné par le mannequin 3D (le dessin reste caché derrière, en secours)
  function toileDe(svg) {
    let t = svg.nextElementSibling;
    if (t?.dataset?.toileMocap) return t;
    t = document.createElement("canvas");
    t.className = "geste geste-3d";
    t.dataset.toileMocap = svg.dataset.mocap;
    t.dataset.vue = "30";
    t.width = Number(svg.getAttribute("width")); t.height = Number(svg.getAttribute("height"));
    t.style.setProperty("--l", svg.getAttribute("width") + "px");
    t.setAttribute("role", "img"); t.setAttribute("aria-label", "Animation 3D du mouvement, glisser pour tourner");
    svg.after(t); svg.style.display = "none";
    return t;
  }
  function boucle(ms) {
    const svgs = document.querySelectorAll("svg[data-geste]");
    if (!svgs.length) { tourne = false; return; }
    const h = innerHeight;
    if (exosEtat === "" && document.querySelector("svg[data-exo]")) chargerExos();
    if (exos) document.querySelectorAll("svg[data-exo]").forEach((svg) => {
      const t = toileExo(svg), b = (t.isConnected ? t : svg).getBoundingClientRect();
      if (b.bottom < 0 || b.top > h || !b.width) return;
      try {
        if (exos.dessiner(t, svg.dataset.exo, calme.matches ? 800 : ms, svg) && !t.isConnected) { svg.after(t); svg.style.display = "none"; }
      } catch (e) { console.warn(e); exos = null; exosEtat = "non"; document.querySelectorAll("svg[data-exo]").forEach((s) => { s._toile?.remove(); s.style.display = ""; }); }
    });
    // la capture Mixamo ne sert plus que pour les exercices absents de la bibliothèque
    const RESTE = exosEtat === "non" ? "svg[data-mocap]" : "svg[data-mocap]:not([data-exo])";
    if (mocapEtat === "" && document.querySelector(RESTE)) chargerMocap();
    if (mocap) document.querySelectorAll(RESTE).forEach((svg) => {
      if (!mocap.clips.includes(svg.dataset.mocap)) return;
      const t = toileDe(svg), b = t.getBoundingClientRect();
      if (b.bottom < 0 || b.top > h || !b.width) return;
      try { mocap.dessiner(t, svg.dataset.mocap, calme.matches ? 800 : ms); } catch (e) { console.warn(e); mocap = null; mocapEtat = "non"; document.querySelectorAll("canvas[data-toile-mocap]").forEach((c) => { c.previousElementSibling.style.display = ""; c.remove(); }); }
    });
    svgs.forEach((svg) => {
      if (svg.dataset.pose && !calme.matches) { const b = svg.getBoundingClientRect(); if (b.bottom < 0 || b.top > h || !b.width) return; }
      const per = ANIM[svg.dataset.geste].per; poser(svg, calme.matches ? 0.5 : (ms % per) / per); svg.dataset.pose = "1";
    });
    requestAnimationFrame(boucle);
  }
  function animer() { if (!tourne) { tourne = true; requestAnimationFrame(boucle); } }
  if (typeof MutationObserver !== "undefined" && document.body) new MutationObserver(() => { if (document.querySelector("svg[data-geste]")) animer(); }).observe(document.body, { childList: true, subtree: true });

  // glisser horizontalement sur une animation = tourner autour du bonhomme
  if (document.addEventListener) {
    let drag = null;
    document.addEventListener("pointerdown", (e) => {
      const svg = e.target.closest?.("svg[data-geste], canvas[data-toile-mocap]"); if (!svg) return;
      drag = { svg, x: e.clientX, v: Number(svg.dataset.vue), bouge: false, libre: svg.tagName === "CANVAS" };
    });
    document.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 6) drag.bouge = true;
      if (drag.bouge) drag.svg.dataset.vue = String(Math.round(drag.libre ? drag.v + dx * 0.8 : Math.max(-90, Math.min(90, drag.v + dx * 0.7))));
    });
    const fin = () => { if (drag?.bouge) { const s = drag.svg; s.dataset.glisse = "1"; setTimeout(() => delete s.dataset.glisse, 60); } drag = null; };
    document.addEventListener("pointerup", fin);
    document.addEventListener("pointercancel", fin);
    // un glissement ne compte pas comme un toucher (agrandir la vignette)
    document.addEventListener("click", (e) => { const svg = e.target.closest?.("svg[data-geste], canvas[data-toile-mocap]"); if (svg?.dataset.glisse) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  window.Gestes = { figure, existe: (id) => !!geste(id), animer, poser, ANIM, GESTE_DE, MOCAP, EXOS3D };
})();

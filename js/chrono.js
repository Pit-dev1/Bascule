// =====================================================================
//  CHRONO : minuteur d'intervalles et séance guidée
//
//  Principe : au démarrage, on fabrique UN fichier audio contenant tous
//  les bips de la séance, placés au bon moment. Le téléphone le lit comme
//  une musique : les bips sonnent même écran verrouillé, et c'est la
//  lecture audio qui sert d'horloge (pas besoin de garder l'écran allumé).
//  Le chrono continue quand on change d'onglet.
// =====================================================================

(function () {
  // ------------------------------------------------------------------
  //  RÉGLAGES (modifiables)
  // ------------------------------------------------------------------
  const R = {
    preparation: 10,        // secondes "Prépare-toi" avant de commencer
    transition: 15,         // secondes entre deux exercices d'un circuit
    changementCote: 5,      // secondes pour changer de côté (exercice d'un seul côté)
    reposBlocs: 20,         // secondes de transition entre deux blocs
    fractionneTravail: 120, // cardio fractionné : secondes rapides
    fractionneRecup: 120,   // cardio fractionné : secondes calmes
    bipChaqueMinute: true,  // double bip toutes les minutes pendant les étapes longues (> 2 min)
    annonceMinutes: 5,      // annonce vocale "encore X minutes" (écran allumé seulement)
    volume: 0.9,            // volume des bips (0 à 1)
  };
  const CLE = "chrono_en_cours";
  const maintenant = () => Date.now() / 1000;
  const pref = (k, defaut) => (localStorage.getItem(k) ?? (defaut ? "1" : "0")) === "1";

  // ------------------------------------------------------------------
  //  FABRICATION DE LA PISTE AUDIO (bips placés dans le temps)
  // ------------------------------------------------------------------
  const SR = 8000; // échantillons par seconde (suffisant pour des bips, fichier léger)

  function evenementsSonores(etapes) {
    const ev = []; // [instant (s), fréquence, durée, volume]
    const travail = (t) => { ev.push([t, 1320, 0.18, 1]); ev.push([t + 0.22, 1760, 0.4, 1]); };
    const repos = (t) => { ev.push([t, 660, 0.25, 1]); ev.push([t + 0.3, 440, 0.5, 1]); };
    let t = 0;
    etapes.forEach((e) => {
      if (e.phase === "travail") travail(t); else if (e.phase === "repos") repos(t);
      if (e.duree > 5) [3, 2, 1].forEach((k) => ev.push([t + e.duree - k, 880, 0.12, 0.8]));
      if (R.bipChaqueMinute && e.duree >= 120) {
        for (let m = 60; m < e.duree - 5; m += 60) { ev.push([t + m, 1200, 0.1, 0.7]); ev.push([t + m + 0.16, 1200, 0.1, 0.7]); }
      }
      t += e.duree;
    });
    [523, 659, 784, 1047].forEach((f, i) => ev.push([t + i * 0.18, f, 0.3, 1])); // fin
    return { ev, total: t + 2 };
  }

  function fabriquerPiste(etapes) {
    const { ev, total } = evenementsSonores(etapes);
    const n = Math.ceil(total * SR);
    const buf = new ArrayBuffer(44 + n);
    const v = new DataView(buf);
    const s = (o, txt) => [...txt].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    s(0, "RIFF"); v.setUint32(4, 36 + n, true); s(8, "WAVE"); s(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, SR, true); v.setUint32(28, SR, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    s(36, "data"); v.setUint32(40, n, true);
    const d = new Uint8Array(buf, 44);
    d.fill(128); // silence (format 8 bits)
    for (const [t0, f, duree, vol] of ev) {
      const a = Math.floor(t0 * SR), len = Math.floor(duree * SR), amp = 120 * R.volume * vol;
      for (let k = 0; k < len && a + k < n; k++) {
        const env = Math.min(1, k / 40, (len - k) / 200); // fondu pour éviter les "clics"
        const val = d[a + k] - 128 + Math.sin((2 * Math.PI * f * k) / SR) * amp * env;
        d[a + k] = Math.max(0, Math.min(255, Math.round(128 + val)));
      }
    }
    return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  }

  // ------------------------------------------------------------------
  //  VOIX (seulement quand l'écran est allumé) + test du son
  // ------------------------------------------------------------------
  const Sons = {
    get actif() { return pref("chrono_son", true); },
    set actif(v) { localStorage.setItem("chrono_son", v ? "1" : "0"); window.Chrono.actif?.appliquerVolume(); },
    get voix() { return pref("chrono_voix", false); },
    set voix(v) { localStorage.setItem("chrono_voix", v ? "1" : "0"); if (!v) window.speechSynthesis?.cancel(); },
    get ecran() { return pref("chrono_ecran", false); },
    set ecran(v) { localStorage.setItem("chrono_ecran", v ? "1" : "0"); window.Chrono.actif?.garderEcran(); },
    parler(texte) {
      if (!this.voix || !window.speechSynthesis || document.hidden) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texte);
      u.lang = "fr-FR"; u.rate = 1.05;
      speechSynthesis.speak(u);
    },
    tester() {
      const a = new Audio(fabriquerPiste([{ phase: "travail", duree: 1.2 }]));
      a.play().catch(() => alert("Le son est bloqué : vérifie le volume du téléphone."));
    },
  };

  // ------------------------------------------------------------------
  //  CONSTRUCTION DES ÉTAPES À PARTIR DE LA SÉANCE DU JOUR
  // ------------------------------------------------------------------
  function typeBloc(b) {
    if (b.type) return b.type;
    if (/chauffement/i.test(b.titre)) return "echauffement";
    if (/Renforcement|Gainage/i.test(b.titre)) return "circuit";
    if (/Endurance/i.test(b.titre)) return "cardio";
    if (/calme|Mobilit/i.test(b.titre)) return "retour";
    return "info";
  }

  function construireEtapes(seance, options = {}) {
    const etapes = [];
    // Exercice d'un seul côté (cotes: true dans exercices.js) : côté gauche, changement, côté droit
    const unCote = (e) => (window.EXERCICES || []).find((x) => x.id === e.id)?.cotes;
    const ajout = (e) => {
      if (e.phase !== "travail" || !unCote(e)) return etapes.push(e);
      etapes.push({ ...e, nom: e.nom + " — côté gauche", cote: "gauche" });
      etapes.push({ phase: "repos", nom: "Change de côté", detail: "Même exercice, côté droit", duree: R.changementCote, bloc: e.bloc, info: e.info });
      etapes.push({ ...e, nom: e.nom + " — côté droit", cote: "droit" });
    };
    const blocs = seance.blocs.filter((b) => typeBloc(b) !== "info");
    ajout({ phase: "prepa", nom: "Prépare-toi", detail: blocs[0]?.items[0]?.nom ? "On commence par : " + blocs[0].items[0].nom : "", duree: R.preparation, bloc: "Départ" });

    blocs.forEach((b, ib) => {
      const t = typeBloc(b);
      const titreCourt = b.titre.split(" — ")[0].replace(/\s*\(.*\)/, "");

      if (t === "circuit") {
        const tours = options.tours?.[ib] ?? b.tours ?? 2;
        const repos = b.repos ?? 60;
        for (let tour = 1; tour <= tours; tour++) {
          b.items.forEach((it, ie) => {
            // objectif du carnet de progression pour ce tour (js/progression.js)
            const o = it.objectif, vise = o?.series && (o.series[tour - 1] ?? o.series[o.series.length - 1]);
            const temps = it.mesure === "temps", prevu = it.duree || (temps ? 30 : 40);
            const detail = vise ? "Vise " + window.Progression.texte({ unite: o.unite, series: [vise], kg: o.kg }, it.id) : it.detail;
            const duree = !vise ? prevu : temps ? vise : Math.max(prevu, vise * 3);
            const perf = o && { id: it.id, tour, unite: o.unite, valeur: vise || o.bas, kg: o.kg, leger: o.leger };
            ajout({ phase: "travail", id: it.id, nom: it.nom, detail, perf, consigne: it.consigne, duree, reps: it.mesure !== "temps", bloc: titreCourt, info: `Tour ${tour}/${tours} · exercice ${ie + 1}/${b.items.length}` });
            const dernierExo = ie === b.items.length - 1;
            if (!dernierExo) ajout({ phase: "repos", nom: "Transition", detail: "Mets-toi en place", duree: R.transition, bloc: titreCourt, info: `Tour ${tour}/${tours}` });
            else if (tour < tours) ajout({ phase: "repos", nom: "Repos entre les tours", detail: `Tour ${tour + 1} ensuite`, duree: repos, bloc: titreCourt, info: `Fin du tour ${tour}/${tours}` });
          });
        }
      } else if (t === "cardio") {
        const it = b.items[0];
        const ex = (window.EXERCICES || []).find((x) => x.id === it.id);
        const total = (b.minutes || parseInt(b.titre.match(/(\d+)\s*min/)?.[1] || 20)) * 60;
        if (ex?.sequence) {
          let reste = total, k = 0;
          const n = Math.ceil(total / 60);
          while (reste > 0) {
            const [nom, sec, geste] = ex.sequence[k % ex.sequence.length];
            const d = Math.min(sec, reste); reste -= d;
            ajout({ phase: "travail", id: geste, nom, detail: ex.nom, consigne: "Essoufflement 5-6/10 : on peut parler, pas chanter.", duree: d, bloc: titreCourt, info: `Mouvement ${k + 1}/${n}` });
            k++;
          }
        } else if (b.fractionne) {
          let reste = total, n = 1;
          const nbCycles = Math.ceil(total / (R.fractionneTravail + R.fractionneRecup));
          while (reste > 0) {
            const a = Math.min(R.fractionneTravail, reste); reste -= a;
            ajout({ phase: "travail", id: it.id, nom: it.nom + " — plus vite", detail: "Essoufflement 7/10", consigne: it.consigne, duree: a, bloc: titreCourt, info: `Cycle ${n}/${nbCycles}` });
            if (reste <= 0) break;
            const c = Math.min(R.fractionneRecup, reste); reste -= c;
            ajout({ phase: "repos", id: it.id, nom: it.nom + " — allure calme", detail: "Essoufflement 5/10", duree: c, bloc: titreCourt, info: `Cycle ${n}/${nbCycles}`, actif: true });
            n++;
          }
        } else {
          ajout({ phase: "travail", id: it.id, nom: it.nom, detail: it.detail, consigne: it.consigne, duree: total, bloc: titreCourt, info: "Intensité modérée", long: true });
        }
      } else {
        b.items.forEach((it, ie) => ajout({ phase: "travail", id: it.id, nom: it.nom, detail: it.detail, consigne: it.consigne, duree: it.duree || (t === "echauffement" ? 100 : 30), bloc: titreCourt, info: `${ie + 1}/${b.items.length}` }));
      }

      if (ib < blocs.length - 1) {
        const suivant = blocs[ib + 1];
        ajout({ phase: "repos", nom: "Changement de bloc", detail: "Ensuite : " + suivant.titre.split(" — ")[0], duree: R.reposBlocs, bloc: titreCourt, info: "" });
      }
    });
    return etapes;
  }

  function etapesIntervalles({ travail, repos, tours, prepa = R.preparation, nom = "Effort" }) {
    const e = [{ phase: "prepa", nom: "Prépare-toi", detail: "", duree: prepa, bloc: "Intervalles" }];
    for (let i = 1; i <= tours; i++) {
      e.push({ phase: "travail", nom, detail: "", duree: travail, bloc: "Intervalles", info: `Tour ${i}/${tours}` });
      if (repos > 0 && i < tours) e.push({ phase: "repos", nom: "Repos", detail: "", duree: repos, bloc: "Intervalles", info: `Tour ${i}/${tours}` });
    }
    return e;
  }

  // ------------------------------------------------------------------
  //  MOTEUR : la position dans la séance = la position dans la piste audio
  // ------------------------------------------------------------------
  class Minuteur {
    constructor(etapes, infos = {}, position = 0) {
      this.etapes = etapes; this.infos = infos;
      this.debuts = []; let t = 0;
      etapes.forEach((e) => { this.debuts.push(t); t += e.duree; });
      this.total = t;
      this.pos0 = position; this.t0 = 0; this.enPause = true;
      this.audio = null; this.iAnnonce = -1; this.timer = null; this.verrou = null; this.vue = null;
    }
    // --- position courante (secondes depuis le début de la séance)
    get position() {
      if (this.enPause) return this.pos0;
      if (this.audio && !this.audioEnPanne && this.seekEnAttente == null) return Math.min(this.audio.currentTime, this.total);
      return Math.min(this.total, this.pos0 + maintenant() - this.t0);
    }
    chercher(p) {
      this.pos0 = p; this.t0 = maintenant();
      if (!this.audio) return;
      if (this.audio.readyState >= 1) { try { this.audio.currentTime = p; this.seekEnAttente = null; } catch (e) { this.seekEnAttente = p; } }
      else this.seekEnAttente = p;
    }
    get i() { const p = this.position; let k = 0; while (k < this.debuts.length - 1 && this.debuts[k + 1] <= p) k++; return k; }
    get etape() { return this.etapes[this.i]; }
    get prochaine() { return this.etapes[this.i + 1]; }
    get restantEtape() { const i = this.i; return Math.max(0, this.debuts[i] + this.etapes[i].duree - this.position); }
    get dureeTotale() { return this.total; }
    get tempsTotal() { return this.position; }

    preparerAudio() {
      if (this.audio) return;
      this.audio = new Audio(fabriquerPiste(this.etapes));
      this.audio.preload = "auto";
      this.appliquerVolume();
      this.audio.addEventListener("ended", () => this.terminer());
      this.audio.addEventListener("loadedmetadata", () => {
        if (this.seekEnAttente != null) { try { this.audio.currentTime = this.seekEnAttente; } catch (e) {} this.seekEnAttente = null; }
      });
      // si le système coupe la lecture (appel, voix…), on relance
      this.audio.addEventListener("pause", () => { if (!this.enPause && !this.fini) setTimeout(() => this.audio?.play().catch(() => {}), 300); });
      this.mediaSession();
    }
    appliquerVolume() { if (this.audio) this.audio.muted = !Sons.actif; }

    demarrer() {
      if (!this.enPause) return;
      this.preparerAudio();                     // doit se faire sur un appui (exigence iPhone)
      this.chercher(this.pos0);
      this.enPause = false;
      this.audio.play().then(() => { this.audioEnPanne = false; }).catch(() => { this.audioEnPanne = true; this.pos0 = this.position; this.t0 = maintenant(); });
      this.demarrerTicks(); this.garderEcran(); this.sauver(); this.maj();
    }
    pause() {
      if (this.enPause) return;
      this.pos0 = this.position; this.enPause = true;
      this.audio?.pause();
      clearInterval(this.timer); this.timer = null;
      this.libererEcran(); this.sauver(); this.maj();
    }
    basculer() { this.enPause ? this.demarrer() : this.pause(); }
    aller(n) {
      if (n < 0) n = 0;
      if (n >= this.etapes.length) return this.terminer();
      this.chercher(this.debuts[n] + 0.05);
      this.iAnnonce = -1; this.sauver(); this.tick();
    }
    suivant() { this.aller(this.i + 1); }
    precedent() { const i = this.i; this.aller(this.position - this.debuts[i] > 3 ? i : i - 1); }

    demarrerTicks() {
      clearInterval(this.timer);
      this.timer = setInterval(() => this.tick(), 1000); // 1 fois par seconde : économe en batterie
      this.tick();
    }
    tick() {
      if (this.fini) return;
      if (this.position >= this.total - 0.05 && !this.enPause) return this.terminer();
      const i = this.i;
      if (i !== this.iAnnonce) {             // nouvelle étape : annonce vocale + infos écran verrouillé
        if (this.iAnnonce !== -1 || this.position < 1) this.annoncer();
        this.iAnnonce = i; this.sauver(); this.mediaSession();
      }
      const e = this.etape;
      if (e.duree >= 120 && R.annonceMinutes) {
        const ecoule = Math.floor((this.position - this.debuts[i]) / 60);
        const restMin = Math.round(this.restantEtape / 60);
        if (ecoule > 0 && ecoule % R.annonceMinutes === 0 && ecoule !== this.derniereAnnonce && restMin > 0) {
          this.derniereAnnonce = ecoule; Sons.parler(`Encore ${restMin} minute${restMin > 1 ? "s" : ""}`);
        }
      }
      if (!document.hidden) this.maj();      // pas de calcul d'affichage écran éteint
    }
    maj() { this.vue?.(this); window.Chrono.majBarre?.(this); }

    annoncer() {
      const e = this.etape, n = this.prochaine;
      if (e.phase === "travail") Sons.parler(e.nom + (e.detail && e.reps ? ", " + e.detail : ""));
      else if (e.phase === "repos") Sons.parler(`${e.nom}, ${Math.round(e.duree)} secondes.` + (n ? " Ensuite : " + n.nom : ""));
      else Sons.parler("Prépare-toi." + (n ? " On commence par : " + n.nom : ""));
    }
    mediaSession() {
      // titre et boutons sur l'écran verrouillé
      if (!("mediaSession" in navigator)) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: this.etape?.nom || "Séance", artist: "Bascule — " + (this.infos.titre || "Chrono"), album: this.etape?.info || "" });
        navigator.mediaSession.setActionHandler("play", () => this.demarrer());
        navigator.mediaSession.setActionHandler("pause", () => this.pause());
        navigator.mediaSession.setActionHandler("nexttrack", () => this.suivant());
        navigator.mediaSession.setActionHandler("previoustrack", () => this.precedent());
      } catch (e) {}
    }

    sauver() {
      try { localStorage.setItem(CLE, JSON.stringify({ etapes: this.etapes, infos: this.infos, pos: this.position, enPause: this.enPause, quand: maintenant() })); } catch (e) {}
    }
    static restaurer() {
      try {
        const d = JSON.parse(localStorage.getItem(CLE) || "null");
        if (!d) return null;
        // L'appli a été fermée : on reprend là où la séance en serait, en pause
        // (un appui sur Lecture relance le son, l'iPhone l'exige).
        const pos = d.enPause ? d.pos : d.pos + (maintenant() - d.quand);
        const total = d.etapes.reduce((t, e) => t + e.duree, 0);
        if (pos >= total) { localStorage.removeItem(CLE); return null; }
        const m = new Minuteur(d.etapes, d.infos, pos);
        m.iAnnonce = m.i; m.repris = !d.enPause;
        return m;
      } catch (e) { localStorage.removeItem(CLE); return null; }
    }

    arreter() {
      this.fini = true;
      clearInterval(this.timer); this.timer = null; this.enPause = true;
      if (this.audio) { this.audio.pause(); URL.revokeObjectURL(this.audio.src); this.audio = null; }
      this.libererEcran();
      window.speechSynthesis?.cancel();
      localStorage.removeItem(CLE);
      if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
      if (window.Chrono.actif === this) window.Chrono.actif = null;
      window.Chrono.majBarre?.(null);
    }
    terminer() {
      if (this.fini) return;
      const total = this.position;
      const audio = this.audio; this.audio = null;           // laisse finir la mélodie de fin
      this.arreter();
      setTimeout(() => audio?.pause(), 2500);
      Sons.parler("Séance terminée.");
      window.Chrono.surFin?.(this, total);
    }

    async garderEcran() {
      // facultatif (réglage "Écran allumé") : consomme de la batterie
      if (!Sons.ecran || this.enPause) return this.libererEcran();
      try { if ("wakeLock" in navigator && !this.verrou) this.verrou = await navigator.wakeLock.request("screen"); } catch (e) {}
    }
    libererEcran() { this.verrou?.release?.().catch(() => {}); this.verrou = null; }
  }

  document.addEventListener("visibilitychange", () => {
    const m = window.Chrono.actif;
    if (!m || m.enPause) return;
    if (document.visibilityState === "visible") { m.verrou = null; m.garderEcran(); m.tick(); }
  });

  const format = (s) => { s = Math.max(0, Math.ceil(s)); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, "0")}`; };

  window.Chrono = { R, Sons, construireEtapes, etapesIntervalles, Minuteur, format, typeBloc, fabriquerPiste, actif: null, surFin: null, majBarre: null };
  window.Chrono.actif = Minuteur.restaurer();
})();

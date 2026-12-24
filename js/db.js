// =====================================================================
//  ACCÈS AUX DONNÉES
//  - Mode Supabase : comptes + données en ligne (partage possible)
//  - Mode démo     : tout reste dans ce navigateur (localStorage)
//  Tu n'as normalement pas besoin de modifier ce fichier.
// =====================================================================

(function () {
  const C = window.APP_CONFIG;
  const modeDemo = !C.SUPABASE_URL || !C.SUPABASE_ANON_KEY;
  // pas du jour = pas envoyés par la montre (pas_montre) + pas ajoutés à la main
  const totalPas = (x) => {
    const montre = x.pas == null ? null : Number(x.pas), ajoutes = Number(x.pas_ajoutes || 0);
    return { ...x, pas_montre: montre, pas_ajoutes: ajoutes, pas: montre == null && !ajoutes ? null : (montre || 0) + ajoutes };
  };

  // ------------------------------------------------------------------
  //  MODE SUPABASE
  // ------------------------------------------------------------------
  function creerSupabase() {
    const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
    let user = null;
    const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    // colonne « unite » (ml pour les liquides) : si installation.sql n'a pas encore été relancé,
    // on enregistre sans elle plutôt que de bloquer l'ajout
    async function sansUnite(envoi, x) {
      const r = await envoi(x);
      if (r.error && /unite/.test(r.error.message || "") && "unite" in x) { const { unite, ...y } = x; return ok(await envoi(y)); }
      return ok(r);
    }

    return {
      modeDemo: false,
      // mannequin 3D des gestes (Mixamo) : bucket privé, lisible seulement une fois connecté
      async gestes3d() {
        const { data, error } = await sb.storage.from("gestes").download("gestes-v1.glb");
        if (error) throw new Error(error.message);
        return await data.arrayBuffer();
      },
      async utilisateur() {
        const { data } = await sb.auth.getSession();
        user = data.session?.user || null;
        return user;
      },
      async connexion(email, mdp) {
        const d = ok(await sb.auth.signInWithPassword({ email, password: mdp }));
        user = d.user; return user;
      },
      async inscription(email, mdp, infos = {}) {
        const d = ok(await sb.auth.signUp({ email, password: mdp, options: { data: infos } }));
        if (!d.session) throw new Error("Compte créé : confirme ton adresse via l'e-mail reçu, puis connecte-toi.");
        user = d.user; return user;
      },
      async deconnexion() { await sb.auth.signOut(); user = null; },
      async motDePasseOublie(email) {
        ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] }));
      },
      async changerMotDePasse(mdp) { ok(await sb.auth.updateUser({ password: mdp })); },
      surChangementAuth(cb) { sb.auth.onAuthStateChange((evt) => cb(evt)); },

      async lireProfil() {
        const d = ok(await sb.from("profils").select("*").eq("id", user.id).maybeSingle());
        return d;
      },
      async enregistrerProfil(p) {
        // profil existant : simple mise à jour des champs envoyés (une page du profil n'envoie que les siens)
        const { data: existe } = await sb.from("profils").select("id").eq("id", user.id).maybeSingle();
        if (existe) return ok(await sb.from("profils").update(p).eq("id", user.id).select().single());
        return ok(await sb.from("profils").insert({ ...p, id: user.id }).select().single());
      },
      async listerPesees() {
        return ok(await sb.from("pesees").select("*").eq("user_id", user.id).order("date"));
      },
      async ajouterPesee(p) {
        return ok(await sb.from("pesees").upsert({ ...p, user_id: user.id }, { onConflict: "user_id,date" }).select().single());
      },
      async supprimerPesee(id) { ok(await sb.from("pesees").delete().eq("id", id)); },
      async listerSeances() {
        return ok(await sb.from("seances").select("*").eq("user_id", user.id).order("date"));
      },
      // --- Repas, favoris, activités libres
      async journal(date) {
        const [e, a] = await Promise.all([
          sb.from("repas_entrees").select("*").eq("user_id", user.id).eq("date", date).order("created_at"),
          sb.from("activites").select("*").eq("user_id", user.id).eq("date", date).order("created_at"),
        ]);
        return { entrees: ok(e), activites: ok(a) };
      },
      async ajouterEntree(x) { return sansUnite((y) => sb.from("repas_entrees").insert({ ...y, user_id: user.id }).select().single(), x); },
      // --- Menus de la semaine (une ligne par semaine, repérée par son lundi)
      async lireMenu(lundi) { const d = ok(await sb.from("menus_semaine").select("contenu").eq("user_id", user.id).eq("lundi", lundi).maybeSingle()); return d?.contenu || null; },
      async enregistrerMenu(lundi, contenu) { ok(await sb.from("menus_semaine").upsert({ user_id: user.id, lundi, contenu, maj: new Date().toISOString() }, { onConflict: "user_id,lundi" })); },
      // --- Tickets de caisse (dépenses de courses)
      async listerTickets(depuis) { return ok(await sb.from("tickets").select("id,date,magasin,total").eq("user_id", user.id).gte("date", depuis).order("date").order("created_at")); },
      async ajouterTicket(t) { return ok(await sb.from("tickets").insert({ ...t, user_id: user.id }).select("id,date,magasin,total").single()); },
      async supprimerTicket(id) { ok(await sb.from("tickets").delete().eq("id", id)); },
      async supprimerEntree(id) { ok(await sb.from("repas_entrees").delete().eq("id", id)); },
      async modifierEntree(id, champs) { ok(await sb.from("repas_entrees").update(champs).eq("id", id).eq("user_id", user.id)); },
      async repasPeriode(depuis) { return ok(await sb.from("repas_entrees").select("date,repas,kcal").eq("user_id", user.id).gte("date", depuis)); },
      async entreesPeriode(depuis) { return ok(await sb.from("repas_entrees").select("*").eq("user_id", user.id).gte("date", depuis).order("created_at")); },
      async entreesRecentes() {
        return ok(await sb.from("repas_entrees").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(150));
      },
      // --- Plats maison (cuisinés pour plusieurs repas)
      async listerPlats() { return ok(await sb.from("plats_maison").select("*").eq("user_id", user.id).order("updated_at", { ascending: false })); },
      async enregistrerPlat(p) {
        const x = { ...p, updated_at: new Date().toISOString() };
        if (p.id) return ok(await sb.from("plats_maison").update(x).eq("id", p.id).eq("user_id", user.id).select().single());
        delete x.id;
        return ok(await sb.from("plats_maison").insert({ ...x, user_id: user.id }).select().single());
      },
      async supprimerPlat(id) { ok(await sb.from("plats_maison").delete().eq("id", id).eq("user_id", user.id)); },
      async listerFavoris() { return ok(await sb.from("aliments_favoris").select("*").eq("user_id", user.id).order("nom")); },
      async ajouterFavori(f) { return sansUnite((y) => sb.from("aliments_favoris").upsert({ ...y, user_id: user.id }, { onConflict: "user_id,cle" }).select().single(), f); },
      async supprimerFavori(cle) { ok(await sb.from("aliments_favoris").delete().eq("user_id", user.id).eq("cle", cle)); },
      async listerSante(depuis) { return ok(await sb.from("sante_jour").select("*").eq("user_id", user.id).gte("date", depuis).order("date")).map(totalPas); },
      // Pas ajoutés à la main : colonne à part, que les envois de la montre n'écrasent pas
      async ajouterPas(date, n) {
        try {
          const r = ok(await sb.from("sante_jour").select("pas_ajoutes").eq("user_id", user.id).eq("date", date).maybeSingle());
          const v = Math.max(0, Number(r?.pas_ajoutes || 0) + n);
          ok(await sb.from("sante_jour").upsert({ user_id: user.id, date, pas_ajoutes: v }, { onConflict: "user_id,date" }));
          return v;
        } catch (e) {
          if (/pas_ajoutes/.test(e.message)) throw new Error("Relance supabase/installation.sql dans Supabase (SQL Editor) pour pouvoir ajouter des pas.");
          throw e;
        }
      },
      // Eau bue (ml) : colonne à part, jamais écrite par la montre
      async ajouterEau(date, ml) {
        try {
          const r = ok(await sb.from("sante_jour").select("eau_ml").eq("user_id", user.id).eq("date", date).maybeSingle());
          const v = Math.max(0, Number(r?.eau_ml || 0) + ml);
          ok(await sb.from("sante_jour").upsert({ user_id: user.id, date, eau_ml: v }, { onConflict: "user_id,date" }));
          return v;
        } catch (e) {
          if (/eau_ml/.test(e.message)) throw new Error("Relance supabase/installation.sql dans Supabase (SQL Editor) pour pouvoir noter l'eau.");
          throw e;
        }
      },
      async listerActivites(depuis) { return ok(await sb.from("activites").select("*").eq("user_id", user.id).gte("date", depuis).order("date")); },
      async ajouterActivite(x) { return ok(await sb.from("activites").insert({ ...x, user_id: user.id }).select().single()); },
      async supprimerActivite(id) { ok(await sb.from("activites").delete().eq("id", id)); },
      // --- Garmin Connect (fonction « garmin » : connexion, synchro)
      async garmin(action, corps = {}) {
        const { data } = await sb.auth.getSession();
        const r = await fetch(`${C.SUPABASE_URL}/functions/v1/garmin`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: C.SUPABASE_ANON_KEY, Authorization: `Bearer ${data.session?.access_token || ""}` },
          body: JSON.stringify({ ...corps, action }),
        }).catch(() => null);
        if (!r) throw new Error("Pas de réseau : réessaie quand tu es connecté.");
        if (r.status === 404) throw new Error("La fonction « garmin » n'est pas installée dans Supabase.");
        const d = await r.json().catch(() => null);
        if (!d) throw new Error(`La fonction « garmin » ne répond pas (HTTP ${r.status}).`);
        if (!d.ok) throw new Error(d.message || "Échec de la synchronisation Garmin.");
        return d;
      },
      // --- Notifications
      async clePush() {
        const r = await fetch(`${C.SUPABASE_URL}/functions/v1/rappels?action=cle`, { headers: { apikey: C.SUPABASE_ANON_KEY } });
        if (!r.ok) throw new Error("La fonction « rappels » ne répond pas (est-elle déployée ?)");
        return (await r.json()).cle;
      },
      async enregistrerAbonnement(abo, appareil) {
        const k = abo.keys || {};
        ok(await sb.from("abonnements_push").upsert({ endpoint: abo.endpoint, p256dh: k.p256dh, auth: k.auth, appareil, user_id: user.id }, { onConflict: "endpoint" }));
      },
      async listerAbonnements() {
        return ok(await sb.from("abonnements_push").select("id, endpoint, appareil, created_at").eq("user_id", user.id).order("created_at", { ascending: false }));
      },
      async supprimerAbonnement(id) { ok(await sb.from("abonnements_push").delete().eq("id", id).eq("user_id", user.id)); },
      async supprimerAbonnementEndpoint(endpoint) { ok(await sb.from("abonnements_push").delete().eq("endpoint", endpoint).eq("user_id", user.id)); },
      async compterAbonnements() {
        const { count } = await sb.from("abonnements_push").select("id", { count: "exact", head: true }).eq("user_id", user.id);
        return count || 0;
      },
      async notificationTest() {
        const { data, error } = await sb.functions.invoke("rappels", { body: { action: "test" } });
        if (error) {
          let detail = error.message;
          try { detail = (await error.context.json()).erreur || detail; } catch (e) {}
          throw new Error(detail);
        }
        return data;
      },
      async enregistrerSeance(s) {
        return ok(await sb.from("seances").upsert({ ...s, user_id: user.id }, { onConflict: "user_id,date" }).select().single());
      },
    };
  }

  // ------------------------------------------------------------------
  //  MODE DÉMO (localStorage)
  // ------------------------------------------------------------------
  function creerDemo() {
    const K = "bascule_demo";
    // Ancien nom (avant le renommage en Bascule) : on récupère les données de démo une seule fois
    for (const suffixe of ["", "_session"]) {
      const ancien = localStorage.getItem("maforme_demo" + suffixe);
      if (ancien !== null && localStorage.getItem(K + suffixe) === null) localStorage.setItem(K + suffixe, ancien);
      localStorage.removeItem("maforme_demo" + suffixe);
    }
    const lire = () => JSON.parse(localStorage.getItem(K) || '{"comptes":{},"donnees":{}}');
    const ecrire = (x) => localStorage.setItem(K, JSON.stringify(x));
    const sessionKey = K + "_session";
    let user = null;
    async function hash(t) {
      if (window.crypto?.subtle) {
        const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
        return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
      }
      return btoa(unescape(encodeURIComponent(t)));
    }
    const donnees = () => { const db = lire(); db.donnees[user.id] ||= { profil: null, pesees: [], seances: [] }; return db; };
    const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

    return {
      modeDemo: true,
      async utilisateur() {
        const email = localStorage.getItem(sessionKey);
        user = email ? { id: email, email } : null;
        return user;
      },
      async connexion(email, mdp) {
        email = email.trim().toLowerCase();
        const db = lire();
        if (!db.comptes[email] || db.comptes[email] !== (await hash(mdp))) throw new Error("Identifiant ou mot de passe incorrect.");
        localStorage.setItem(sessionKey, email);
        user = { id: email, email }; return user;
      },
      async inscription(email, mdp) {
        email = email.trim().toLowerCase();
        const db = lire();
        if (db.comptes[email]) throw new Error("Ce compte existe déjà.");
        db.comptes[email] = await hash(mdp); ecrire(db);
        localStorage.setItem(sessionKey, email);
        user = { id: email, email }; return user;
      },
      async deconnexion() { localStorage.removeItem(sessionKey); user = null; },
      async motDePasseOublie() { throw new Error("Indisponible en mode démo."); },
      async changerMotDePasse(mdp) { const db = lire(); db.comptes[user.id] = await hash(mdp); ecrire(db); },
      surChangementAuth() {},

      async lireProfil() { return donnees().donnees[user.id].profil; },
      async enregistrerProfil(p) { const db = donnees(); db.donnees[user.id].profil = { ...db.donnees[user.id].profil, ...p, id: user.id }; ecrire(db); return db.donnees[user.id].profil; },
      async listerPesees() { return donnees().donnees[user.id].pesees.slice().sort((a, b) => a.date.localeCompare(b.date)); },
      async ajouterPesee(p) {
        const db = donnees(); const l = db.donnees[user.id].pesees;
        const i = l.findIndex((x) => x.date === p.date);
        const e = { ...(i >= 0 ? l[i] : { id: uid() }), ...p };
        if (i >= 0) l[i] = e; else l.push(e);
        ecrire(db); return e;
      },
      async supprimerPesee(id) { const db = donnees(); db.donnees[user.id].pesees = db.donnees[user.id].pesees.filter((x) => x.id !== id); ecrire(db); },
      async listerSeances() { return donnees().donnees[user.id].seances.slice().sort((a, b) => a.date.localeCompare(b.date)); },
      async journal(date) {
        const d = donnees().donnees[user.id];
        return { entrees: (d.repas || []).filter((x) => x.date === date), activites: (d.activites || []).filter((x) => x.date === date) };
      },
      async lireMenu(lundi) { return (donnees().donnees[user.id].menus || {})[lundi] || null; },
      async enregistrerMenu(lundi, contenu) { const db = donnees(); const d = db.donnees[user.id]; d.menus ||= {}; d.menus[lundi] = contenu; ecrire(db); },
      async listerTickets(depuis) { return (donnees().donnees[user.id].tickets || []).filter((t) => t.date >= depuis).sort((a, b) => a.date.localeCompare(b.date)); },
      async ajouterTicket(t) { const db = donnees(); const d = db.donnees[user.id]; d.tickets ||= []; const e = { ...t, id: uid(), created_at: new Date().toISOString() }; d.tickets.push(e); ecrire(db); return e; },
      async supprimerTicket(id) { const db = donnees(); const d = db.donnees[user.id]; d.tickets = (d.tickets || []).filter((t) => t.id !== id); ecrire(db); },
      async ajouterEntree(x) { const db = donnees(); const d = db.donnees[user.id]; d.repas ||= []; const e = { ...x, id: uid(), created_at: new Date().toISOString() }; d.repas.push(e); ecrire(db); return e; },
      async supprimerEntree(id) { const db = donnees(); const d = db.donnees[user.id]; d.repas = (d.repas || []).filter((x) => x.id !== id); ecrire(db); },
      async modifierEntree(id, champs) { const db = donnees(); const d = db.donnees[user.id]; const e = (d.repas || []).find((x) => x.id === id); if (e) Object.assign(e, champs); ecrire(db); },
      async repasPeriode(depuis) { return (donnees().donnees[user.id].repas || []).filter((x) => x.date >= depuis); },
      async entreesPeriode(depuis) { return (donnees().donnees[user.id].repas || []).filter((x) => x.date >= depuis); },
      async entreesRecentes() { return (donnees().donnees[user.id].repas || []).slice().reverse().slice(0, 150); },
      async listerPlats() { return (donnees().donnees[user.id].plats || []).slice().sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))); },
      async enregistrerPlat(p) {
        const db = donnees(); const d = db.donnees[user.id]; d.plats ||= [];
        const x = { ...p, id: p.id || uid(), updated_at: new Date().toISOString() };
        d.plats = d.plats.filter((y) => y.id !== x.id); d.plats.push(x); ecrire(db); return x;
      },
      async supprimerPlat(id) { const db = donnees(); const d = db.donnees[user.id]; d.plats = (d.plats || []).filter((x) => x.id !== id); ecrire(db); },
      async listerFavoris() { return (donnees().donnees[user.id].favoris || []).slice().sort((a, b) => a.nom.localeCompare(b.nom)); },
      async ajouterFavori(f) { const db = donnees(); const d = db.donnees[user.id]; d.favoris = (d.favoris || []).filter((x) => x.cle !== f.cle); d.favoris.push({ ...f, id: uid() }); ecrire(db); return f; },
      async supprimerFavori(cle) { const db = donnees(); const d = db.donnees[user.id]; d.favoris = (d.favoris || []).filter((x) => x.cle !== cle); ecrire(db); },
      async listerSante(depuis) { return (donnees().donnees[user.id].sante || []).filter((x) => x.date >= depuis).map(totalPas); },
      async ajouterPas(date, n) {
        const db = donnees(); const d = db.donnees[user.id]; d.sante ||= [];
        let r = d.sante.find((x) => x.date === date);
        if (!r) { r = { date, pas: null }; d.sante.push(r); d.sante.sort((a, b) => a.date.localeCompare(b.date)); }
        r.pas_ajoutes = Math.max(0, Number(r.pas_ajoutes || 0) + n); ecrire(db); return r.pas_ajoutes;
      },
      async ajouterEau(date, ml) {
        const db = donnees(); const d = db.donnees[user.id]; d.sante ||= [];
        let r = d.sante.find((x) => x.date === date);
        if (!r) { r = { date, pas: null }; d.sante.push(r); d.sante.sort((a, b) => a.date.localeCompare(b.date)); }
        r.eau_ml = Math.max(0, Number(r.eau_ml || 0) + ml); ecrire(db); return r.eau_ml;
      },
      async listerActivites(depuis) { return (donnees().donnees[user.id].activites || []).filter((x) => x.date >= depuis); },
      async ajouterActivite(x) { const db = donnees(); const d = db.donnees[user.id]; d.activites ||= []; const e = { ...x, id: uid(), created_at: new Date().toISOString() }; d.activites.push(e); ecrire(db); return e; },
      async supprimerActivite(id) { const db = donnees(); const d = db.donnees[user.id]; d.activites = (d.activites || []).filter((x) => x.id !== id); ecrire(db); },
      async garmin() { throw new Error("Garmin Connect n'est pas disponible en mode démo."); },
      async clePush() { throw new Error("Notifications indisponibles en mode démo."); },
      async enregistrerAbonnement() {},
      async compterAbonnements() { return 0; },
      async listerAbonnements() { return []; },
      async supprimerAbonnement() {},
      async supprimerAbonnementEndpoint() {},
      async notificationTest() { throw new Error("Indisponible en mode démo."); },
      async enregistrerSeance(s) {
        const db = donnees(); const l = db.donnees[user.id].seances;
        const i = l.findIndex((x) => x.date === s.date);
        const e = { ...(i >= 0 ? l[i] : { id: uid() }), ...s };
        if (i >= 0) l[i] = e; else l.push(e);
        ecrire(db); return e;
      },
    };
  }

  window.DB = modeDemo ? creerDemo() : creerSupabase();
})();

// =====================================================================
//  GARMIN CONNECT : relier son compte, « Synchroniser maintenant »
//  (la synchro automatique de 23 h 59 se fait côté Supabase)
//  Le mot de passe Garmin part une seule fois vers la fonction « garmin »
//  et n'est jamais enregistré : seuls des jetons d'accès sont gardés,
//  dans une table que l'appli ne peut pas lire.
// =====================================================================
(function () {
  const A = () => window.AppAPI;
  const relie = (p) => !!p?.garmin_relie;
  let enCours = false;

  const quand = (iso) => {
    if (!iso) return "jamais";
    const d = new Date(iso);
    return d.toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(":", " h ");
  };

  // Détails d'une activité venue de Garmin (distance, cardio, heure)
  function details(a) {
    if (a.source !== "garmin" || a.type === "montre") return "";
    const km = Number(a.distance_m) > 0 ? (Number(a.distance_m) / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " km" : null;
    return [a.heure ? "à " + a.heure.replace(":", " h ") : null, km, a.fc_moy ? `FC moy. ${a.fc_moy}` : null, Number(a.kcal) > 0 ? `${a.kcal} kcal montre` : null].filter(Boolean).join(" · ");
  }

  async function rechargerProfil() {
    const { etat, DB } = A();
    try { etat.profil = (await DB.lireProfil()) || etat.profil; } catch (e) { /* on garde l'ancien */ }
  }

  // « Synchroniser maintenant » (bouton de la page Garmin, du + et de Bouger)
  async function synchroniser(bouton) {
    const { DB, toast, rafraichirActivites, router } = A();
    if (enCours) return;
    enCours = true;
    const texte = bouton?.innerHTML;
    if (bouton) { bouton.setAttribute("aria-busy", "true"); bouton.classList.add("desactive"); bouton.innerHTML = `${I("refresh", 18)} Synchronisation…`; }
    try {
      const r = await DB.garmin("synchroniser", { jours: 7 });
      toast(r.message, 4000);
    } catch (e) {
      toast(e.message, 6000);
    } finally {
      enCours = false;
      await rechargerProfil();
      await rafraichirActivites().catch(() => {});
      if (bouton && bouton.isConnected) { bouton.removeAttribute("aria-busy"); bouton.classList.remove("desactive"); bouton.innerHTML = texte; }
      router();
    }
  }

  // Tout lien/bouton [data-synchro] : Garmin si relié, sinon le raccourci iPhone (lien normal)
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-synchro]");
    if (!b || !relie(A()?.etat?.profil)) return;
    e.preventDefault();
    synchroniser(b);
  });

  // ---------------- Profil › Garmin Connect ----------------
  function page(p, sct) {
    const { ecran, $, esc, etat, DB, toast } = A();
    const dispo = DB.modeDemo || "garmin_relie" in p;
    const acts = (etat.activites || []).filter((a) => a.source === "garmin" && a.type !== "montre").slice(-8).reverse();
    const entete = `<div class="ligne" style="margin:8px 0 4px"><a class="bouton petit secondaire retour-page" tabindex="-1" aria-hidden="true" href="#profil-appareils" style="flex:none">‹ Appareils</a><span></span></div>
      <h2 class="titre-ico">${I(sct.icone, 24)} ${sct.titre}</h2>`;
    if (!dispo) { ecran.innerHTML = entete + `<div class="alerte">Relance le script <b>supabase/installation.sql</b> dans Supabase pour activer Garmin.</div>`; return; }

    ecran.innerHTML = entete + (relie(p) ? `
      <div class="carte">
        <p style="margin-top:0">${I("circle-check", 18)} Ton compte Garmin est relié.</p>
        <p class="doux" style="margin:0">Dernière synchro : <b>${quand(p.garmin_synchro)}</b>${p.garmin_message ? `<br>${esc(p.garmin_message)}` : ""}</p>
        <button class="bouton" id="g-synchro" type="button" style="margin-top:12px">${I("refresh", 18)} Synchroniser maintenant</button>
        <p class="doux" style="margin-bottom:0">Synchro automatique chaque soir à <b>23 h 59</b>. Pense à ouvrir l'appli Garmin Connect de temps en temps pour que ta montre y envoie ses données.</p>
      </div>
      ${acts.length ? `<div class="carte"><h3 class="titre-ico">${I("run")} Dernières activités Garmin</h3>
        ${acts.map((a) => `<div class="entree"><div style="flex:1"><div>${esc(a.nom)}</div><div class="doux">${A().dateFr(a.date, { weekday: "short", day: "numeric", month: "short" })} · ${a.minutes} min${details(a) ? " · " + details(a) : ""}</div></div></div>`).join("")}
      </div>` : ""}
      <div class="carte">
        <h3 class="titre-ico">${I("inbox")} Ce qui est importé</h3>
        <ul class="guide">
          <li><b>Activités</b> (marche, course, vélo, muscu…) : durée, distance, calories, fréquence cardiaque. Elles comptent dans ton budget calories et ton endurance.</li>
          <li><b>Totaux du jour</b> : pas, calories actives, minutes intensives.</li>
        </ul>
        <p class="doux" style="margin-bottom:0"><b>Garmin l'emporte</b> sur le raccourci Santé : un jour déjà synchronisé par Garmin n'est plus modifié par Santé. Santé reste là en secours si Garmin ne répond pas. Tes pas ajoutés à la main s'ajoutent toujours.<br>
        Une muscu enregistrée sur la montre le jour où tu valides la séance du programme n'est pas comptée deux fois.</p>
      </div>
      <button class="lien" id="g-deconnecter" type="button">Déconnecter Garmin</button>` : `
      <div class="carte">
        <p style="margin-top:0">Relie ton compte <b>Garmin Connect</b> pour importer tes <b>activités</b> (avec leurs calories) et tes <b>totaux du jour</b>, avec un bouton « Synchroniser maintenant » et une synchro automatique chaque soir à 23 h 59.</p>
        <form id="g-form" autocomplete="on">
          <label>E-mail du compte Garmin</label>
          <input name="email" type="email" autocomplete="username" required inputmode="email">
          <label>Mot de passe Garmin</label>
          <input name="mdp" type="password" autocomplete="current-password" required>
          <label class="puce" style="margin-top:8px"><input type="checkbox" class="afficher-mdp"><span>Afficher le mot de passe</span></label>
          <button class="bouton" id="g-relier" style="margin-top:12px">${I("key", 18)} Relier mon compte Garmin</button>
        </form>
        <form id="g-code" hidden>
          <p id="g-code-texte"></p>
          <label>Code de vérification</label>
          <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required>
          <button class="bouton" style="margin-top:12px">Valider le code</button>
        </form>
      </div>
      <div class="info">${I("lock", 16)} Ton mot de passe sert une seule fois à te connecter : il n'est <b>jamais enregistré</b>. Bascule garde seulement un accès (comme l'appli Garmin Connect), dans une zone protégée que personne ne peut lire depuis l'appli. Tu peux le retirer à tout moment.</div>
      <p class="doux" style="margin:8px 4px">Garmin ne propose pas d'accès officiel aux particuliers : Bascule se connecte comme l'appli Garmin Connect. Si Garmin change son fonctionnement, la synchro peut s'arrêter un temps ; le raccourci Santé reste alors en secours.</p>`);

    const occupe = (btn, oui, txt) => { btn.disabled = oui; if (txt) btn.innerHTML = txt; };
    const fini = async (r) => {
      toast(r.message, 5000);
      await rechargerProfil();
      await A().rafraichirActivites().catch(() => {});
      page(A().etat.profil, sct);
    };

    $("#g-form") && ($("#g-form").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target), btn = $("#g-relier"), txt = btn.innerHTML;
      occupe(btn, true, `${I("refresh", 18)} Connexion à Garmin… (jusqu'à 1 min)`);
      try {
        const r = await DB.garmin("connecter", { email: f.get("email").trim(), mdp: f.get("mdp") });
        if (r.mfa) {
          e.target.hidden = true;
          $("#g-code").hidden = false;
          $("#g-code-texte").textContent = r.message + " Recopie-le ici (il expire au bout de quelques minutes).";
          $("#g-code [name=code]").focus();
          return;
        }
        await fini(r);
      } catch (err) { toast(err.message, 7000); occupe(btn, false, txt); }
    });
    $("#g-code") && ($("#g-code").onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button"), txt = btn.innerHTML;
      occupe(btn, true, "Vérification…");
      try { await fini(await DB.garmin("code", { code: new FormData(e.target).get("code") })); }
      catch (err) { toast(err.message, 7000); occupe(btn, false, txt); }
    });
    $("#g-synchro") && ($("#g-synchro").onclick = (e) => synchroniser(e.currentTarget));
    $("#g-deconnecter") && ($("#g-deconnecter").onclick = async () => {
      if (!confirm("Déconnecter Garmin ? Les données déjà importées sont gardées.")) return;
      try { await fini(await DB.garmin("deconnecter")); } catch (err) { toast(err.message, 6000); }
    });
  }

  window.Garmin = { relie, page, synchroniser, details };
})();

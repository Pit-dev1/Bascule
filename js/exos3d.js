// =====================================================================
//  EXERCICES EN 3D
//  Chargé à la demande par animations.js (module ES).
//  - Mouvements et corps : bibliothèque libre « TalktoFit 3D Exercises » (licence MIT),
//    fichiers dans data/gestes/ (seulement ceux dont Bascule a besoin).
//  - Mannequin neutre gris, muscles qui travaillent en corail.
//  - Un seul moteur WebGL pour toute la page : chaque animation visible est
//    rendue puis recopiée dans son propre <canvas> (2D).
// =====================================================================
import * as THREE from "./vendor/three/three.module.min.js";
import { Library, Skin, paintMuscles, readClip } from "./vendor/exercices3d/lecteur.js";

const CORPS = 0xd3dae3, CORAIL = 0xff6b5a, FOV = 6, GARDES = 14;
const haut = new THREE.Vector3(0, 1, 0), va = new THREE.Vector3(), vb = new THREE.Vector3();

class Bibliotheque extends Library {
  async clip(id) {
    const r = await fetch(`${this.base}/clips/${id}.bin`);
    if (!r.ok) throw new Error(`${r.status} ${id}`);
    return readClip(await r.arrayBuffer());
  }
  // les corps sont rangés sur 16 bits (deux fois moins lourd) : on les déplie une fois
  rig(nom) {
    this.corps ||= new Map();
    if (!this.corps.has(nom)) {
      const p = super.rig(nom).then((a) => {
        const bind = Float32Array.from(a.array("bind16", Int16Array), (v) => v / 16383);
        return { header: a.header, array: (k, T) => a.array(k, T), floats: (k) => (k === "bind" ? bind : a.floats(k)) };
      });
      p.catch(() => this.corps.delete(nom));
      this.corps.set(nom, p);
    }
    return this.corps.get(nom);
  }
}

export function creer(base) {
  const biblio = new Bibliotheque(base);
  const moteur = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  moteur.setPixelRatio(1);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  const prets = new Map(), attente = new Map(), rates = new Map();

  function corpsMateriau() {
    const m = new THREE.MeshStandardMaterial({ color: CORPS, roughness: 0.62, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.uniforms.corail = { value: new THREE.Color(CORAIL) };
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float muscle;\nvarying float vMuscle;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMuscle = muscle;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vMuscle;\nuniform vec3 corail;")
        .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, corail, 0.85 * smoothstep(0.0, 1.0, clamp(vMuscle, 0.0, 1.0)));");
    };
    return m;
  }

  async function charger(id) {
    const clip = await biblio.clip(id), h = clip.header, pieces = h.pieces || [], rigides = h.rigid || [];
    const [os, mobile, fixe, ...machine] = await Promise.all([
      biblio.rig(h.rig), h.prop ? biblio.equipment(h.prop) : null, h.stationary ? biblio.equipment(h.stationary) : null,
      ...[...pieces.map((p) => p[0]), ...rigides].map((n) => biblio.equipment(n)),
    ]);
    const peau = new Skin(clip, os), scene = new THREE.Scene(), corps = new THREE.BufferGeometry(), n = peau.weld.length;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa7b8, 1.6));
    for (const [force, x, y, z] of [[2.2, -2.5, 5, 3.5], [0.9, 2, 2, -3], [0.4, 1, 0, 2]]) {
      const l = new THREE.DirectionalLight(0xffffff, force); l.position.set(x, y, z); scene.add(l);
    }
    for (const [nom, t] of [["position", 3], ["normal", 3], ["muscle", 1]]) corps.setAttribute(nom, new THREE.BufferAttribute(new Float32Array(n * t), t));
    corps.setIndex(new THREE.BufferAttribute(peau.indices, 1));
    const fig = new THREE.Mesh(corps, corpsMateriau()); fig.frustumCulled = false; scene.add(fig);

    if (fixe) scene.add(materiel(fixe));
    const tenus = [];
    if (mobile) {
      const m = materiel(mobile);
      (peau.propJoints.length ? peau.propJoints : [null]).forEach((j, i) => { const o = i ? m.clone() : m; tenus.push([j, o]); scene.add(o); });
    }
    const mobiles = [];
    for (const p of h.parts || []) { const m = forme(p); scene.add(m); if (p.length === 4) mobiles.push(m); else etirer(m, p, 4); }
    const meubles = machine.map((a, i) => { const m = materiel(a); if (i < pieces.length) poserA(m, pieces[i].slice(1), 0); scene.add(m); return m; });
    if (h.water) scene.add(eau(h.water));
    if (h.shadows && !h.water) scene.add(ombres(h.shadows));

    // la couleur des muscles se calcule une fois, sur la première pose
    const g = { id, h, peau, scene, corps, tenus, mobiles, rigides: meubles.slice(pieces.length), image: -1, vu: 0 };
    poser(g, 0);
    const force = paintMuscles(peau, (h.parts_muscles || []).map((x) => 0.8 * x)), a = corps.getAttribute("muscle");
    peau.weld.forEach((k, i) => a.setX(i, force[k]));
    return g;
  }

  function poser(g, image) {
    if (g.image === image) return;
    g.image = image;
    const { peau, corps } = g;
    peau.pose(image);
    const p = corps.getAttribute("position"), nn = corps.getAttribute("normal"), w = peau.weld;
    for (let i = 0; i < w.length; i++) {
      const k = 3 * w[i], j = 3 * i;
      p.array[j] = peau.points[k]; p.array[j + 1] = peau.points[k + 1]; p.array[j + 2] = peau.points[k + 2];
      nn.array[j] = peau.normals[k]; nn.array[j + 1] = peau.normals[k + 1]; nn.array[j + 2] = peau.normals[k + 2];
    }
    p.needsUpdate = nn.needsUpdate = true;
    for (const [j, o] of g.tenus) { if (j === null) o.position.copy(peau.bar); else peau.hold(j, o.position, o.quaternion); }
    g.mobiles.forEach((m, i) => etirer(m, peau.ends, 6 * i));
    g.rigides.forEach((m, i) => poserA(m, peau.places, 7 * i));
  }

  function liberer(g) {
    g.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); [o.material].flat().forEach((m) => { m.map?.dispose(); m.dispose(); }); });
  }

  // prêt → le geste ; sinon lance le chargement et rend null
  function geste(id) {
    const g = prets.get(id);
    if (g) return g;
    if (!attente.has(id) && !(rates.get(id) > Date.now())) {
      attente.set(id, charger(id).then((x) => {
        prets.set(id, x);
        x.vu = performance.now();
        // on libère le plus ancien, jamais un geste encore affiché
        const v = [...prets.values()].sort((a, b) => a.vu - b.vu)[0];
        if (prets.size > GARDES && performance.now() - v.vu > 2000) { prets.delete(v.id); liberer(v); }
      }).catch((e) => { console.warn("Geste 3D indisponible :", id, e); rates.set(id, Date.now() + 30000); }).finally(() => attente.delete(id)));
    }
    return null;
  }

  // Dessine le geste dans la toile. Rend false tant qu'il n'est pas chargé.
  function dessiner(toile, id, ms, repere) {
    const g = geste(id); if (!g) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const b = (toile.isConnected ? toile : repere || toile).getBoundingClientRect();
    const l = Math.round((b.width || toile.width) * dpr), ht = Math.round((b.height || toile.height) * dpr);
    if (!l || !ht) return false;
    // vignettes : 15 images/s, une sur deux décalée, pour ne pas charger le téléphone quand il y en a plusieurs à l'écran
    const pas = b.width < 150 ? 2 : 1, rang = Math.floor((ms / 1000) * g.h.fps) + (pas > 1 ? id.length % 2 : 0);
    const image = (rang - (rang % pas)) % g.peau.frames, vue = Number(toile.dataset.vue) || 0;
    const cle = [id, image, vue, l, ht].join();
    if (toile._cle === cle) return true;      // rien n'a bougé depuis la dernière fois
    toile._cle = cle; g.vu = ms;
    if (toile.width !== l || toile.height !== ht) { toile.width = l; toile.height = ht; }
    const t = moteur.getSize(new THREE.Vector2());
    if (t.x !== l || t.y !== ht) moteur.setSize(l, ht, false);
    poser(g, image);

    const { center, from, height, width } = g.h.camera;
    camera.aspect = l / ht;
    const dist = (1.06 * Math.max(height, width / camera.aspect)) / (2 * Math.tan((FOV * Math.PI) / 360));
    va.fromArray(center);
    vb.fromArray(from).normalize().applyAxisAngle(haut, (-vue * Math.PI) / 180);
    camera.position.copy(va).addScaledVector(vb, dist);
    camera.lookAt(va); camera.updateProjectionMatrix();
    moteur.render(g.scene, camera);
    const ctx = toile.getContext("2d");
    ctx.clearRect(0, 0, l, ht);
    ctx.drawImage(moteur.domElement, 0, 0, l, ht);
    return true;
  }
  return { dessiner };
}

// ---------- matériel ----------
function materiel(a) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(a.array("p16", Int16Array), (v) => (v * a.header.echelle) / 32767), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(a.array("n8", Int8Array), 3, true));
  g.setIndex(new THREE.BufferAttribute(a.array("indices", Uint16Array), 1));
  let d = 0;
  return new THREE.Mesh(g, a.header.colors.map((color, i) => { g.addGroup(d, a.header.counts[i], i); d += a.header.counts[i]; return new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide }); }));
}
function forme([sorte, l, p, color]) {
  const g = sorte === 0 ? new THREE.CylinderGeometry(0.5, 0.5, 1, 24) : sorte === 1 ? new THREE.BoxGeometry() : new THREE.SphereGeometry(0.5, 24, 16);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.65 }));
  m.scale.set(l, 1, p);
  return m;
}
function etirer(m, b, k) {
  const a = new THREE.Vector3(b[k], b[k + 1], b[k + 2]), z = new THREE.Vector3(b[k + 3], b[k + 4], b[k + 5]), l = a.distanceTo(z);
  m.visible = l > 0.0001;
  if (!m.visible) return;
  m.position.lerpVectors(a, z, 0.5); m.scale.y = l;
  m.quaternion.setFromUnitVectors(haut, z.sub(a).divideScalar(l));
}
function poserA(m, b, i) { m.position.set(b[i], b[i + 1], b[i + 2]); m.quaternion.set(b[i + 3], b[i + 4], b[i + 5], b[i + 6]).normalize(); }
function eau(h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.3), new THREE.MeshStandardMaterial({ color: 0x4aa3d8, roughness: 0.15, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.y = h; m.renderOrder = 5;
  return m;
}
function ombres(taches) {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d");
  for (const [px, pz, rayon, op] of taches) {
    const [cx, cy, r] = [(px + 1.25) * 102.4, (pz + 1.25) * 102.4, rayon * 102.4], d = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    d.addColorStop(0, `rgba(14,34,56,${op})`); d.addColorStop(1, "rgba(14,34,56,0)");
    x.fillStyle = d; x.fillRect(0, 0, 256, 256);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

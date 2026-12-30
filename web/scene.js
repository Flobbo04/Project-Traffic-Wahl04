// scene.js – three.js-Szene: Ringstraße, Umgebung, Fahrzeuge, Kameras
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mulberry32 } from './sim.js';
import { rdylgn, tauColor } from './colors.js';

// Pfad zum optionalen Automodell (z. B. Kenney Car Kit, CC0).
// Fehlt die Datei, wird ein einfaches prozedurales Auto verwendet.
const GLB_PATH = 'assets/models/car.glb';
// Falls das GLB-Modell rückwärts fährt: hier auf true setzen oder ?flip=1 an die URL hängen.
const GLB_FLIP = new URLSearchParams(location.search).has('flip');

const ROAD_HALF_WIDTH = 2.5; // einspurige Fahrbahn, 5 m breit

export class TrafficScene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xbfd9ef);
    this.scene.fog = new THREE.Fog(0xbfd9ef, 150, 420);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
    this.camera.position.set(0, 55, 75);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.cameraMode = 'orbit';

    // Licht
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x4a6b3a, 1.4));
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2);
    this.sun.position.set(60, 100, 40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(this.sun);

    // Boden
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(800, 64),
      new THREE.MeshStandardMaterial({ color: 0x6fa35a, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.roadGroup = null;
    this.carGroup = new THREE.Group();
    this.scene.add(this.carGroup);
    this.cars = [];
    this.template = null; // geladenes GLB (oder null)
    this.usingGlb = false;
    this.L = null;

    // Markierung über Auto 0 (entspricht dem schwarzen Kreis im Notebook)
    this.marker = new THREE.Mesh(
      new THREE.ConeGeometry(0.6, 1.4, 16),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x222222 })
    );
    this.marker.rotation.x = Math.PI;
    this.scene.add(this.marker);

    this._tmp = new THREE.Vector3();
    this._tmp2 = new THREE.Vector3();
    this._color = new THREE.Color();
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Versucht das GLB-Modell zu laden; liefert true bei Erfolg.
  async loadCarModel() {
    try {
      const head = await fetch(GLB_PATH, { method: 'HEAD' });
      if (!head.ok) return false;
      const gltf = await new GLTFLoader().loadAsync(GLB_PATH);
      this.template = gltf.scene;
      this.usingGlb = true;
      return true;
    } catch (e) {
      console.warn('GLB-Modell konnte nicht geladen werden, nutze prozedurales Auto.', e);
      return false;
    }
  }

  // ---------- Straße und Umgebung ----------
  buildRoad(L) {
    if (this.roadGroup) {
      this.scene.remove(this.roadGroup);
      this.roadGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    }
    this.L = L;
    const R = L / (2 * Math.PI);
    const g = new THREE.Group();
    const flat = (mesh, y) => { mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; return mesh; };

    // Bankett, Asphalt, Randlinien
    g.add(flat(new THREE.Mesh(
      new THREE.RingGeometry(R - ROAD_HALF_WIDTH - 0.8, R + ROAD_HALF_WIDTH + 0.8, 256),
      new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 1 })), 0.005));
    const asphalt = flat(new THREE.Mesh(
      new THREE.RingGeometry(R - ROAD_HALF_WIDTH, R + ROAD_HALF_WIDTH, 256),
      new THREE.MeshStandardMaterial({ color: 0x3b3d41, roughness: 0.9 })), 0.01);
    asphalt.receiveShadow = true;
    g.add(asphalt);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 });
    for (const r of [R - ROAD_HALF_WIDTH + 0.25, R + ROAD_HALF_WIDTH - 0.25]) {
      g.add(flat(new THREE.Mesh(new THREE.RingGeometry(r - 0.08, r + 0.08, 256), lineMat), 0.02));
    }
    // Start-/Ziellinie bei x = 0 (rechts auf dem Ring)
    const checker = document.createElement('canvas');
    checker.width = 64; checker.height = 8;
    const cx = checker.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) {
      cx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
      cx.fillRect(i * 4, j * 4, 4, 4);
    }
    const tex = new THREE.CanvasTexture(checker);
    tex.magFilter = THREE.NearestFilter;
    const start = flat(new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 0.6),
      new THREE.MeshBasicMaterial({ map: tex })), 0.025);
    start.position.set(R, 0.025, 0);
    g.add(start);

    // Bäume (instanziert), innerhalb und außerhalb des Rings
    const rand = mulberry32(12345);
    const spots = [];
    const tries = 400;
    for (let i = 0; i < tries && spots.length < 160; i++) {
      const inside = rand() < 0.3;
      const r = inside ? rand() * (R - ROAD_HALF_WIDTH - 6) : R + ROAD_HALF_WIDTH + 6 + rand() * 120;
      if (r < 2) continue;
      const th = rand() * Math.PI * 2;
      spots.push([r * Math.cos(th), r * Math.sin(th), 0.7 + rand() * 0.8]);
    }
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 2, 6);
    const crownGeo = new THREE.ConeGeometry(1.8, 4.5, 7);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x6b4a2b }), spots.length);
    const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: 0x2f6b34, flatShading: true }), spots.length);
    const m = new THREE.Matrix4();
    spots.forEach(([x, z, s], i) => {
      m.makeScale(s, s, s).setPosition(x, 1 * s, z);
      trunks.setMatrixAt(i, m);
      m.makeScale(s, s, s).setPosition(x, 4 * s, z);
      crowns.setMatrixAt(i, m);
    });
    trunks.castShadow = crowns.castShadow = true;
    g.add(trunks, crowns);

    this.roadGroup = g;
    this.scene.add(g);

    // Schattenkamera an Ringgröße anpassen
    const ext = R + 15;
    Object.assign(this.sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 400 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.controls.maxDistance = Math.max(250, 5 * R);
  }

  // ---------- Fahrzeuge ----------
  _proceduralCar(ell) {
    const car = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x66bd63, roughness: 0.45, metalness: 0.2 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1c2733, roughness: 0.2, metalness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 });
    const add = (geo, mat, x, y, z) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      car.add(mesh);
      return mesh;
    };
    add(new THREE.BoxGeometry(1.8, 0.6, ell), body, 0, 0.6, 0);                   // Karosserie
    add(new THREE.BoxGeometry(1.6, 0.55, ell * 0.5), glass, 0, 1.17, -ell * 0.06); // Kabine
    add(new THREE.BoxGeometry(1.62, 0.08, ell * 0.46), body, 0, 1.47, -ell * 0.06); // Dach
    const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14).rotateZ(Math.PI / 2);
    for (const sx of [-0.9, 0.9]) for (const sz of [-1, 1]) add(wheel, dark, sx, 0.34, sz * (ell / 2 - 0.8));
    add(new THREE.BoxGeometry(1.4, 0.12, 0.05), new THREE.MeshBasicMaterial({ color: 0xfff6d5 }), 0, 0.72, ell / 2 + 0.01);
    add(new THREE.BoxGeometry(1.4, 0.12, 0.05), new THREE.MeshBasicMaterial({ color: 0xc81e1e }), 0, 0.72, -ell / 2 - 0.01);
    return { object: car, tintMaterials: [body] };
  }

  _glbCar(ell) {
    const inner = this.template.clone(true);
    const wrapper = new THREE.Group();
    // Längste horizontale Achse auf +z legen, auf Länge ell skalieren, auf den Boden stellen
    let box = new THREE.Box3().setFromObject(inner);
    let size = box.getSize(new THREE.Vector3());
    if (size.x > size.z) inner.rotation.y = Math.PI / 2;
    if (GLB_FLIP) inner.rotation.y += Math.PI;
    inner.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(inner);
    size = box.getSize(new THREE.Vector3());
    const scale = ell / size.z;
    inner.scale.multiplyScalar(scale);
    inner.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(inner);
    const c = box.getCenter(new THREE.Vector3());
    inner.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
    wrapper.add(inner);
    const tintMaterials = [];
    inner.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.material = o.material.clone();
        tintMaterials.push(o.material);
      }
    });
    return { object: wrapper, tintMaterials };
  }

  buildCars(N, ell) {
    for (const c of this.cars) this.carGroup.remove(c.object);
    this.cars = [];
    for (let n = 0; n < N; n++) {
      const car = this.usingGlb ? this._glbCar(ell) : this._proceduralCar(ell);
      this.carGroup.add(car.object);
      this.cars.push(car);
    }
    this.ell = ell;
  }

  // Positionen/Farben aus dem Simulationszustand übernehmen
  // colorMode: 'speed' (Geschwindigkeit), 'tau' (Reaktionszeit des Fahrers) oder 'none'
  updateCars(sim, colorMode = 'speed') {
    const { L, ell } = sim.params;
    const R = L / (2 * Math.PI);
    for (let n = 0; n < this.cars.length; n++) {
      // x_n ist die Heckstoßstange → Fahrzeugmitte bei x_n + ell/2
      const theta = (2 * Math.PI * (sim.x[n] + ell / 2)) / L;
      const obj = this.cars[n].object;
      obj.position.set(R * Math.cos(theta), 0, R * Math.sin(theta));
      obj.rotation.y = -theta; // Fahrtrichtung = Tangente (−sinθ, 0, cosθ)
      if (colorMode === 'speed' || colorMode === 'tau') {
        const [r, g, b] = colorMode === 'speed' ? rdylgn(sim.v[n] * 3.6) : tauColor(sim.tauOf(n));
        this._color.setRGB(r, g, b, THREE.SRGBColorSpace);
      } else {
        this._color.set(0xffffff);
      }
      for (const mat of this.cars[n].tintMaterials) mat.color.copy(this._color);
    }
    // Markierung über Auto 0
    if (this.cars.length) {
      const p = this.cars[0].object.position;
      this.marker.position.set(p.x, 3.2 + 0.25 * Math.sin(performance.now() / 250), p.z);
    }
  }

  // ---------- Kamera ----------
  setCameraMode(mode) {
    this.cameraMode = mode;
    const R = (this.L ?? 230) / (2 * Math.PI);
    this.controls.enabled = mode !== 'chase';
    if (mode === 'top') {
      this.camera.position.set(0, R * 3.2, 0.01);
      this.controls.target.set(0, 0, 0);
    } else if (mode === 'orbit') {
      this.camera.position.set(0, R * 1.5, R * 2.0);
      this.controls.target.set(0, 0, 0);
    }
  }

  _updateChaseCamera(sim) {
    if (!this.cars.length) return;
    const { L, ell } = sim.params;
    const theta = (2 * Math.PI * (sim.x[0] + ell / 2)) / L;
    const R = L / (2 * Math.PI);
    const pos = this._tmp.set(R * Math.cos(theta), 0, R * Math.sin(theta));
    const dir = this._tmp2.set(-Math.sin(theta), 0, Math.cos(theta));
    const want = pos.clone().addScaledVector(dir, -9).add(new THREE.Vector3(0, 3.2, 0));
    this.camera.position.lerp(want, 0.15);
    this.camera.lookAt(pos.clone().addScaledVector(dir, 12).add(new THREE.Vector3(0, 0.8, 0)));
  }

  render(sim) {
    if (this.cameraMode === 'chase') this._updateChaseCamera(sim);
    else this.controls.update();
    this.marker.visible = this.cameraMode !== 'chase';
    this.renderer.render(this.scene, this.camera);
  }
}

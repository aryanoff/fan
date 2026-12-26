import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const mount = document.querySelector('#fan-canvas');
const loader = document.querySelector('#canvas-loader');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  speed: 3,
  power: true,
  mode: 'summer',
  light: true,
  temperature: 45,
  finish: 'titanium',
};

const finishPalette = {
  titanium: { blade: 0xc5d0d7, bladeMetal: 0.72, bladeRough: 0.25, body: 0x9daeb8, bodyMetal: 0.82, label: 'TITANIUM' },
  midnight: { blade: 0x202b35, bladeMetal: 0.76, bladeRough: 0.29, body: 0x35424e, bodyMetal: 0.76, label: 'MIDNIGHT' },
  champagne: { blade: 0xc8a976, bladeMetal: 0.7, bladeRough: 0.27, body: 0xb18d5c, bodyMetal: 0.78, label: 'CHAMPAGNE' },
  pearl: { blade: 0xe5e3d9, bladeMetal: 0.55, bladeRough: 0.22, body: 0xd8d7cd, bodyMetal: 0.62, label: 'PEARL' },
};

let scene, camera, renderer, controls;
let rotor, bladeMaterial, bodyMaterial, hubMaterial, motorLight, lampMesh, lampMaterial;
let airflowGroup, particleMaterial, airflowRings = [];
let animationFrame = 0;
let previousTime = 0;
let resizeObserver;
let isDisposed = false;

init();

function init() {
  if (!mount) return;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1420);
  scene.fog = new THREE.FogExp2(0x0b1420, 0.018);

  camera = new THREE.PerspectiveCamera(37, 1, 0.1, 100);
  camera.position.set(7.2, 0.3, 11.6);
  camera.lookAt(0, 2.25, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  mount.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 2.3, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 8.2;
  controls.maxDistance = 17;
  controls.minPolarAngle = 0.72;
  controls.maxPolarAngle = 2.4;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.65;

  addLighting();
  addCeiling();
  buildFan();
  buildAirflow();
  bindControls();
  updateControlsUI();
  resize();

  resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(mount);
  window.addEventListener('beforeunload', dispose, { once: true });
  animationFrame = requestAnimationFrame(animate);
  setTimeout(() => loader?.classList.add('is-hidden'), 450);
}

function addLighting() {
  const hemi = new THREE.HemisphereLight(0xddeaf1, 0x172332, 2.0);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xe4f2ff, 3.1);
  key.position.set(-4, 8, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.bias = -0.0002;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x79cbbf, 2.0);
  rim.position.set(5, 3, -5);
  scene.add(rim);

  const fill = new THREE.PointLight(0x7eaedb, 16, 16, 2);
  fill.position.set(0, 0.4, 5);
  scene.add(fill);

  motorLight = new THREE.PointLight(0xffd7a0, 0, 5.5, 2);
  motorLight.position.set(0, 1.3, 0);
  scene.add(motorLight);
}

function addCeiling() {
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.MeshStandardMaterial({ color: 0x1b2935, roughness: 0.92, metalness: 0.03, side: THREE.DoubleSide })
  );
  ceiling.rotation.x = -Math.PI / 2;
  ceiling.position.y = 4.75;
  ceiling.receiveShadow = true;
  scene.add(ceiling);

  const ceilingInset = new THREE.Mesh(
    new THREE.CircleGeometry(1.18, 80),
    new THREE.MeshStandardMaterial({ color: 0x293c49, roughness: 0.72, metalness: 0.12, side: THREE.DoubleSide })
  );
  ceilingInset.rotation.x = -Math.PI / 2;
  ceilingInset.position.set(0, 4.735, 0);
  scene.add(ceilingInset);

  const ceilingRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.012, 8, 90),
    new THREE.MeshStandardMaterial({ color: 0x7a929e, metalness: 0.75, roughness: 0.25 })
  );
  ceilingRing.rotation.x = Math.PI / 2;
  ceilingRing.position.y = 4.73;
  scene.add(ceilingRing);
}

function makeMetal(color, metalness = 0.75, roughness = 0.28) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    clearcoat: 0.9,
    clearcoatRoughness: 0.18,
    reflectivity: 0.8,
  });
}

function cylinder(radiusTop, radiusBottom, height, material, radialSegments = 64) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildFan() {
  const titanium = finishPalette[state.finish];
  bladeMaterial = makeMetal(titanium.blade, titanium.bladeMetal, titanium.bladeRough);
  bodyMaterial = makeMetal(titanium.body, titanium.bodyMetal, 0.24);
  hubMaterial = makeMetal(0xd7e0e4, 0.9, 0.19);

  // Ceiling canopy and downrod.
  const canopy = cylinder(0.34, 0.42, 0.13, makeMetal(0x8699a4, 0.82, 0.24));
  canopy.position.set(0, 4.58, 0);
  scene.add(canopy);

  const canopyLip = cylinder(0.43, 0.43, 0.035, makeMetal(0x526773, 0.78, 0.25));
  canopyLip.position.y = 4.49;
  scene.add(canopyLip);

  const downrod = cylinder(0.075, 0.075, 1.46, makeMetal(0x8499a6, 0.88, 0.2), 32);
  downrod.position.y = 3.75;
  scene.add(downrod);

  const rodCollar = cylinder(0.14, 0.14, 0.1, hubMaterial, 48);
  rodCollar.position.y = 3.01;
  scene.add(rodCollar);

  // Stationary motor housing below the rotating blade assembly.
  const motorUpper = cylinder(0.39, 0.44, 0.24, bodyMaterial);
  motorUpper.position.y = 2.55;
  scene.add(motorUpper);

  const motorShell = cylinder(0.42, 0.36, 0.48, bodyMaterial);
  motorShell.position.y = 2.19;
  scene.add(motorShell);

  const motorSeam = cylinder(0.424, 0.424, 0.025, makeMetal(0x586c78, 0.82, 0.22));
  motorSeam.position.y = 2.38;
  scene.add(motorSeam);

  const lowerCap = cylinder(0.36, 0.27, 0.12, hubMaterial);
  lowerCap.position.y = 1.89;
  scene.add(lowerCap);

  // A translucent light diffuser under the motor.
  lampMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffe5bb,
    roughness: 0.18,
    metalness: 0.02,
    transmission: 0.42,
    thickness: 0.25,
    transparent: true,
    opacity: 0.88,
    emissive: 0xffc477,
    emissiveIntensity: 0.45,
    side: THREE.DoubleSide,
  });
  lampMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.56), lampMaterial);
  lampMesh.rotation.x = Math.PI;
  lampMesh.position.y = 1.72;
  lampMesh.scale.set(1, 0.88, 1);
  lampMesh.castShadow = true;
  scene.add(lampMesh);

  const lampTrim = cylinder(0.28, 0.28, 0.045, makeMetal(0x7f909a, 0.78, 0.22));
  lampTrim.position.y = 1.91;
  scene.add(lampTrim);

  // Rotor: three sculpted aerofoil blades plus a compact upper hub.
  rotor = new THREE.Group();
  rotor.position.y = 2.78;
  scene.add(rotor);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.27, -0.19);
  bladeShape.bezierCurveTo(1.05, -0.34, 2.55, -0.55, 3.28, -0.32);
  bladeShape.bezierCurveTo(3.56, -0.22, 3.67, 0.08, 3.44, 0.25);
  bladeShape.bezierCurveTo(2.68, 0.48, 1.12, 0.31, 0.27, 0.19);
  bladeShape.quadraticCurveTo(0.08, 0, 0.27, -0.19);

  const bladeGeometry = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.035,
    bevelThickness: 0.025,
    curveSegments: 16,
  });
  bladeGeometry.translate(0, 0, -0.0375);
  bladeGeometry.rotateX(-Math.PI / 2);

  for (let index = 0; index < 3; index += 1) {
    const blade = new THREE.Mesh(bladeGeometry, bladeMaterial);
    blade.rotation.y = (index * Math.PI * 2) / 3;
    blade.castShadow = true;
    blade.receiveShadow = true;
    rotor.add(blade);

    // Small polished blade-root collars make the assembly feel manufactured.
    const root = new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 24), hubMaterial);
    root.position.set(0.42 * Math.cos((index * Math.PI * 2) / 3), 0.02, -0.42 * Math.sin((index * Math.PI * 2) / 3));
    root.scale.set(1.08, 0.22, 0.72);
    rotor.add(root);
  }

  const hub = cylinder(0.43, 0.43, 0.18, hubMaterial, 64);
  hub.position.y = 0.045;
  rotor.add(hub);

  const hubTop = cylinder(0.33, 0.38, 0.09, makeMetal(0xe1e7e9, 0.92, 0.16), 64);
  hubTop.position.y = 0.17;
  rotor.add(hubTop);

  const hubBadge = new THREE.Mesh(
    new THREE.CircleGeometry(0.19, 48),
    new THREE.MeshStandardMaterial({ color: 0x263a45, metalness: 0.6, roughness: 0.34, emissive: 0x1d4d51, emissiveIntensity: 0.22 })
  );
  hubBadge.rotation.x = -Math.PI / 2;
  hubBadge.position.y = 0.219;
  rotor.add(hubBadge);

  rotor.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
}

function buildAirflow() {
  airflowGroup = new THREE.Group();
  scene.add(airflowGroup);

  // Fine particles provide a subtle sense of moving air without obscuring the fan.
  const count = 150;
  const positions = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 3.8 + Math.random() * 2.1;
    const y = 1.5 + Math.random() * 2.3;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    radii[i] = radius;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeometry.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
  particleMaterial = new THREE.PointsMaterial({ color: 0x9bded4, size: 0.025, transparent: true, opacity: 0.19, depthWrite: false, sizeAttenuation: true });
  const particles = new THREE.Points(particleGeometry, particleMaterial);
  airflowGroup.add(particles);

  [4.1, 4.65].forEach((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.008, 5, 160),
      new THREE.MeshBasicMaterial({ color: index === 0 ? 0x7bd5c5 : 0x6b9fc0, transparent: true, opacity: 0.11, depthWrite: false })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.55 - index * 0.18;
    airflowGroup.add(ring);
    airflowRings.push(ring);
  });
}

function setSpeed(nextSpeed) {
  const value = Math.max(0, Math.min(5, Number(nextSpeed) || 0));
  state.speed = value;
  if (value === 0) state.power = false;
  else state.power = true;
  updateControlsUI();
}

function setPower(enabled) {
  state.power = Boolean(enabled);
  if (state.power && state.speed === 0) state.speed = 1;
  updateControlsUI();
}

function setLight(enabled) {
  state.light = Boolean(enabled);
  updateControlsUI();
  applyLight();
}

function setFinish(name) {
  if (!finishPalette[name]) return;
  state.finish = name;
  const palette = finishPalette[name];
  bladeMaterial.color.setHex(palette.blade);
  bladeMaterial.metalness = palette.bladeMetal;
  bladeMaterial.roughness = palette.bladeRough;
  bodyMaterial.color.setHex(palette.body);
  bodyMaterial.metalness = palette.bodyMetal;
  hubMaterial.color.setHex(name === 'midnight' ? 0x8999a1 : name === 'champagne' ? 0xe0c394 : name === 'pearl' ? 0xf0eee5 : 0xd7e0e4);
  document.querySelector('#finish-name').textContent = palette.label;
  document.querySelectorAll('[data-finish]').forEach((button) => {
    const selected = button.dataset.finish === name;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

function applyLight() {
  const temperature = state.temperature / 100;
  const warm = new THREE.Color(0xffb96c);
  const cool = new THREE.Color(0xb9e4ff);
  const tint = warm.lerp(cool, temperature);
  motorLight.color.copy(tint);
  motorLight.intensity = state.light ? 22 : 0;
  lampMaterial.color.copy(tint);
  lampMaterial.emissive.copy(tint);
  lampMaterial.emissiveIntensity = state.light ? 1.6 : 0.08;
  document.querySelector('.stage-glow').style.opacity = state.light ? '1' : '.22';
}

function updateControlsUI() {
  const speedRange = document.querySelector('#speed-range');
  const powerButton = document.querySelector('#power-toggle');
  const lightButton = document.querySelector('#light-toggle');
  const status = document.querySelector('#panel-status');
  const speed = state.speed;
  const rpm = state.power ? Math.round(80 + speed * 58) : 0;
  const speedWords = ['STOPPED', 'SILENT', 'GENTLE', 'BREEZE', 'FRESH', 'TURBO'];

  speedRange.value = String(speed);
  speedRange.style.background = `linear-gradient(90deg, var(--mint) ${(speed / 5) * 100}%, rgba(139,228,204,.24) ${(speed / 5) * 100}%)`;
  document.querySelector('#speed-value').innerHTML = `${String(speed).padStart(2, '0')} <small>/ 05</small>`;
  document.querySelector('#speed-word').textContent = speedWords[speed];
  document.querySelector('#rpm-readout').textContent = String(rpm);
  document.querySelector('#power-state').textContent = state.power ? 'Running' : 'Standby';
  powerButton.classList.toggle('is-on', state.power);
  powerButton.setAttribute('aria-pressed', String(state.power));
  powerButton.setAttribute('aria-label', state.power ? 'Turn fan off' : 'Turn fan on');
  status.innerHTML = state.power ? '<i></i> ONLINE' : '<i></i> STANDBY';
  status.classList.toggle('is-standby', !state.power);
  lightButton.classList.toggle('is-on', state.light);
  lightButton.setAttribute('aria-pressed', String(state.light));
  lightButton.setAttribute('aria-label', state.light ? 'Turn ambient light off' : 'Turn ambient light on');

  document.querySelectorAll('[data-speed]').forEach((button) => {
    const selected = Number(button.dataset.speed) === speed;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  document.querySelectorAll('[data-mode]').forEach((button) => {
    const selected = button.dataset.mode === state.mode;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  const angle = -125 + speed * 50;
  document.querySelector('#dial-needle').style.transform = `translate(-50%, -2px) rotate(${angle}deg)`;
  applyLight();
}

function bindControls() {
  document.querySelector('#power-toggle').addEventListener('click', () => setPower(!state.power));
  document.querySelector('#speed-range').addEventListener('input', (event) => setSpeed(event.target.value));
  document.querySelectorAll('[data-speed]').forEach((button) => button.addEventListener('click', () => setSpeed(button.dataset.speed)));
  document.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => {
    state.mode = button.dataset.mode;
    updateControlsUI();
  }));
  document.querySelector('#light-toggle').addEventListener('click', () => setLight(!state.light));
  document.querySelector('#temperature-range').addEventListener('input', (event) => {
    state.temperature = Number(event.target.value);
    applyLight();
  });
  document.querySelectorAll('[data-finish]').forEach((button) => button.addEventListener('click', () => setFinish(button.dataset.finish)));
  document.querySelector('#reset-view').addEventListener('click', () => {
    camera.position.set(7.2, 0.3, 11.6);
    controls.target.set(0, 2.3, 0);
    controls.update();
  });
}

function resize() {
  if (!renderer || !camera || !mount) return;
  const width = Math.max(1, mount.clientWidth);
  const height = Math.max(1, mount.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

function animate(time) {
  if (isDisposed) return;
  animationFrame = requestAnimationFrame(animate);
  const delta = previousTime ? Math.min((time - previousTime) / 1000, 0.05) : 0;
  previousTime = time;

  controls?.update();
  if (rotor && state.power && !reduceMotion) {
    const rpm = 80 + state.speed * 58;
    const direction = state.mode === 'summer' ? -1 : 1;
    rotor.rotation.y += direction * (rpm * Math.PI * 2 / 60) * delta;
  }
  if (airflowGroup) {
    const active = state.power && state.speed > 0;
    const flowSpeed = active ? 0.12 + state.speed * 0.055 : 0.012;
    if (!reduceMotion) airflowGroup.rotation.y += flowSpeed * delta;
    particleMaterial.opacity = active ? 0.08 + state.speed * 0.035 : 0.035;
    airflowRings.forEach((ring, index) => {
      ring.material.opacity = active ? 0.045 + state.speed * 0.012 : 0.018;
      if (!reduceMotion) ring.rotation.z += (index ? -1 : 1) * flowSpeed * 0.11 * delta;
    });
  }
  renderer.render(scene, camera);
}

function dispose() {
  isDisposed = true;
  cancelAnimationFrame(animationFrame);
  resizeObserver?.disconnect();
  controls?.dispose();
  renderer?.dispose();
}

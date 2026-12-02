import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ==========================================
// WILD WEST: HORSEMEN - MOBILE WORLD BUILD
// ==========================================

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc8df);
scene.fog = new THREE.Fog(0xc9b99b, 75, 255);

const camera = new THREE.PerspectiveCamera(
  65, window.innerWidth / window.innerHeight, 0.1, 400
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const game = document.getElementById('game') || document.body;
game.appendChild(renderer.domElement);

Object.assign(renderer.domElement.style, {
  position: 'fixed',
  inset: '0',
  width: '100%',
  height: '100%',
  zIndex: '0',
  touchAction: 'none'
});

// LIGHTING
scene.add(new THREE.HemisphereLight(0xffe8cb, 0x536044, 2.1));

const sun = new THREE.DirectionalLight(0xffd5a0, 3.0);
sun.position.set(-45, 65, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -90;
sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90;
sun.shadow.camera.bottom = -90;
sun.shadow.normalBias = 0.035;
scene.add(sun);

function material(color, roughness = 1) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

function addMesh(parent, geometry, mat, x, y, z) {
  const obj = new THREE.Mesh(geometry, mat);
  obj.position.set(x, y, z);
  obj.castShadow = true;
  obj.receiveShadow = true;
  parent.add(obj);
  return obj;
}

// WORLD TERRAIN
function terrainHeight(x, z) {
  const town = Math.exp(
    -((x * x) / 1800 + ((z + 20) * (z + 20)) / 1300)
  );

  const hills =
    Math.sin(x * 0.035) * Math.cos(z * 0.027) * 2.2 +
    Math.sin((x + z) * 0.065) * 0.8 +
    Math.cos(z * 0.09 + x * 0.025) * 0.45;

  return hills * (1 - town * 0.88);
}

const textureLoader = new THREE.TextureLoader();

function loadTexture(path, isColor = false) {
  const tex = textureLoader.load(
    path,
    undefined,
    undefined,
    (err) => console.error('Texture failed:', path, err)
  );

  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  return tex;
}

const groundColor = loadTexture(
  '/assets/textures/desert/color.jpg', true
);
const groundNormal = loadTexture(
  '/assets/textures/desert/normal.jpg'
);
const groundRoughness = loadTexture(
  '/assets/textures/desert/roughness.jpg'
);
const groundAO = loadTexture(
  '/assets/textures/desert/ao.jpg'
);
const groundDisplacement = loadTexture(
  '/assets/textures/desert/displacement.jpg'
);

const rockColor = loadTexture(
  '/assets/textures/rock/color.jpg', true
);
const dryRockColor = loadTexture(
  '/assets/textures/dry-rock/color.png', true
);
const grassColor = loadTexture(
  '/assets/textures/grass/color.png', true
);

// BUILD TERRAIN MESH
const terrainGeometry = new THREE.BufferGeometry();
const terrainSize = 300;
const segments = 180;

const positions = [];
const colors = [];
const uvs = [];
const indices = [];

const desertTint = new THREE.Color(0xc8b18b);
const grassTint = new THREE.Color(0x9dbb72);
const forestTint = new THREE.Color(0x72966a);
const mountainTint = new THREE.Color(0xaaa69a);

for (let iz = 0; iz <= segments; iz++) {
  for (let ix = 0; ix <= segments; ix++) {
    const x = -terrainSize / 2 + terrainSize * ix / segments;
    const z = -terrainSize / 2 + terrainSize * iz / segments;

    positions.push(x, terrainHeight(x, z), z);
    uvs.push(ix / segments * 28, iz / segments * 28);

    let c;

    if (x < -55) {
      c = desertTint.clone();
    } else if (x < -20) {
      c = desertTint.clone().lerp(grassTint, (x + 55) / 35);
    } else if (x < 48) {
      c = grassTint.clone();
    } else {
      c = grassTint.clone().lerp(
        forestTint,
        Math.min(1, (x - 48) / 38)
      );
    }

    const north = THREE.MathUtils.smoothstep(-z, 75, 135);
    c.lerp(mountainTint, north * 0.72);

    colors.push(c.r, c.g, c.b);
  }
}

for (let iz = 0; iz < segments; iz++) {
  for (let ix = 0; ix < segments; ix++) {
    const a = iz * (segments + 1) + ix;
    const b = a + 1;
    const c = a + segments + 1;
    const d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
}

terrainGeometry.setAttribute(
  'position', new THREE.Float32BufferAttribute(positions, 3)
);
terrainGeometry.setAttribute(
  'color', new THREE.Float32BufferAttribute(colors, 3)
);
terrainGeometry.setAttribute(
  'uv', new THREE.Float32BufferAttribute(uvs, 2)
);
terrainGeometry.setAttribute(
  'uv2', new THREE.Float32BufferAttribute(uvs, 2)
);
terrainGeometry.setIndex(indices);
terrainGeometry.computeVertexNormals();

const groundMaterial = new THREE.MeshStandardMaterial({
  map: groundColor,
  normalMap: groundNormal,
  normalScale: new THREE.Vector2(0.7, 0.7),
  roughnessMap: groundRoughness,
  aoMap: groundAO,
  aoMapIntensity: 0.8,
  displacementMap: groundDisplacement,
  displacementScale: 0.055,
  displacementBias: -0.025,
  vertexColors: true,
  roughness: 1
});

// Blend desert, prairie and mountain textures
groundMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uRockMap = { value: rockColor };
  shader.uniforms.uDryRockMap = { value: dryRockColor };
  shader.uniforms.uGrassMap = { value: grassColor };

  shader.vertexShader = shader.vertexShader.replace(
    '#include <common>',
    '#include <common>\nvarying vec3 vWorldPosition;'
  );

  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    vWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;`
  );

  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <common>',
    `#include <common>
    varying vec3 vWorldPosition;
    uniform sampler2D uRockMap;
    uniform sampler2D uDryRockMap;
    uniform sampler2D uGrassMap;`
  );

  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>

    float desertMask =
      1.0 - smoothstep(-120.0, -45.0, vWorldPosition.x);

    float mountainMask =
      smoothstep(75.0, 135.0, -vWorldPosition.z);

    float prairieMask =
      smoothstep(-45.0, -12.0, vWorldPosition.x) *
      (1.0 - smoothstep(42.0, 70.0, vWorldPosition.x));

    vec3 dryTexture = texture2D(uDryRockMap, vMapUv).rgb;
    vec3 rockTexture = texture2D(uRockMap, vMapUv).rgb;
    vec3 grassTexture = texture2D(uGrassMap, vMapUv).rgb;

    diffuseColor.rgb = mix(
      diffuseColor.rgb, dryTexture, desertMask * 0.76
    );

    diffuseColor.rgb = mix(
      diffuseColor.rgb, grassTexture, prairieMask * 0.42
    );

    diffuseColor.rgb = mix(
      diffuseColor.rgb, rockTexture, mountainMask * 0.82
    );
    `
  );
};

groundMaterial.customProgramCacheKey = () => 'horsemen-world-pbr-v2';

const ground = new THREE.Mesh(terrainGeometry, groundMaterial);
ground.receiveShadow = true;
scene.add(ground);

// ROAD
const roadPositions = [];
const roadUvs = [];
const roadIndices = [];
const roadSteps = 160;

for (let i = 0; i <= roadSteps; i++) {
  const z = 65 - i * 180 / roadSteps;

  for (const x of [-6, 6]) {
    roadPositions.push(x, terrainHeight(x, z) + 0.12, z);
    roadUvs.push(x / 12 + 0.5, i / roadSteps * 12);
  }
}

for (let i = 0; i < roadSteps; i++) {
  const a = i * 2;
  roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
}

const roadGeometry = new THREE.BufferGeometry();
roadGeometry.setAttribute(
  'position', new THREE.Float32BufferAttribute(roadPositions, 3)
);
roadGeometry.setAttribute(
  'uv', new THREE.Float32BufferAttribute(roadUvs, 2)
);
roadGeometry.setIndex(roadIndices);
roadGeometry.computeVertexNormals();

const roadTexture = dryRockColor.clone();
roadTexture.needsUpdate = true;
roadTexture.repeat.set(1, 12);

const road = new THREE.Mesh(
  roadGeometry,
  new THREE.MeshStandardMaterial({
    map: roadTexture,
    roughness: 1,
    side: THREE.DoubleSide
  })
);
road.receiveShadow = true;
scene.add(road);

// ROCKY MOUNTAINS
const mountainMaterial = material(0x777064);

for (let i = 0; i < 38; i++) {
  const x = (Math.random() - 0.5) * 245;
  const z = -108 - Math.random() * 48;
  const h = 16 + Math.random() * 29;

  const mountain = addMesh(
    scene,
    new THREE.ConeGeometry(9 + Math.random() * 14, h, 6),
    mountainMaterial,
    x,
    terrainHeight(x, z) + h / 2 - 0.3,
    z
  );

  mountain.rotation.y = Math.random() * Math.PI;
}

// WESTERN TOWN
function createBuilding(x, z, color) {
  const house = new THREE.Group();
  scene.add(house);
  house.position.set(x, terrainHeight(x, z), z);

  addMesh(
    house, new THREE.BoxGeometry(10, 7, 8),
    material(color), 0, 3.5, 0
  );

  const roof = addMesh(
    house, new THREE.ConeGeometry(7.5, 4, 4),
    material(0x49352b), 0, 9, 0
  );
  roof.rotation.y = Math.PI / 4;

  addMesh(
    house, new THREE.BoxGeometry(2, 3.5, 0.2),
    material(0x38271d), 0, 1.75, 4.1
  );

  addMesh(
    house, new THREE.BoxGeometry(3, 0.3, 0.3),
    material(0x38271d), 0, 5.2, 4.15
  );
}

createBuilding(-17, -10, 0xa66e45);
createBuilding(17, -10, 0x98704d);
createBuilding(-17, -30, 0x9c7652);
createBuilding(17, -30, 0xb17b50);
createBuilding(0, -43, 0x95623e);

// DESERT ROCKS - INSTANCED
const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
const rockMaterial = material(0x78664f);
const rockInstances = new THREE.InstancedMesh(
  rockGeometry, rockMaterial, 180
);
const dummy = new THREE.Object3D();

for (let i = 0; i < 180; i++) {
  const x = -120 + Math.random() * 75;
  const z = -90 + Math.random() * 150;
  const r = 0.35 + Math.random() * 1.2;

  dummy.position.set(x, terrainHeight(x, z) + r * 0.4, z);
  dummy.rotation.set(
    Math.random() * 2,
    Math.random() * 2,
    Math.random() * 2
  );
  dummy.scale.set(r, r * 0.8, r);
  dummy.updateMatrix();
  rockInstances.setMatrixAt(i, dummy.matrix);
}

scene.add(rockInstances);

// THREE-DIMENSIONAL GRASS
const grassGeometry = new THREE.ConeGeometry(0.075, 0.62, 3);
const grassMaterial = new THREE.MeshStandardMaterial({
  color: 0x83a94c,
  roughness: 1,
  side: THREE.DoubleSide
});

let grassWindShader = null;

grassMaterial.onBeforeCompile = (shader) => {
  grassWindShader = shader;
  shader.uniforms.uGrassTime = { value: 0 };

  shader.vertexShader = shader.vertexShader.replace(
    '#include <common>',
    `#include <common>
     uniform float uGrassTime;`
  );

  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
     float grassBend = sin(
       uGrassTime * 1.7 +
       instanceMatrix[3].x * 0.19 +
       instanceMatrix[3].z * 0.13
     );
     transformed.x += grassBend * position.y * 0.20;
     transformed.z += cos(
       uGrassTime * 1.25 +
       instanceMatrix[3].z * 0.16
     ) * position.y * 0.10;`
  );
};

grassMaterial.customProgramCacheKey = () => 'wild-west-grass-wind-v1';

const grassCount = 3800;
const grassInstances = new THREE.InstancedMesh(
  grassGeometry, grassMaterial, grassCount
);

let grassAdded = 0;

for (let i = 0; i < grassCount * 2 && grassAdded < grassCount; i++) {
  const x = -30 + Math.random() * 82;
  const z = -115 + Math.random() * 225;

  // Keep the town and road clear
  if (Math.abs(x) < 27 && z > -48 && z < 0) continue;
  if (Math.abs(x) < 7.5) continue;

  const scale = 0.45 + Math.random() * 1.1;

  dummy.position.set(
    x,
    terrainHeight(x, z) + 0.22 * scale,
    z
  );
  dummy.rotation.set(
    (Math.random() - 0.5) * 0.25,
    Math.random() * Math.PI,
    (Math.random() - 0.5) * 0.25
  );
  dummy.scale.set(scale, scale, scale);
  dummy.updateMatrix();

  grassInstances.setMatrixAt(grassAdded, dummy.matrix);
  grassAdded++;
}

grassInstances.count = grassAdded;
scene.add(grassInstances);

// DRY DESERT TUFTS
const dryGrassMaterial = material(0x9d8b50);
const dryGrassInstances = new THREE.InstancedMesh(
  new THREE.ConeGeometry(0.12, 0.8, 3),
  dryGrassMaterial,
  650
);

for (let i = 0; i < 650; i++) {
  const x = -120 + Math.random() * 70;
  const z = -110 + Math.random() * 220;
  const s = 0.5 + Math.random();

  dummy.position.set(x, terrainHeight(x, z) + 0.3, z);
  dummy.rotation.set(0, Math.random() * Math.PI, 0);
  dummy.scale.set(s, s, s);
  dummy.updateMatrix();
  dryGrassInstances.setMatrixAt(i, dummy.matrix);
}

scene.add(dryGrassInstances);

// FOREST TREES - INSTANCED
const treeCount = 125;

const trunkInstances = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.18, 0.28, 2.4, 5),
  material(0x59402a),
  treeCount
);

const leafGeometry = new THREE.ConeGeometry(1.35, 4.4, 6);
const leafMaterial = material(0x315537);

const leafInstances1 = new THREE.InstancedMesh(
  leafGeometry, leafMaterial, treeCount
);
const leafInstances2 = new THREE.InstancedMesh(
  new THREE.ConeGeometry(1.05, 3.5, 6),
  material(0x3e6840),
  treeCount
);

for (let i = 0; i < treeCount; i++) {
  const x = 58 + Math.random() * 76;
  const z = -110 + Math.random() * 160;
  const y = terrainHeight(x, z);
  const h = 0.8 + Math.random() * 0.65;

  dummy.position.set(x, y + 1.2 * h, z);
  dummy.rotation.set(0, Math.random() * Math.PI, 0);
  dummy.scale.set(h, h, h);
  dummy.updateMatrix();
  trunkInstances.setMatrixAt(i, dummy.matrix);

  dummy.position.set(x, y + 3.5 * h, z);
  dummy.rotation.set(0, Math.random() * Math.PI, 0);
  dummy.scale.set(h, h, h);
  dummy.updateMatrix();
  leafInstances1.setMatrixAt(i, dummy.matrix);

  dummy.position.set(x, y + 5.1 * h, z);
  dummy.rotation.set(0, Math.random() * Math.PI, 0);
  dummy.scale.set(h * 0.78, h * 0.8, h * 0.78);
  dummy.updateMatrix();
  leafInstances2.setMatrixAt(i, dummy.matrix);
}

scene.add(trunkInstances, leafInstances1, leafInstances2);

// BUSHES
const bushInstances = new THREE.InstancedMesh(
  new THREE.IcosahedronGeometry(0.65, 1),
  material(0x496d39),
  180
);

for (let i = 0; i < 180; i++) {
  const x = -5 + Math.random() * 135;
  const z = -100 + Math.random() * 190;
  const s = 0.5 + Math.random() * 1.2;

  dummy.position.set(x, terrainHeight(x, z) + 0.35, z);
  dummy.rotation.set(Math.random(), Math.random(), Math.random());
  dummy.scale.set(s, s * 0.8, s);
  dummy.updateMatrix();
  bushInstances.setMatrixAt(i, dummy.matrix);
}

scene.add(bushInstances);

// COWBOY PLAYER
const player = new THREE.Group();
scene.add(player);

player.position.set(0, terrainHeight(0, 0), 0);

let playerMixer = null;
const playerActions = {};
let activePlayerAction = null;

function switchAnimation(current, next) {
  if (!next || current === next) return next || current;
  if (current) current.fadeOut(0.18);
  next.reset().fadeIn(0.18).play();
  return next;
}
const loader = new GLTFLoader();

loader.load(
  '/assets/models/sheriff.glb',
  (gltf) => {
    const model = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());

    if (size.y > 0) model.scale.setScalar(1.8 / size.y);

    const scaled = new THREE.Box3().setFromObject(model);
    const center = scaled.getCenter(new THREE.Vector3());

    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaled.min.y;

    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    player.add(model);

    if (gltf.animations.length) {
      playerMixer = new THREE.AnimationMixer(model);

      const findClip = (pattern) =>
        gltf.animations.find(a => pattern.test(a.name));

      const idleClip = findClip(/idle|stand/i) || gltf.animations[0];
      const walkClip = findClip(/walk|jog/i);
      const runClip = findClip(/run|sprint/i);

      playerActions.idle = playerMixer.clipAction(idleClip);
      if (walkClip) playerActions.walk = playerMixer.clipAction(walkClip);
      if (runClip) playerActions.run = playerMixer.clipAction(runClip);

      activePlayerAction = playerActions.idle;
      activePlayerAction.play();

      console.log('Sheriff animations:', gltf.animations.map(a => a.name));
    }

    console.log('REAL SHERIFF LOADED');
  },
  undefined,
  (err) => console.error('Sheriff loading failed:', err)
);

// HORSE
const horse = new THREE.Group();
scene.add(horse);
horse.position.set(3, terrainHeight(3, 4), 4);

let horseMixer = null;
const horseActions = {};
let activeHorseAction = null;

loader.load(
  '/assets/models/western-horse.glb',
  (gltf) => {
    const model = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());

    if (size.y > 0) model.scale.setScalar(2.8 / size.y);

    const scaled = new THREE.Box3().setFromObject(model);
    const center = scaled.getCenter(new THREE.Vector3());

    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaled.min.y;

    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    horse.add(model);

    if (gltf.animations.length) {
      horseMixer = new THREE.AnimationMixer(model);

      const findHorseClip = (pattern) =>
        gltf.animations.find(a => pattern.test(a.name));

      const idleClip = findHorseClip(/idle|stand/i) || gltf.animations[0];
      const walkClip = findHorseClip(/walk|trot/i);
      const runClip = findHorseClip(/run|gallop|canter/i);

      horseActions.idle = horseMixer.clipAction(idleClip);
      if (walkClip) horseActions.walk = horseMixer.clipAction(walkClip);
      if (runClip) horseActions.run = horseMixer.clipAction(runClip);

      activeHorseAction = horseActions.idle;
      activeHorseAction.play();

      console.log('Horse animations:', gltf.animations.map(a => a.name));
    }

    console.log('REAL HORSE MODEL LOADED');
  },
  undefined,
  (err) => console.error('Horse loading failed:', err)
);

// MOBILE CONTROLS
let cameraYaw = 0;
let cameraDistance = 7;
let moveX = 0;
let moveY = 0;
let jumpVelocity = 0;
let jumping = false;
let walkingTime = 0;
let isRiding = false;
let running = false;

function makeButton(label, right, bottom, action) {
  const button = document.createElement('button');
  button.textContent = label;

  Object.assign(button.style, {
    position: 'fixed',
    right: right + 'px',
    bottom: bottom + 'px',
    zIndex: '8',
    width: '62px',
    height: '62px',
    borderRadius: '50%',
    border: '2px solid #fff',
    background: 'rgba(48,35,23,0.78)',
    color: 'white',
    fontSize: '12px',
    fontWeight: 'bold',
    touchAction: 'none',
    boxShadow: '0 3px 12px #0007'
  });

  button.addEventListener('click', action);
  document.body.appendChild(button);
  return button;
}

makeButton('CAM', 18, 165, () => {
  cameraDistance = cameraDistance === 7 ? 0.45 : 7;
});

makeButton('JUMP', 18, 90, () => {
  if (!jumping && !isRiding) {
    jumping = true;
    jumpVelocity = 7;
  }
});

const rideButton = makeButton('RIDE', 18, 240, () => {
  if (!isRiding) {
    const distance = player.position.distanceTo(horse.position);

    if (distance < 9) {
      isRiding = true;
      jumping = false;
      rideButton.textContent = 'EXIT';
    } else {
      rideButton.textContent = 'NEAR HORSE';
      setTimeout(() => {
        if (!isRiding) rideButton.textContent = 'RIDE';
      }, 1200);
    }
  } else {
    isRiding = false;
    player.position.set(
      horse.position.x + 2,
      terrainHeight(horse.position.x + 2, horse.position.z),
      horse.position.z
    );
    rideButton.textContent = 'RIDE';
  }
});

makeButton('RUN', 95, 90, (e) => {
  running = !running;
  e.currentTarget.textContent = running ? 'WALK' : 'RUN';
});

// JOYSTICK
const pad = document.createElement('div');

Object.assign(pad.style, {
  position: 'fixed',
  left: '25px',
  bottom: '35px',
  width: '125px',
  height: '125px',
  borderRadius: '50%',
  background: '#22222266',
  border: '2px solid #ffffff99',
  zIndex: '8',
  touchAction: 'none'
});

const knob = document.createElement('div');

Object.assign(knob.style, {
  position: 'absolute',
  left: '37px',
  top: '37px',
  width: '48px',
  height: '48px',
  borderRadius: '50%',
  background: '#ffffffcc',
  boxShadow: '0 2px 8px #0008'
});

pad.appendChild(knob);
document.body.appendChild(pad);

let activePointer = null;

function joystickMove(e) {
  const r = pad.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;

  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const max = 38;
  const length = Math.hypot(dx, dy);

  if (length > max) {
    dx *= max / length;
    dy *= max / length;
  }

  moveX = dx / max;
  moveY = -dy / max;
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
}

pad.addEventListener('pointerdown', (e) => {
  activePointer = e.pointerId;
  pad.setPointerCapture(e.pointerId);
  joystickMove(e);
});

pad.addEventListener('pointermove', (e) => {
  if (e.pointerId === activePointer) joystickMove(e);
});

function stopJoystick(e) {
  if (e.pointerId !== activePointer) return;

  activePointer = null;
  moveX = 0;
  moveY = 0;
  knob.style.transform = 'translate(0,0)';
}

pad.addEventListener('pointerup', stopJoystick);
pad.addEventListener('pointercancel', stopJoystick);

// CAMERA DRAG
let lastTouchX = null;

renderer.domElement.addEventListener('pointerdown', (e) => {
  lastTouchX = e.clientX;
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (lastTouchX === null) return;

  cameraYaw -= (e.clientX - lastTouchX) * 0.006;
  lastTouchX = e.clientX;
});

renderer.domElement.addEventListener('pointerup', () => {
  lastTouchX = null;
});

renderer.domElement.addEventListener('pointercancel', () => {
  lastTouchX = null;
});

// GAME LOOP
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);

  horseMixer?.update(dt);
  playerMixer?.update(dt);

  const forward = new THREE.Vector3(
    -Math.sin(cameraYaw), 0, -Math.cos(cameraYaw)
  );

  const right = new THREE.Vector3(
    Math.cos(cameraYaw), 0, -Math.sin(cameraYaw)
  );

  const direction = new THREE.Vector3()
    .addScaledVector(forward, moveY)
    .addScaledVector(right, moveX);

  const isMovingNow = direction.lengthSq() > 0.01;

  if (grassWindShader) {
    grassWindShader.uniforms.uGrassTime.value = clock.elapsedTime;
  }

  if (!isRiding && playerMixer) {
    const nextPlayerAction = isMovingNow
      ? (running ? (playerActions.run || playerActions.walk) :
                   (playerActions.walk || playerActions.run))
      : playerActions.idle;

    activePlayerAction = switchAnimation(
      activePlayerAction, nextPlayerAction
    );
  }

  if (isRiding && horseMixer) {
    const nextHorseAction = isMovingNow
      ? (running ? (horseActions.run || horseActions.walk) :
                   (horseActions.walk || horseActions.run))
      : horseActions.idle;

    activeHorseAction = switchAnimation(
      activeHorseAction, nextHorseAction
    );
  }

  if (direction.lengthSq() > 0.01) {
    direction.normalize();

    const speed = isRiding
      ? (running ? 0.31 : 0.20)
      : (running ? 0.19 : 0.11);

    const mover = isRiding ? horse : player;

    mover.position.addScaledVector(direction, speed * dt * 60);

    mover.position.x = THREE.MathUtils.clamp(mover.position.x, -145, 145);
    mover.position.z = THREE.MathUtils.clamp(mover.position.z, -145, 145);

    mover.rotation.y = Math.atan2(-direction.x, -direction.z);

    walkingTime += dt * (running ? 12 : 8);

    if (isRiding) {
      horse.position.y = terrainHeight(
        horse.position.x, horse.position.z
      );
    }
  }

  if (isRiding) {
    player.position.set(
      horse.position.x,
      horse.position.y + 1.0,
      horse.position.z
    );
    player.rotation.y = horse.rotation.y;
  } else {
    if (jumping) {
      player.position.y += jumpVelocity * dt;
      jumpVelocity -= 18 * dt;

      if (player.position.y <= terrainHeight(
        player.position.x, player.position.z
      )) {
        player.position.y = terrainHeight(
          player.position.x, player.position.z
        );
        jumping = false;
        jumpVelocity = 0;
      }
    } else {
      player.position.y = terrainHeight(
        player.position.x, player.position.z
      );
    }
  }

  const target = player.position.clone();
  target.y += isRiding ? 2.6 : 1.65;

  const cameraOffset = new THREE.Vector3(
    Math.sin(cameraYaw) * cameraDistance,
    cameraDistance === 0.45 ? 0.12 : cameraDistance * 0.55,
    Math.cos(cameraYaw) * cameraDistance
  );

  camera.position.copy(target).add(cameraOffset);
  camera.lookAt(target);

  renderer.render(scene, camera);
}

// RESIZE
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
});

console.log('WILD WEST HORSEMEN WORLD READY');
animate();

// ==========================================

// ==========================================
// WILD WEST ONLINE MULTIPLAYER
// ==========================================

import { io } from 'socket.io-client';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

const onlinePlayers = new Map();
const voicePeers = new Map();

let onlineSocket = null;
let onlineReady = false;
let onlineId = null;
let lastOnlineSend = 0;
let localAudioStream = null;
let micEnabled = false;

const login = document.createElement('div');
login.innerHTML = `
<div style="position:fixed;inset:0;background:#17100beF;
z-index:100;display:flex;align-items:center;justify-content:center;
font-family:Arial;color:white">
<div style="background:#49301d;padding:25px;border:2px solid #d5a35b;
border-radius:14px;width:min(320px,85vw);text-align:center">
<h2>WILD WEST</h2>
<p>Choose your cowboy name</p>
<input id="ww-name" maxlength="18" placeholder="Cowboy name"
style="width:95%;padding:12px;margin:6px 0">
<input id="ww-room" maxlength="24" value="wild-west"
style="width:95%;padding:12px;margin:6px 0">
<button id="ww-enter" style="width:100%;padding:14px;margin-top:12px;
background:#c18a45;color:white;font-weight:bold;border:0">
ENTER WORLD</button>
<p id="ww-status">Ready</p>
</div></div>`;
document.body.appendChild(login);

const chat = document.createElement('div');
chat.style.cssText = `
position:fixed;top:12px;left:10px;width:245px;z-index:20;
display:none;background:#21180dcc;color:white;padding:8px;
border-radius:8px;font:12px Arial`;
chat.innerHTML = `
<div id="ww-messages" style="height:100px;overflow:auto"></div>
<form id="ww-form" style="display:flex;gap:4px">
<input id="ww-message" maxlength="300" placeholder="Message..."
style="min-width:0;flex:1;padding:8px">
<button style="padding:7px">SEND</button>
</form>`;
document.body.appendChild(chat);

const status = document.getElementById('ww-status');
const enter = document.getElementById('ww-enter');
const messages = document.getElementById('ww-messages');

const micButton = document.createElement('button');
micButton.textContent = 'MIC OFF';
micButton.style.cssText = `
position:fixed;top:12px;right:12px;z-index:30;
padding:12px 16px;border:2px solid white;border-radius:10px;
background:#49301d;color:white;font-weight:bold;display:none`;

document.body.appendChild(micButton);

const pingDisplay = document.createElement('div');
pingDisplay.textContent = 'PING: --';
pingDisplay.style.cssText = `
position:fixed;top:62px;right:12px;z-index:30;
padding:7px 10px;border-radius:8px;
background:#21180dcc;color:#fff;
font:bold 12px Arial;pointer-events:none`;
document.body.appendChild(pingDisplay);

let lastPingSent = 0;
let measuredPing = null;


function say(name, message) {
  const line = document.createElement('div');
  line.style.padding = '3px';
  const b = document.createElement('b');
  b.textContent = (name || 'Cowboy') + ': ';
  const span = document.createElement('span');
  span.textContent = message;
  line.append(b, span);
  messages.appendChild(line);
  messages.scrollTop = messages.scrollHeight;
}

function vectorFrom(value, fallback) {
  if (!value) return fallback.clone();
  return new THREE.Vector3(
    Number(value.x) || 0,
    Number(value.y) || 0,
    Number(value.z) || 0
  );
}

function makeRemote(data) {
  const root = new THREE.Group();

  root.userData.name = data.name || 'Cowboy';
  root.userData.playerTarget = vectorFrom(
    data.playerPosition || data.position,
    new THREE.Vector3()
  );
  root.userData.horseTarget = vectorFrom(
    data.horsePosition,
    root.userData.playerTarget.clone().add(new THREE.Vector3(2, 0, 0))
  );
  root.userData.playerRotation = Number(
    data.playerRotation ?? data.rotation ?? 0
  );
  root.userData.horseRotation = Number(
    data.horseRotation ?? data.rotation ?? 0
  );
  root.userData.playerVisual = new THREE.Group();
  root.userData.horseVisual = new THREE.Group();
  root.userData.visualsReady = false;

  scene.add(root);
  root.add(root.userData.playerVisual);
  root.add(root.userData.horseVisual);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 100;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#21180dcc';
  ctx.fillRect(0, 0, 512, 100);
  ctx.fillStyle = 'white';
  ctx.font = 'bold 42px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(root.userData.name, 256, 65);

  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    depthTest: false
  }));
  sprite.scale.set(3.2, 0.65, 1);
  root.add(sprite);
  root.userData.label = sprite;

  return root;
}

function ensureRemoteVisuals(root) {
  const ud = root.userData;

  if (!ud.playerVisualReady && player.children.length > 0) {
    ud.playerVisual.add(skeletonClone(player.children[0]));
    ud.playerVisualReady = true;
  }

  if (!ud.horseVisualReady && horse.children.length > 0) {
    ud.horseVisual.add(skeletonClone(horse.children[0]));
    ud.horseVisualReady = true;
  }

  ud.visualsReady =
    Boolean(ud.playerVisualReady && ud.horseVisualReady);
}

function addRemote(data) {
  if (!data || !data.id || data.id === onlineId) return;

  let root = onlinePlayers.get(data.id);

  if (!root) {
    root = makeRemote(data);
    onlinePlayers.set(data.id, root);
  }

  updateRemote(root, data);
  ensureRemoteVisuals(root);
}

function updateRemote(root, data) {
  const ud = root.userData;

  if (data.playerPosition || data.position) {
    ud.playerTarget.copy(vectorFrom(
      data.playerPosition || data.position,
      ud.playerTarget
    ));
  }

  if (data.horsePosition) {
    ud.horseTarget.copy(vectorFrom(data.horsePosition, ud.horseTarget));
  }

  if (data.playerRotation !== undefined || data.rotation !== undefined) {
    ud.playerRotation = Number(data.playerRotation ?? data.rotation) || 0;
  }

  if (data.horseRotation !== undefined || data.rotation !== undefined) {
    ud.horseRotation = Number(data.horseRotation ?? data.rotation) || 0;
  }

  if (data.name) ud.name = data.name;
}

function removeRemote(id) {
  const root = onlinePlayers.get(id);
  if (root) {
    scene.remove(root);
    root.traverse(obj => {
      if (obj.isSprite) {
        obj.material.map?.dispose();
        obj.material.dispose();
      }
    });
    onlinePlayers.delete(id);
  }

  const pc = voicePeers.get(id);
  if (pc) {
    pc.close();
    voicePeers.delete(id);
  }

  const audio = document.getElementById('ww-audio-' + id);
  if (audio) audio.remove();
}

// GROUP VOICE - WebRTC
const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

function sendVoiceSignal(id, signal) {
  if (onlineSocket?.connected) {
    onlineSocket.emit('voiceSignal', { target: id, signal });
  }
}

function createVoicePeer(id) {
  if (!id || id === onlineId) return null;
  if (voicePeers.has(id)) return voicePeers.get(id);

  const pc = new RTCPeerConnection(rtcConfig);
  const transceiver = pc.addTransceiver('audio', {
    direction: 'recvonly'
  });

  pc._audioTransceiver = transceiver;
  pc._makingOffer = false;
  pc._ignoreOffer = false;
  pc._polite = String(onlineId) > String(id);

  pc.onicecandidate = event => {
    if (event.candidate) {
      sendVoiceSignal(id, {
        type: 'candidate',
        candidate: event.candidate
      });
    }
  };

  pc.ontrack = event => {
    let audio = document.getElementById('ww-audio-' + id);
    if (!audio) {
      audio = document.createElement('audio');
      audio.id = 'ww-audio-' + id;
      audio.autoplay = true;
      audio.playsInline = true;
      document.body.appendChild(audio);
    }
    audio.srcObject = event.streams[0];
    audio.play().catch(() => {});
  };

  pc.onnegotiationneeded = async () => {
    try {
      pc._makingOffer = true;
      await pc.setLocalDescription();
      sendVoiceSignal(id, {
        type: 'description',
        description: pc.localDescription
      });
    } catch (err) {
      console.error('Voice negotiation failed:', err);
    } finally {
      pc._makingOffer = false;
    }
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') {
      console.warn('Voice connection failed with', id);
    }
  };

  voicePeers.set(id, pc);

  if (localAudioStream) {
    attachLocalAudio(pc);
  }

  return pc;
}

function attachLocalAudio(pc) {
  if (!localAudioStream || !pc._audioTransceiver) return;

  const track = localAudioStream.getAudioTracks()[0];
  if (!track) return;

  pc._audioTransceiver.sender.replaceTrack(track).catch(console.error);
  pc._audioTransceiver.direction = 'sendrecv';
}

async function handleVoiceSignal(data) {
  if (!data || !data.from || !data.signal) return;

  const pc = createVoicePeer(data.from);
  if (!pc) return;

  const signal = data.signal;

  try {
    if (signal.type === 'candidate') {
      if (signal.candidate && !pc._ignoreOffer) {
        await pc.addIceCandidate(signal.candidate);
      }
      return;
    }

    if (signal.type !== 'description' || !signal.description) return;

    const description = signal.description;
    const collision =
      description.type === 'offer' &&
      (pc._makingOffer || pc.signalingState !== 'stable');

    pc._ignoreOffer = !pc._polite && collision;
    if (pc._ignoreOffer) return;

    if (collision && pc._polite) {
      await pc.setLocalDescription({ type: 'rollback' });
    }

    await pc.setRemoteDescription(description);

    if (description.type === 'offer') {
      await pc.setLocalDescription();
      sendVoiceSignal(data.from, {
        type: 'description',
        description: pc.localDescription
      });
    }
  } catch (err) {
    console.error('Voice signal error:', err);
  }
}

async function toggleMicrophone() {
  if (!localAudioStream) {
    if (!navigator.mediaDevices?.getUserMedia) {
      say('VOICE', 'Microphone requires HTTPS or localhost');
      return;
    }

    try {
      localAudioStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      });

      for (const pc of voicePeers.values()) {
        attachLocalAudio(pc);
      }
    } catch (err) {
      say('VOICE', 'Microphone permission denied: ' + err.message);
      return;
    }
  }

  micEnabled = !micEnabled;

  for (const track of localAudioStream.getAudioTracks()) {
    track.enabled = micEnabled;
  }

  micButton.textContent = micEnabled ? 'MIC ON' : 'MIC OFF';
  micButton.style.background = micEnabled ? '#276b35' : '#49301d';
  say('VOICE', micEnabled ? 'Microphone enabled' : 'Microphone muted');
}

micButton.addEventListener('click', toggleMicrophone);

function connectWildWest(name, room) {
  const address = [location.protocol, "//", location.host].join("");

  status.textContent = 'Connecting...';
  enter.disabled = true;

  onlineSocket = io(address, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    timeout: 10000
  });

  onlineSocket.on('connect', () => {
    onlineSocket.emit('joinRoom', { name, room }, result => {
      if (!result?.ok) {
        status.textContent = result?.error === 'ROOM_FULL'
          ? 'Room is full'
          : 'Could not join';
        enter.disabled = false;
        return;
      }

      onlineId = result.id;
      onlineReady = true;

      (result.players || []).forEach(data => {
        addRemote(data);
        createVoicePeer(data.id);
      });

      login.remove();
      chat.style.display = 'block';
      micButton.style.display = 'block';
      say('SYSTEM', 'Welcome to Wild West!');
    });
  });

  onlineSocket.on('ww:pong', sentAt => {
    const value = Date.now() - Number(sentAt);
    if (!Number.isFinite(value) || value < 0 || value > 60000) return;
    measuredPing = value;
    pingDisplay.textContent = 'PING: ' + measuredPing + ' ms';
  });

  onlineSocket.on('connect_error', err => {
    status.textContent = 'Connection error: ' + err.message;
    enter.disabled = false;
  });

  onlineSocket.on('playerJoined', data => {
    addRemote(data);
    createVoicePeer(data.id);
    say('SYSTEM', (data.name || 'Cowboy') + ' joined');
  });

  onlineSocket.on('playerMoved', data => {
    let root = onlinePlayers.get(data.id);
    if (!root) {
      addRemote(data);
      root = onlinePlayers.get(data.id);
    }
    if (root) updateRemote(root, data);
  });

  onlineSocket.on('playerLeft', data => {
    removeRemote(data.id);
    say('SYSTEM', (data.name || 'Cowboy') + ' left');
  });

  onlineSocket.on('chatMessage', data => {
    say(data.name, data.message);
  });

  onlineSocket.on('voiceSignal', handleVoiceSignal);

  onlineSocket.on('disconnect', () => {
    onlineReady = false;
    say('SYSTEM', 'Disconnected');
  });
}

enter.addEventListener('click', () => {
  const name = document.getElementById('ww-name').value.trim();
  const room = document.getElementById('ww-room').value.trim();

  if (!name || !room) {
    status.textContent = 'Enter name and room';
    return;
  }

  connectWildWest(name, room);
});

document.getElementById('ww-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = document.getElementById('ww-message');
  const message = input.value.trim();

  if (message && onlineReady) {
    onlineSocket.emit('chatMessage', { message });
    input.value = '';
  }
});

setInterval(() => {
  if (!onlineReady || !onlineSocket?.connected) return;

  const now = Date.now();
  if (now - lastOnlineSend < 100) return;
  lastOnlineSend = now;

  onlineSocket.emit('playerMove', {
    playerPosition: {
      x: player.position.x,
      y: player.position.y,
      z: player.position.z
    },
    playerRotation: player.rotation.y,
    horsePosition: {
      x: horse.position.x,
      y: horse.position.y,
      z: horse.position.z
    },
    horseRotation: horse.rotation.y,
    isRiding
  });
}, 100);

setInterval(() => {
  if (!onlineReady || !onlineSocket?.connected) {
    pingDisplay.textContent = 'PING: --';
    return;
  }
  lastPingSent = Date.now();
  onlineSocket.emit('ww:ping', lastPingSent);
}, 1500);

function smoothOnlinePlayers() {
  for (const root of onlinePlayers.values()) {
    ensureRemoteVisuals(root);

    const ud = root.userData;
    ud.playerVisual.position.lerp(ud.playerTarget, 0.25);
    ud.horseVisual.position.lerp(ud.horseTarget, 0.25);

    ud.playerVisual.rotation.y += Math.atan2(
      Math.sin(ud.playerRotation - ud.playerVisual.rotation.y),
      Math.cos(ud.playerRotation - ud.playerVisual.rotation.y)
    ) * 0.2;

    ud.horseVisual.rotation.y += Math.atan2(
      Math.sin(ud.horseRotation - ud.horseVisual.rotation.y),
      Math.cos(ud.horseRotation - ud.horseVisual.rotation.y)
    ) * 0.2;

    ud.label.position.set(
      ud.playerVisual.position.x,
      ud.playerVisual.position.y + 3.2,
      ud.playerVisual.position.z
    );
  }

  requestAnimationFrame(smoothOnlinePlayers);
}

smoothOnlinePlayers();

console.log('WILD WEST ONLINE CLIENT READY');



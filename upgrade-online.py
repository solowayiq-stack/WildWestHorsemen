from pathlib import Path
import shutil

main = Path("src/main.js")
server = Path("server.cjs")

m = main.read_text()
s = server.read_text()

# Safety checks
required_main = [
    "const grassMaterial = new THREE.MeshStandardMaterial({",
    "function ensureRemoteVisuals(root) {",
    "function animate() {",
    "let playerMixer = null;",
    "let horseMixer = null;"
]
required_server = [
    "socket.on('playerMove'",
    "socket.on('chatMessage'"
]

for item in required_main:
    if item not in m:
        raise SystemExit("Missing main.js section: " + item)

for item in required_server:
    if item not in s:
        raise SystemExit("Missing server.cjs section: " + item)

shutil.copy2(main, "src/main.js.before-world-upgrade")
shutil.copy2(server, "server.cjs.before-world-upgrade")

# Wind animation for instanced grass
grass_old = """const grassMaterial = new THREE.MeshStandardMaterial({
  color: 0x83a94c,
  roughness: 1,
  side: THREE.DoubleSide
});"""

grass_new = """const grassMaterial = new THREE.MeshStandardMaterial({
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

grassMaterial.customProgramCacheKey = () => 'wild-west-grass-wind-v1';"""

if grass_old not in m:
    raise SystemExit("Grass material block did not match; no changes made.")
m = m.replace(grass_old, grass_new, 1)

# Separate readiness flags prevent repeated model cloning
start = m.index("function ensureRemoteVisuals(root) {")
end = m.index("\n}\n", start) + 3

new_function = """function ensureRemoteVisuals(root) {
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
"""
m = m[:start] + new_function + m[end:]

# Animation action collections
m = m.replace(
    "let playerMixer = null;",
    """let playerMixer = null;
const playerActions = {};
let activePlayerAction = null;

function switchAnimation(current, next) {
  if (!next || current === next) return next || current;
  if (current) current.fadeOut(0.18);
  next.reset().fadeIn(0.18).play();
  return next;
}""",
    1
)

m = m.replace(
    "let horseMixer = null;",
    """let horseMixer = null;
const horseActions = {};
let activeHorseAction = null;""",
    1
)

# Replace player animation initialization
old_player_anim = """    if (gltf.animations.length) {
      playerMixer = new THREE.AnimationMixer(model);
      const idle = gltf.animations.find(a =>
        /idle|stand/i.test(a.name)
      ) || gltf.animations[0];

      playerMixer.clipAction(idle).play();
      console.log('Sheriff animation:', idle.name);
    }"""

new_player_anim = """    if (gltf.animations.length) {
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
    }"""

if old_player_anim not in m:
    raise SystemExit("Player animation block did not match; no changes made.")
m = m.replace(old_player_anim, new_player_anim, 1)

# Replace horse animation initialization
old_horse_anim = """    if (gltf.animations.length) {
      horseMixer = new THREE.AnimationMixer(model);
      horseMixer.clipAction(gltf.animations[0]).play();
    }"""

new_horse_anim = """    if (gltf.animations.length) {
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
    }"""

if old_horse_anim not in m:
    raise SystemExit("Horse animation block did not match; no changes made.")
m = m.replace(old_horse_anim, new_horse_anim, 1)

# Animation switching and wind clock in game loop
needle = """  const direction = new THREE.Vector3()
    .addScaledVector(forward, moveY)
    .addScaledVector(right, moveX);

  if (direction.lengthSq() > 0.01) {"""

replacement = """  const direction = new THREE.Vector3()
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

  if (direction.lengthSq() > 0.01) {"""

if needle not in m:
    raise SystemExit("Movement loop insertion point not found; no changes made.")
m = m.replace(needle, replacement, 1)

# Ping display
mic_marker = "document.body.appendChild(micButton);"
ping_code = """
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
"""

if mic_marker not in m:
    raise SystemExit("Microphone button insertion point not found.")
m = m.replace(mic_marker, ping_code, 1)

# Handle ping response
socket_marker = """  onlineSocket.on('connect_error', err => {"""
ping_listener = """  onlineSocket.on('ww:pong', sentAt => {
    const value = Date.now() - Number(sentAt);
    if (!Number.isFinite(value) || value < 0 || value > 60000) return;
    measuredPing = value;
    pingDisplay.textContent = 'PING: ' + measuredPing + ' ms';
  });

  onlineSocket.on('connect_error', err => {"""

if socket_marker not in m:
    raise SystemExit("Socket event insertion point not found.")
m = m.replace(socket_marker, ping_listener, 1)

# Periodic ping measurement
ping_interval_marker = "function smoothOnlinePlayers() {"
ping_interval = """setInterval(() => {
  if (!onlineReady || !onlineSocket?.connected) {
    pingDisplay.textContent = 'PING: --';
    return;
  }
  lastPingSent = Date.now();
  onlineSocket.emit('ww:ping', lastPingSent);
}, 1500);

function smoothOnlinePlayers() {"""

if ping_interval_marker not in m:
    raise SystemExit("Online smoothing insertion point not found.")
m = m.replace(ping_interval_marker, ping_interval, 1)

# Server ping-pong event
server_marker = "  socket.on('chatMessage', (data = {}) => {"
server_ping = """  socket.on('ww:ping', (sentAt) => {
    if (!socket.data.room) return;
    socket.emit('ww:pong', Number(sentAt) || 0);
  });

  socket.on('chatMessage', (data = {}) => {"""

if server_marker not in s:
    raise SystemExit("Server chat insertion point not found.")
s = s.replace(server_marker, server_ping, 1)

# Commit both only after all transformations succeeded
main.write_text(m)
server.write_text(s)

print("WORLD UPGRADE APPLIED")
print("Grass wind, animation switching, remote clone safety, and ping added.")
print("Backups: src/main.js.before-world-upgrade and server.cjs.before-world-upgrade")

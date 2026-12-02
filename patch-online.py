from pathlib import Path

p = Path("src/main.js")
s = p.read_text()
marker = "// WILD WEST ONLINE MULTIPLAYER"
if marker not in s:
    raise SystemExit("Online section not found. No changes made.")

new = r'''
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
  if (root.userData.visualsReady) return;

  if (player.children.length > 0) {
    const cowboy = skeletonClone(player.children[0]);
    root.userData.playerVisual.add(cowboy);
  }

  if (horse.children.length > 0) {
    const horseModel = skeletonClone(horse.children[0]);
    root.userData.horseVisual.add(horseModel);
  }

  if (player.children.length > 0 && horse.children.length > 0) {
    root.userData.visualsReady = true;
  }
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
  const address = `${location.protocol}//${location.hostname}:3001`;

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
'''

p.write_text(s[:s.index(marker)] + new)

server = Path("server.cjs")
ss = server.read_text()

a = ss.index("    const player = {", ss.index("socket.on('joinRoom'"))
b = ss.index("    socket.data.room", a)

ss = ss[:a] + """    const player = {
      id: socket.id,
      name: cleanName(data.name),
      character: 'sheriff',
      horse: 'western-horse',
      playerPosition: { x: 0, y: 0, z: 0 },
      playerRotation: 0,
      horsePosition: { x: 3, y: 0, z: 4 },
      horseRotation: 0,
      isRiding: false,
      position: { x: 0, y: 0, z: 0 },
      rotation: 0
    };

""" + ss[b:]

a = ss.index("  socket.on('playerMove',")
b = ss.index("  socket.on('chatMessage',", a)

ss = ss[:a] + r"""  socket.on('playerMove', (data = {}) => {
    const room = socket.data.room;
    const player = socket.data.player;
    if (!room || !player) return;

    function safePosition(value, fallback) {
      const x = Number(value?.x);
      const y = Number(value?.y);
      const z = Number(value?.z);
      if (![x, y, z].every(Number.isFinite)) return fallback;
      return {
        x: Math.max(-10000, Math.min(10000, x)),
        y: Math.max(-100, Math.min(1000, y)),
        z: Math.max(-10000, Math.min(10000, z))
      };
    }

    const oldPlayer = player.playerPosition || player.position;
    const oldHorse = player.horsePosition || oldPlayer;

    player.playerPosition = safePosition(
      data.playerPosition || data.position ||
      { x: data.x, y: data.y, z: data.z },
      oldPlayer
    );

    player.horsePosition = safePosition(
      data.horsePosition,
      oldHorse
    );

    const playerRotation = Number(data.playerRotation ?? data.rotation ?? 0);
    const horseRotation = Number(data.horseRotation ?? data.rotation ?? 0);

    if (!Number.isFinite(playerRotation) || !Number.isFinite(horseRotation)) return;

    player.playerRotation = playerRotation;
    player.horseRotation = horseRotation;
    player.isRiding = Boolean(data.isRiding);

    // Backward-compatible position fields
    player.position = player.playerPosition;
    player.rotation = player.playerRotation;

    socket.to(room).volatile.emit('playerMoved', {
      id: socket.id,
      name: player.name,
      playerPosition: player.playerPosition,
      playerRotation: player.playerRotation,
      horsePosition: player.horsePosition,
      horseRotation: player.horseRotation,
      isRiding: player.isRiding
    });
  });

""" + ss[b:]

server.write_text(ss)
print("Online multiplayer patch applied.")

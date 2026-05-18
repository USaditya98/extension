// ═══════════════════════════════════════════
//  CAPTURE PRO  —  LAN Meeting Engine (v2.5)
//  Feature: Tab Tracking & Reporting
// ═══════════════════════════════════════════

let ws = null;
let myId = 'EMP_' + Math.random().toString(36).substr(2, 5).toUpperCase();
let myName = 'Guest';
let myRoom = null;
let role = null;
let localStream = null;
let screenStream = null;
let peerConnections = {}; 
let localMicOn = true;
let localCamOn = true;
let isSharingScreen = false;
let callStartTime = null;
let previewStream = null;
let serverUrl = 'ws://localhost:8765';
let sessionTabTimes = {}; // domain -> { ms }

const OFFLINE_ICE = { iceServers: [], iceTransportPolicy: 'all', bundlePolicy: 'max-bundle' };
const ONLINE_ICE  = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
let ICE_CONFIG = OFFLINE_ICE;

const lobby       = document.getElementById('lobby');
const setupModal  = document.getElementById('setup-modal');
const roomEl      = document.getElementById('room');
const videoGrid   = document.getElementById('video-grid');
const callTimerEl = document.getElementById('call-timer');
const meetingIdText = document.getElementById('meeting-id-text');

function toast(msg, ms = 3000) {
  const c = document.getElementById('toast-container'); if (!c) return;
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), ms);
}

// ── WebRTC Core ────────────────────────────────
function makePeerConnection(peerId, peerName, isOfferer) {
  if (peerConnections[peerId]) { try { peerConnections[peerId].pc.close(); } catch(e) {} }
  const pc = new RTCPeerConnection(ICE_CONFIG);
  const entry = { pc, dc: null, name: peerName, micOn: true, camOn: true, lastPing: Date.now(), tabStats: {} };
  peerConnections[peerId] = entry;

  if (isOfferer) {
    const dc = pc.createDataChannel('office-comm');
    setupDataChannel(dc, peerId);
    entry.dc = dc;
  }
  pc.ondatachannel = (e) => { setupDataChannel(e.channel, peerId); entry.dc = e.channel; };

  if (localStream) localStream.getTracks().forEach(t => pc.addTrack(t, localStream));

  pc.onicecandidate = (e) => { if (e.candidate) signal({ type: 'ice-candidate', to: peerId, candidate: e.candidate }); };
  pc.ontrack = (e) => {
    if (!document.getElementById(`tile-${peerId}`)) createTile(peerId, e.streams[0], peerName, false);
    updateParticipantsList();
  };
  return pc;
}

function setupDataChannel(channel, peerId) {
  channel.onmessage = (e) => {
    try {
      const msg = JSON.parse(e.data);
      if (msg.type === 'PING') { peerConnections[peerId].lastPing = Date.now(); return; }
      if (msg.type === 'tab-update') { peerConnections[peerId].tabStats = msg.data; if(document.getElementById('tabtime-panel').classList.contains('open')) updateTabTimeUI(); return; }
      msg.from = peerId;
      handleSignal(msg);
    } catch (err) {}
  };
}

// ── Tab Tracking Logic ────────────────────────
function startTabTimeTracking() {
  if (!chrome || !chrome.tabs) { console.warn("Tab tracking not available (not in extension context)"); return; }
  setInterval(async () => {
    try {
      const allTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (allTabs && allTabs[0]) {
        const url = allTabs[0].url;
        if (url) {
            const domain = new URL(url).hostname.replace('www.', '');
            if (!sessionTabTimes[domain]) sessionTabTimes[domain] = { ms: 0 };
            sessionTabTimes[domain].ms += 1000;
            
            // Sync to others (Every 5 seconds)
            if (sessionTabTimes[domain].ms % 5000 === 0) {
                signal({ type: 'tab-update', data: sessionTabTimes });
            }
        }
      }
      if (document.getElementById('tabtime-panel').classList.contains('open')) updateTabTimeUI();
    } catch (e) {}
  }, 1000);
}

function fmtMs(ms) {
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${m}m ${s}s`;
}

function updateTabTimeUI() {
    const list = document.getElementById('tab-stats-list');
    if (!list) return;

    let html = `<h4>Your Stats</h4>`;
    const mySorted = Object.entries(sessionTabTimes).sort((a,b) => b[1].ms - a[1].ms);
    html += mySorted.map(([domain, d]) => `<div class="tab-stat-detailed"><span>${domain}</span><b>${fmtMs(d.ms)}</b></div>`).join('');

    Object.values(peerConnections).forEach(p => {
        if (p.tabStats && Object.keys(p.tabStats).length > 0) {
            html += `<h4 style="margin-top:20px">${p.name}'s Stats</h4>`;
            const pSorted = Object.entries(p.tabStats).sort((a,b) => b[1].ms - a[1].ms);
            html += pSorted.map(([domain, d]) => `<div class="tab-stat-detailed"><span>${domain}</span><b>${fmtMs(d.ms)}</b></div>`).join('');
        }
    });
    list.innerHTML = html;
}

// ── Signaling ──────────────────────────────────
function signal(obj) {
  const message = JSON.stringify(obj);
  if (ws && ws.readyState === WebSocket.OPEN) { ws.send(message); return; }
  if (obj.type === 'offer' || obj.type === 'answer') {
    document.getElementById('local-sdp').value = btoa(message);
    document.getElementById('manual-modal').style.display = 'flex';
  } else {
    Object.values(peerConnections).forEach(p => { if (p.dc && p.dc.readyState === 'open') p.dc.send(message); });
  }
}

async function handleSignal(msg) {
  switch (msg.type) {
    case 'joined':
      myId = msg.yourId; myRoom = msg.room;
      meetingIdText.textContent = msg.room;
      for (const p of msg.peers) await createOffer(p.id, p.name);
      break;
    case 'peer-joined': toast(`🟢 ${msg.name} joined`); updateParticipantsList(); break;
    case 'offer': await handleOffer(msg.from || msg.id, msg.fromName, msg.offer || msg); break;
    case 'answer': 
      const entry = peerConnections[msg.from || msg.id];
      if (entry && entry.pc.signalingState === 'have-local-offer') {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.answer || msg));
      }
      break;
    case 'ice-candidate':
      const p = peerConnections[msg.from];
      if (p && msg.candidate) try { await p.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch {}
      break;
    case 'chat': addChatMsg(msg.text, false, msg.fromName); break;
    case 'peer-left': removeTile(msg.peerId); delete peerConnections[msg.peerId]; updateParticipantsList(); break;
  }
}

async function createOffer(peerId, peerName) {
  const pc = makePeerConnection(peerId, peerName, true);
  const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
  signal({ type: 'offer', to: peerId, offer: pc.localDescription, fromName: myName });
}

async function handleOffer(fromId, fromName, offerDesc) {
  const pc = makePeerConnection(fromId, fromName, false);
  await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
  const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
  signal({ type: 'answer', to: fromId, answer: pc.localDescription, fromName: myName });
}

// ── UI Logic ──────────────────────────────────
function createTile(id, stream, label, muted) {
  if (document.getElementById(`tile-${id}`)) return;
  const tile = document.createElement('div');
  tile.className = 'video-tile'; tile.id = `tile-${id}`;
  const video = document.createElement('video');
  video.autoplay = true; video.playsInline = true; video.muted = muted;
  if (stream) video.srcObject = stream;
  tile.appendChild(video);
  const lbl = document.createElement('div');
  lbl.className = 'tile-label'; lbl.textContent = label;
  tile.appendChild(lbl);
  videoGrid.appendChild(tile); relayoutGrid();
}
function removeTile(id) { document.getElementById(`tile-${id}`)?.remove(); relayoutGrid(); }
function relayoutGrid() {
  const n = videoGrid.children.length;
  videoGrid.style.gridTemplateColumns = n <= 1 ? '1fr' : n <= 4 ? 'repeat(2,1fr)' : 'repeat(3,1fr)';
}

async function openSetup(r) {
  role = r; lobby.style.display = 'none'; setupModal.style.display = 'flex';
  try {
    if (previewStream) previewStream.getTracks().forEach(t => t.stop());
    previewStream = await navigator.mediaDevices.getUserMedia({ video:true, audio:true });
    document.getElementById('preview-video').srcObject = previewStream;
  } catch { toast('⚠️ Camera blocked'); }
}

document.getElementById('enter-room-btn').onclick = async () => {
  myName = document.getElementById('display-name-input').value.trim() || 'Guest';
  const room = document.getElementById('room-id-input').value.trim().toUpperCase() || 'OFFICE';
  serverUrl = document.getElementById('server-url-input').value.trim() || serverUrl;
  if (previewStream) { previewStream.getTracks().forEach(t => t.stop()); previewStream = null; }
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ video:true, audio:true });
  } catch {
    localStream = await navigator.mediaDevices.getUserMedia({ video:false, audio:true });
    toast('🎙️ Audio-Only Mode');
  }
  setupModal.style.display = 'none'; roomEl.style.display = 'flex';
  createTile('local', localStream, `${myName} (You)`, true);
  startCallTimer(); startTabTimeTracking();
  connectSignaling(serverUrl, () => signal({ type: 'join', room, name: myName }));
};

function connectSignaling(url, onReady) {
  try {
    ws = new WebSocket(url);
    ws.onopen = () => { toast('✅ Server Connected'); onReady(); };
    ws.onerror = () => { toast('❌ Server unreachable.'); };
    ws.onmessage = (e) => handleSignal(JSON.parse(e.data));
  } catch (e) { toast('❌ Connection Error'); }
}

// ── Manual Handshake ──────────────────────────
async function startManualExchange() {
    document.getElementById('manual-modal').style.display = 'flex';
    const pc = makePeerConnection('manual-peer', 'Remote Peer', true);
    pc.onicecandidate = (e) => {
        if (!e.candidate) {
            document.getElementById('local-sdp').value = btoa(JSON.stringify({ type: pc.localDescription.type, sdp: pc.localDescription.sdp, fromName: myName }));
            toast('✅ Key Ready!');
        }
    };
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
}
document.getElementById('enter-manual-btn').onclick = async () => {
    myName = document.getElementById('display-name-manual').value.trim() || 'Guest';
    if (previewStream) { previewStream.getTracks().forEach(t => t.stop()); previewStream = null; }
    try { localStream = await navigator.mediaDevices.getUserMedia({ video:true, audio:true }); } catch { localStream = null; }
    setupModal.style.display = 'none'; roomEl.style.display = 'flex';
    createTile('local', localStream, `${myName} (You)`, true);
    startCallTimer(); startTabTimeTracking(); startManualExchange();
};
document.getElementById('connect-manual-btn').onclick = async () => {
    const raw = document.getElementById('remote-sdp').value.trim();
    if (!raw) return;
    try {
        const data = JSON.parse(atob(raw));
        if (data.type === 'offer') {
            const pc = makePeerConnection('manual-peer', data.fromName || 'Peer', false);
            await pc.setRemoteDescription(new RTCSessionDescription(data));
            const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
            document.getElementById('local-sdp').value = btoa(JSON.stringify({ type: ans.type, sdp: ans.sdp, fromName: myName }));
        } else if (data.type === 'answer') {
            const p = peerConnections['manual-peer'];
            if (p) { await p.pc.setRemoteDescription(new RTCSessionDescription(data)); document.getElementById('manual-modal').style.display = 'none'; }
        }
    } catch (e) { toast('❌ Invalid key'); }
};

// ── UI Listeners ─────────────────────────────
document.getElementById('btn-host').onclick = () => openSetup('host');
document.getElementById('btn-join-card').onclick = () => openSetup('joiner');
document.getElementById('tab-auto').onclick = () => {
    document.getElementById('setup-auto-section').style.display = 'block';
    document.getElementById('setup-manual-section').style.display = 'none';
};
document.getElementById('tab-manual').onclick = () => {
    document.getElementById('setup-manual-section').style.display = 'block';
    document.getElementById('setup-auto-section').style.display = 'none';
};
document.getElementById('mic-btn').onclick = () => {
    localMicOn = !localMicOn;
    localStream?.getAudioTracks().forEach(t => t.enabled = localMicOn);
    document.getElementById('mic-btn').classList.toggle('off', !localMicOn);
};
document.getElementById('cam-btn').onclick = () => {
    localCamOn = !localCamOn;
    localStream?.getVideoTracks().forEach(t => t.enabled = localCamOn);
    document.getElementById('cam-btn').classList.toggle('off', !localCamOn);
};
document.getElementById('chat-btn').onclick = () => document.getElementById('chat-panel').classList.toggle('open');
document.getElementById('participants-btn').onclick = () => { updateParticipantsList(); document.getElementById('participants-panel').classList.toggle('open'); };
document.getElementById('tabtime-btn').onclick = () => { updateTabTimeUI(); document.getElementById('tabtime-panel').classList.toggle('open'); };
document.getElementById('chat-close').onclick = () => document.getElementById('chat-panel').classList.remove('open');
document.getElementById('participants-close').onclick = () => document.getElementById('participants-panel').classList.remove('open');
document.getElementById('tabtime-close').onclick = () => document.getElementById('tabtime-panel').classList.remove('open');
document.getElementById('copy-sdp').onclick = () => { document.getElementById('local-sdp').select(); document.execCommand('copy'); toast('📋 Copied!'); };
document.getElementById('close-manual').onclick = () => document.getElementById('manual-modal').style.display = 'none';
document.getElementById('chat-send-btn').onclick = sendChat;
document.getElementById('chat-input').onkeydown = (e) => { if (e.key === 'Enter') sendChat(); };
document.getElementById('end-call-btn').onclick = () => location.reload();

function sendChat() {
    const inp = document.getElementById('chat-input');
    const txt = inp.value.trim(); if (!txt) return;
    inp.value = ''; addChatMsg(txt, true);
    signal({ type: 'chat', text: txt, fromName: myName });
}
function addChatMsg(t, me, s = 'Peer') {
    const c = document.getElementById('chat-msgs');
    const d = document.createElement('div');
    d.className = `chat-msg ${me ? 'me' : 'them'}`;
    d.innerHTML = `<div class="chat-bubble">${t}</div><div class="chat-meta">${me ? 'You' : s}</div>`;
    c.appendChild(d); c.scrollTop = c.scrollHeight;
}
function updateParticipantsList() {
    const l = document.getElementById('participants-list'); if (!l) return;
    l.innerHTML = `<div class="participant-item">${myName} (You)</div>` + 
        Object.values(peerConnections).map(p => `<div class="participant-item">${p.name}</div>`).join('');
}
function startCallTimer() {
    callStartTime = Date.now();
    setInterval(() => {
        const d = Date.now() - callStartTime;
        const m = String(Math.floor((d % 3600000) / 60000)).padStart(2, '0');
        const s = String(Math.floor((d % 60000) / 1000)).padStart(2, '0');
        document.getElementById('call-timer').textContent = `${m}:${s}`;
    }, 1000);
}

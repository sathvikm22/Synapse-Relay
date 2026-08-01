import { OBSTACLES, WORLD, collidesWithObstacle, stepPosition } from "./simulation.js?v=1.1.0";

const VIEW_IDS = ["landing", "lobby", "game", "result"];
const WIDTH = WORLD.width;
const HEIGHT = WORLD.height;
const PLAYER_RADIUS = WORLD.radius;
const SPEED = 255;
const WIN_SCORE = 5;

const canvas = document.querySelector("#arena");
const context = canvas.getContext("2d");
const elements = {
  tick: document.querySelector("#metric-tick"), rtt: document.querySelector("#metric-rtt"),
  seq: document.querySelector("#metric-seq"), error: document.querySelector("#metric-error"),
  pending: document.querySelector("#metric-pending"), loss: document.querySelector("#metric-loss"),
  p1Score: document.querySelector("#p1-score"), p2Score: document.querySelector("#p2-score"),
  p1Name: document.querySelector("#p1-name"), p2Name: document.querySelector("#p2-name"),
  p1Role: document.querySelector("#p1-role"), p2Role: document.querySelector("#p2-role"),
  timer: document.querySelector("#round-timer"), message: document.querySelector("#round-message"),
  flash: document.querySelector("#tag-flash"), events: document.querySelector("#event-log"),
  activity: document.querySelector("#activity-bars"), toast: document.querySelector("#toast"),
  finalP1: document.querySelector("#final-p1"), finalP2: document.querySelector("#final-p2"),
  roomCode: document.querySelector("#room-code"), lobbyPlayer: document.querySelector("#lobby-player-one"),
  lobbyPlayerOneStatus: document.querySelector("#lobby-player-one-status"), lobbyPlayerOneReady: document.querySelector("#lobby-player-one-ready"),
  lobbyPlayerTwo: document.querySelector("#lobby-player-two"), lobbyPlayerTwoStatus: document.querySelector("#lobby-player-two-status"), lobbyPlayerTwoReady: document.querySelector("#lobby-player-two-ready"),
  lobbyMatchStatus: document.querySelector("#lobby-match-status"), launchRoom: document.querySelector("#launch-room"),
  navRoomCode: document.querySelector("#nav-room-code"), navMode: document.querySelector("#nav-connection-mode"),
  connectionMode: document.querySelector("#connection-mode"), connectionStatus: document.querySelector("#connection-status"),
  connectionDetail: document.querySelector("#connection-detail"),
  arenaModeLabel: document.querySelector("#arena-mode-label"), arenaModeDetail: document.querySelector("#arena-mode-detail"),
  averageRtt: document.querySelector("#perf-average-rtt"), performanceLoss: document.querySelector("#perf-loss"),
  reconciliations: document.querySelector("#perf-reconciliations"), averageError: document.querySelector("#perf-average-error"),
  resultAverageRtt: document.querySelector("#result-average-rtt"), resultReconciliations: document.querySelector("#result-reconciliations"), resultAverageError: document.querySelector("#result-average-error"),
};

const keys = new Set();
const touchPointers = new Map();
const simulation = { tick: 1842, sequence: 0, timer: 90, accumulator: 0, lastFrame: 0, running: false, muted: false, events: [], activity: Array(30).fill(0) };
const players = {
  one: { id: "one", name: "VECTOR", x: 175, y: 323, spawnX: 175, spawnY: 323, color: "#111111", trail: [], score: 0, chaser: true, direction: { x: 1, y: 0 } },
  two: { id: "two", name: "NOVA", x: 941, y: 324, spawnX: 941, spawnY: 324, color: "#d5d5d5", trail: [], score: 0, chaser: false, direction: { x: -1, y: 0 } },
};
const network = {
  socket: null, session: null, connected: false, playerId: null, lastEvent: "",
  pendingInputs: [], remoteSnapshots: [], inputAccumulator: 0, predictionError: 0,
  lastRemoteState: null, interpolationDelayMs: 100, ready: false, wantsReady: false, lobbyPlayers: {},
  pingAccumulator: 0, pingSequence: 0, pendingPings: new Map(), rttMs: null,
  manualClose: false, reconnectAttempts: 0, reconnectTimer: null,
  correction: { x: 0, y: 0 },
  matchStats: { rttSamples: [], reconciliations: 0, totalError: 0, maxError: 0 },
  simulation: { latency: 0, jitter: 0, loss: 0, sent: 0, received: 0, dropped: 0, timers: new Set() },
};

function routeFromHash() {
  const route = location.hash.replace("#", "").split("?")[0];
  return VIEW_IDS.includes(route) ? route : "landing";
}

function showRoute(route) {
  VIEW_IDS.forEach((id) => document.querySelector(`#${id}-view`).classList.toggle("is-hidden", id !== route));
  if (route === "lobby") updateLobby();
  if (route === "game") startDemo();
  if (route !== "game") simulation.running = false;
  window.scrollTo({ top: 0, behavior: "instant" });
}

function updateLobby() {
  if (!network.session) return;
  elements.roomCode.textContent = network.session.roomCode;
  elements.navRoomCode.textContent = network.session.roomCode;
  const p1 = network.lobbyPlayers.p1;
  const p2 = network.lobbyPlayers.p2;
  elements.lobbyPlayer.textContent = p1?.name || network.session.name;
  elements.lobbyPlayerOneStatus.textContent = p1 ? (p1.ready ? "Ready for match" : "In lobby") : "Connecting to lobby";
  elements.lobbyPlayerOneReady.textContent = p1 ? (p1.ready ? "READY" : "WAITING") : "CONNECTING";
  elements.lobbyPlayerTwo.textContent = p2?.name || "Waiting for player";
  elements.lobbyPlayerTwoStatus.textContent = p2 ? (p2.ready ? "Ready for match" : "Joined lobby — not ready") : "Share your code to begin";
  elements.lobbyPlayerTwoReady.textContent = p2 ? (p2.ready ? "READY" : "WAITING") : "OPEN";
  elements.lobbyPlayerTwoReady.classList.toggle("waiting", !p2 || !p2.ready);
  elements.lobbyMatchStatus.textContent = network.ready
    ? "Both players are ready. Starting authoritative match."
    : p2 ? "Opponent joined. Both players must ready up." : "Waiting for an opponent to join.";
  if (!network.connected) connectRoom();
}

function updateConnectionUI() {
  const online = network.connected;
  const reconnecting = !online && network.session && !network.manualClose;
  elements.navMode.textContent = online ? "LIVE SERVER" : reconnecting ? "RECONNECTING" : "LOCAL DEMO";
  elements.connectionMode.textContent = online ? "Authoritative server" : reconnecting ? "Connection recovery" : "Local simulation";
  elements.connectionStatus.textContent = online ? "Connected" : reconnecting ? "Reconnecting" : "Local mode";
  elements.connectionDetail.textContent = online ? (network.ready ? "FastAPI WebSocket · match active" : "FastAPI WebSocket · lobby ready check") : reconnecting ? `Attempt ${network.reconnectAttempts}/3` : "Mock transport";
  elements.arenaModeLabel.textContent = online ? (network.ready ? "Authoritative state stream active" : "Waiting for both players to ready up") : reconnecting ? "Waiting to restore server connection" : "Local simulation active";
  elements.arenaModeDetail.textContent = online ? (network.ready ? "Each player controls their assigned token" : "Movement is paused until both players confirm") : reconnecting ? "Input is paused until the room reconnects" : "Use two keyboard control sets to test the arena";
}

function simulationDelay() {
  const { latency, jitter } = network.simulation;
  return Math.max(0, latency / 2 + ((Math.random() - .5) * jitter));
}

function clearSimulationTimers() {
  network.simulation.timers.forEach((timer) => clearTimeout(timer));
  network.simulation.timers.clear();
}

function queueSimulatedDelivery(deliver) {
  if (network.simulation.loss > 0 && Math.random() * 100 < network.simulation.loss) {
    network.simulation.dropped += 1;
    return false;
  }
  const timer = setTimeout(() => {
    network.simulation.timers.delete(timer);
    deliver();
  }, simulationDelay());
  network.simulation.timers.add(timer);
  return true;
}

function sendTransport(message) {
  if (!network.socket || network.socket.readyState !== WebSocket.OPEN) return false;
  network.simulation.sent += 1;
  return queueSimulatedDelivery(() => network.socket.send(JSON.stringify(message)));
}

function receiveTransport(message) {
  queueSimulatedDelivery(() => {
    network.simulation.received += 1;
    if (message.type === "pong") {
      const sentAt = network.pendingPings.get(message.id);
      if (sentAt) {
        network.rttMs = Math.round(performance.now() - sentAt);
        network.matchStats.rttSamples.push(network.rttMs);
        network.matchStats.rttSamples = network.matchStats.rttSamples.slice(-60);
        network.pendingPings.delete(message.id);
      }
      return;
    }
    if (message.type === "error") { toast(message.message); addEvent(message.message); return; }
    if (message.type === "state") syncServerState(message);
  });
}

function observedLoss() {
  const total = network.simulation.sent + network.simulation.received + network.simulation.dropped;
  return total ? Math.round((network.simulation.dropped / total) * 100) : 0;
}

function performanceSummary() {
  const { rttSamples, reconciliations, totalError, maxError } = network.matchStats;
  const averageRtt = rttSamples.length ? Math.round(rttSamples.reduce((sum, value) => sum + value, 0) / rttSamples.length) : null;
  const averageError = reconciliations ? totalError / reconciliations : 0;
  return { averageRtt, averageError, maxError, reconciliations, loss: observedLoss() };
}

function updatePerformanceDashboard() {
  const summary = performanceSummary();
  elements.averageRtt.textContent = summary.averageRtt === null ? "—" : `${summary.averageRtt} ms`;
  elements.performanceLoss.textContent = `${summary.loss}%`;
  elements.reconciliations.textContent = String(summary.reconciliations);
  elements.averageError.textContent = `${summary.averageError.toFixed(1)} px`;
  elements.resultAverageRtt.textContent = summary.averageRtt === null ? "—" : `${summary.averageRtt} ms`;
  elements.resultReconciliations.textContent = String(summary.reconciliations);
  elements.resultAverageError.textContent = `${summary.averageError.toFixed(1)} px`;
}

function sendPing() {
  if (!network.connected || !network.ready) return;
  const id = ++network.pingSequence;
  network.pendingPings.set(id, performance.now());
  sendTransport({ type: "ping", id });
  if (network.pendingPings.size > 5) network.pendingPings.delete(Math.min(...network.pendingPings.keys()));
}

function navigate(route) { location.hash = route; }

function toast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  clearTimeout(toast.timeout);
  toast.timeout = setTimeout(() => elements.toast.classList.remove("show"), 1900);
}

function addEvent(message) {
  simulation.events.unshift({ message, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) });
  simulation.events = simulation.events.slice(0, 5);
  elements.events.innerHTML = simulation.events.map((event) => `<li><span>${event.message}</span></li>`).join("");
}

function updateScoreboard() {
  elements.p1Name.textContent = players.one.name.toUpperCase();
  elements.p2Name.textContent = players.two.name.toUpperCase();
  elements.p1Score.textContent = players.one.score;
  elements.p2Score.textContent = players.two.score;
  elements.p1Role.textContent = players.one.chaser ? "CHASER" : "RUNNER";
  elements.p2Role.textContent = players.two.chaser ? "CHASER" : "RUNNER";
  elements.message.textContent = `${players.one.chaser ? "PLAYER 1" : "PLAYER 2"} IS THE CHASER`;
}

function updateMetrics() {
  const latency = Number(document.querySelector("#latency").value);
  const jitter = Number(document.querySelector("#jitter").value);
  const predictionEnabled = document.querySelector("#prediction").checked;
  const activity = Math.min(1, keys.size / 2);
  const mockError = predictionEnabled ? (latency / 500) * (keys.size ? 1.1 : .2) : (latency / 500) * 22;
  const error = network.connected ? network.predictionError : mockError;
  const loss = observedLoss();
  elements.tick.textContent = simulation.tick.toLocaleString();
  elements.rtt.innerHTML = `${network.connected && network.rttMs !== null ? network.rttMs : latency + Math.round(jitter * .12)} <small>ms</small>`;
  elements.seq.textContent = String(simulation.sequence).padStart(3, "0");
  elements.error.innerHTML = `${error.toFixed(1)} <small>px</small>`;
  elements.pending.textContent = network.connected ? network.pendingInputs.length : 0;
  elements.loss.innerHTML = `${loss}<small>%</small>`;
  simulation.activity.push(activity ? 30 + Math.random() * 65 : 8 + Math.random() * 14);
  simulation.activity.shift();
  elements.activity.innerHTML = simulation.activity.map((height) => `<i style="height:${height}%"></i>`).join("");
  updatePerformanceDashboard();
}

function setTimer() {
  const minutes = Math.floor(simulation.timer / 60);
  const seconds = simulation.timer % 60;
  elements.timer.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function resetMatch() {
  Object.assign(players.one, { x: 175, y: 323, score: 0, chaser: true, trail: [], direction: { x: 1, y: 0 } });
  Object.assign(players.two, { x: 941, y: 324, score: 0, chaser: false, trail: [], direction: { x: -1, y: 0 } });
  Object.assign(simulation, { tick: 1842, sequence: 0, timer: 90, accumulator: 0, lastFrame: 0, events: [], activity: Array(30).fill(0) });
  clearSimulationTimers();
  Object.assign(network, {
    pendingInputs: [], remoteSnapshots: [], inputAccumulator: 0, predictionError: 0, lastRemoteState: null,
    lastEvent: "", ready: false, pingAccumulator: 0, pendingPings: new Map(), rttMs: null,
    correction: { x: 0, y: 0 }, matchStats: { rttSamples: [], reconciliations: 0, totalError: 0, maxError: 0 },
  });
  Object.assign(network.simulation, { sent: 0, received: 0, dropped: 0 });
  if (!network.session) {
    addEvent("Local arena initialized");
    addEvent("Player 1 connected");
    addEvent("Player 2 connected");
  }
  updateScoreboard(); updateMetrics(); setTimer();
}

function startDemo() {
  if (!simulation.running) {
    resetMatch();
    simulation.running = true;
    if (network.session) {
      network.wantsReady = true;
      connectRoom();
      sendReadyState(true);
    } else updateConnectionUI();
    requestAnimationFrame(frame);
  }
}

function syncServerState(message) {
  network.connected = true;
  network.playerId = message.you;
  network.ready = message.ready;
  network.session.roomCode = message.roomCode;
  const serverPlayers = message.players || {};
  network.lobbyPlayers = serverPlayers;
  const localId = network.playerId;
  const remoteId = localId === "p1" ? "p2" : "p1";
  const localPlayer = localId === "p1" ? players.one : players.two;
  const remotePlayer = remoteId === "p1" ? players.one : players.two;
  const authoritativeLocal = serverPlayers[localId];
  const authoritativeRemote = serverPlayers[remoteId];

  [["p1", players.one], ["p2", players.two]].forEach(([id, player]) => {
    const serverPlayer = serverPlayers[id];
    if (!serverPlayer) return;
    player.name = serverPlayer.name;
    player.score = serverPlayer.score;
    player.chaser = serverPlayer.chaser;
  });

  if (authoritativeLocal) {
    const renderedBefore = { x: localPlayer.x + network.correction.x, y: localPlayer.y + network.correction.y };
    network.predictionError = Math.hypot(localPlayer.x - authoritativeLocal.x, localPlayer.y - authoritativeLocal.y);
    const reconciliationEnabled = document.querySelector("#reconciliation").checked;
    const predictionEnabled = document.querySelector("#prediction").checked;
    localPlayer.x = authoritativeLocal.x;
    localPlayer.y = authoritativeLocal.y;
    network.pendingInputs = network.pendingInputs.filter((input) => input.seq > authoritativeLocal.lastProcessedSeq);
    if (predictionEnabled && reconciliationEnabled) {
      network.pendingInputs.forEach((input) => Object.assign(localPlayer, stepPosition(localPlayer, input)));
    } else {
      network.pendingInputs = [];
    }
    if (reconciliationEnabled && network.predictionError > .35) {
      network.correction = { x: renderedBefore.x - localPlayer.x, y: renderedBefore.y - localPlayer.y };
      network.matchStats.reconciliations += 1;
      network.matchStats.totalError += network.predictionError;
      network.matchStats.maxError = Math.max(network.matchStats.maxError, network.predictionError);
    }
  }

  if (authoritativeRemote) {
    const last = network.lastRemoteState;
    const direction = last ? { x: Math.sign(authoritativeRemote.x - last.x), y: Math.sign(authoritativeRemote.y - last.y) } : remotePlayer.direction;
    network.lastRemoteState = { x: authoritativeRemote.x, y: authoritativeRemote.y };
    network.remoteSnapshots.push({ x: authoritativeRemote.x, y: authoritativeRemote.y, direction, receivedAt: performance.now() });
    network.remoteSnapshots = network.remoteSnapshots.slice(-8);
    if (!document.querySelector("#interpolation").checked) Object.assign(remotePlayer, { x: authoritativeRemote.x, y: authoritativeRemote.y, direction });
  }
  simulation.tick = message.tick;
  simulation.timer = message.timer;
  if (message.event && message.event !== network.lastEvent) { addEvent(message.event); network.lastEvent = message.event; }
  updateScoreboard(); updateMetrics(); setTimer(); updateConnectionUI();
  if (routeFromHash() === "lobby") updateLobby();
  if (!message.ready) elements.message.textContent = "WAITING FOR BOTH PLAYERS TO READY UP";
  if (message.event === "Match complete") {
    simulation.running = false;
    elements.finalP1.textContent = players.one.score;
    elements.finalP2.textContent = players.two.score;
    updatePerformanceDashboard();
    setTimeout(() => navigate("result"), 500);
  }
}

function sendReadyState(ready) {
  network.wantsReady = ready;
  if (!network.socket || network.socket.readyState !== WebSocket.OPEN) return;
  network.socket.send(JSON.stringify({ type: "ready", ready }));
}

function connectRoom() {
  if (!network.session || network.socket?.readyState === WebSocket.OPEN || network.socket?.readyState === WebSocket.CONNECTING) return;
  network.manualClose = false;
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  const url = `${protocol}://${location.host}/ws/${encodeURIComponent(network.session.roomCode)}?name=${encodeURIComponent(network.session.name)}`;
  network.socket = new WebSocket(url);
  elements.connectionStatus.textContent = "Connecting";
  elements.connectionDetail.textContent = "Opening WebSocket";
  network.socket.addEventListener("open", () => {
    network.reconnectAttempts = 0;
    if (network.wantsReady) sendReadyState(true);
  });
  network.socket.addEventListener("message", (event) => {
    try { receiveTransport(JSON.parse(event.data)); } catch { addEvent("Malformed server message ignored"); }
  });
  network.socket.addEventListener("close", () => {
    const hadConnection = network.connected;
    network.connected = false;
    network.ready = false;
    network.pendingInputs = [];
    if (hadConnection) addEvent("Server connection closed");
    if (!network.manualClose && network.session && ["lobby", "game"].includes(routeFromHash()) && network.reconnectAttempts < 3) {
      network.reconnectAttempts += 1;
      updateConnectionUI();
      network.reconnectTimer = setTimeout(connectRoom, 1500);
    } else {
      updateConnectionUI();
    }
  });
  network.socket.addEventListener("error", () => toast("Unable to connect to the room"));
}

function recordTrail(player) {
  player.trail.unshift({ x: player.x, y: player.y, opacity: .38 });
  player.trail = player.trail.slice(0, 15).map((point) => ({ ...point, opacity: point.opacity * .88 }));
}

function captureNetworkInput() {
  if (!network.connected || !network.ready || !network.socket || network.socket.readyState !== WebSocket.OPEN) return;
  const player = network.playerId === "p1" ? players.one : players.two;
  const input = isKeyDown(player);
  simulation.sequence += 1;
  const sequencedInput = { ...input, seq: simulation.sequence };
  network.pendingInputs.push(sequencedInput);
  if (document.querySelector("#prediction").checked) {
    Object.assign(player, stepPosition(player, sequencedInput));
    recordTrail(player);
  }
  sendTransport({ type: "input", ...sequencedInput });
}

function interpolateRemotePlayer() {
  if (!network.connected || !document.querySelector("#interpolation").checked || network.remoteSnapshots.length === 0) return;
  const remotePlayer = network.playerId === "p1" ? players.two : players.one;
  const renderTime = performance.now() - network.interpolationDelayMs;
  while (network.remoteSnapshots.length > 2 && network.remoteSnapshots[1].receivedAt <= renderTime) network.remoteSnapshots.shift();
  const [a, b] = network.remoteSnapshots;
  if (!b) { Object.assign(remotePlayer, a); return; }
  const elapsed = Math.max(1, b.receivedAt - a.receivedAt);
  const amount = Math.max(0, Math.min(1, (renderTime - a.receivedAt) / elapsed));
  const x = a.x + (b.x - a.x) * amount;
  const y = a.y + (b.y - a.y) * amount;
  Object.assign(remotePlayer, { x, y, direction: amount < .5 ? a.direction : b.direction });
  recordTrail(remotePlayer);
}

function decayVisualCorrection(delta) {
  if (!network.connected) return;
  const decay = Math.exp(-14 * delta);
  network.correction.x *= decay;
  network.correction.y *= decay;
  if (Math.abs(network.correction.x) < .05) network.correction.x = 0;
  if (Math.abs(network.correction.y) < .05) network.correction.y = 0;
}

function renderedPlayer(player) {
  const localPlayer = network.playerId === "p1" ? players.one : players.two;
  if (!network.connected || player !== localPlayer) return player;
  return { ...player, x: player.x + network.correction.x, y: player.y + network.correction.y };
}

function isKeyDown(player) {
  const map = player.id === "one"
    ? { up: ["w", "W"], down: ["s", "S"], left: ["a", "A"], right: ["d", "D"] }
    : { up: ["ArrowUp"], down: ["ArrowDown"], left: ["ArrowLeft"], right: ["ArrowRight"] };
  const touchActive = (direction) => [...touchPointers.values()].includes(direction);
  return {
    up: touchActive("up") || map.up.some((key) => keys.has(key)),
    down: touchActive("down") || map.down.some((key) => keys.has(key)),
    left: touchActive("left") || map.left.some((key) => keys.has(key)),
    right: touchActive("right") || map.right.some((key) => keys.has(key)),
  };
}

function movePlayer(player, delta) {
  const input = isKeyDown(player);
  let xAxis = Number(input.right) - Number(input.left);
  let yAxis = Number(input.down) - Number(input.up);
  if (!xAxis && !yAxis) return;
  const length = Math.hypot(xAxis, yAxis);
  xAxis /= length; yAxis /= length;
  const nextX = Math.max(PLAYER_RADIUS + 14, Math.min(WIDTH - PLAYER_RADIUS - 14, player.x + xAxis * SPEED * delta));
  const nextY = Math.max(PLAYER_RADIUS + 14, Math.min(HEIGHT - PLAYER_RADIUS - 14, player.y + yAxis * SPEED * delta));
  if (!collidesWithObstacle(nextX, player.y)) player.x = nextX;
  if (!collidesWithObstacle(player.x, nextY)) player.y = nextY;
  player.direction = { x: xAxis, y: yAxis };
  player.trail.unshift({ x: player.x, y: player.y, opacity: .38 });
  player.trail = player.trail.slice(0, 15).map((point) => ({ ...point, opacity: point.opacity * .88 }));
  simulation.sequence++;
}

function confirmTag() {
  const chaser = players.one.chaser ? players.one : players.two;
  const runner = players.one.chaser ? players.two : players.one;
  if (Math.hypot(chaser.x - runner.x, chaser.y - runner.y) > PLAYER_RADIUS * 2.25) return;
  chaser.score++;
  chaser.chaser = false; runner.chaser = true;
  chaser.x = chaser.spawnX; chaser.y = chaser.spawnY; runner.x = runner.spawnX; runner.y = runner.spawnY;
  chaser.trail = []; runner.trail = [];
  updateScoreboard();
  addEvent(`${chaser.name} tagged ${runner.name}`);
  elements.flash.textContent = `${chaser.name} TAGGED!`;
  elements.flash.classList.add("show");
  setTimeout(() => elements.flash.classList.remove("show"), 750);
  if (chaser.score >= WIN_SCORE) {
    simulation.running = false;
    elements.finalP1.textContent = players.one.score;
    elements.finalP2.textContent = players.two.score;
    setTimeout(() => navigate("result"), 850);
  }
}

function tick(delta) {
  if (network.connected) {
    network.inputAccumulator += delta;
    network.pingAccumulator += delta;
    while (network.inputAccumulator >= 1 / 30) {
      captureNetworkInput();
      network.inputAccumulator -= 1 / 30;
    }
    if (network.pingAccumulator >= 1) {
      sendPing();
      network.pingAccumulator = 0;
    }
    interpolateRemotePlayer();
    decayVisualCorrection(delta);
    return;
  }
  movePlayer(players.one, delta);
  movePlayer(players.two, delta);
  simulation.accumulator += delta;
  while (simulation.accumulator >= 1 / 30) { simulation.tick++; simulation.accumulator -= 1 / 30; }
  confirmTag();
}

function drawRoundedRect(x, y, width, height, radius) {
  context.beginPath(); context.roundRect(x, y, width, height, radius); context.fill(); context.stroke();
}

function drawArena() {
  const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
  gradient.addColorStop(0, "#f8f8f8"); gradient.addColorStop(.52, "#eeeeee"); gradient.addColorStop(1, "#e4e4e4");
  context.fillStyle = gradient; context.fillRect(0, 0, WIDTH, HEIGHT);
  context.strokeStyle = "rgba(0, 0, 0, .10)"; context.lineWidth = 1;
  for (let x = 0; x < WIDTH; x += 38) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, HEIGHT); context.stroke(); }
  for (let y = 0; y < HEIGHT; y += 38) { context.beginPath(); context.moveTo(0, y); context.lineTo(WIDTH, y); context.stroke(); }
  const glow = context.createRadialGradient(WIDTH / 2, HEIGHT / 2, 5, WIDTH / 2, HEIGHT / 2, 265);
  glow.addColorStop(0, "rgba(0,0,0,.045)"); glow.addColorStop(1, "rgba(0,0,0,0)"); context.fillStyle = glow; context.fillRect(0, 0, WIDTH, HEIGHT);
  context.strokeStyle = "rgba(0, 0, 0, .38)"; context.lineWidth = 2; context.strokeRect(12, 12, WIDTH - 24, HEIGHT - 24);
  context.fillStyle = "rgba(0,0,0,.12)"; context.fillRect(90, HEIGHT / 2 - 40, 3, 80);
  context.fillStyle = "rgba(0,0,0,.12)"; context.fillRect(WIDTH - 93, HEIGHT / 2 - 40, 3, 80);
  OBSTACLES.forEach((box, index) => {
    const obstacleFill = context.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
    obstacleFill.addColorStop(0, "#bfbfbf"); obstacleFill.addColorStop(1, index % 2 ? "#d5d5d5" : "#ababab");
    context.fillStyle = obstacleFill; context.strokeStyle = "rgba(0,0,0,.45)"; context.lineWidth = 1;
    drawRoundedRect(box.x, box.y, box.w, box.h, 5);
    context.fillStyle = "rgba(255,255,255,.55)"; context.fillRect(box.x + 6, box.y + 5, Math.max(3, box.w - 12), 2);
  });
  context.strokeStyle = "rgba(0,0,0,.45)"; context.lineWidth = 1; context.beginPath(); context.arc(WIDTH / 2, HEIGHT / 2, 21, 0, Math.PI * 2); context.stroke();
  context.fillStyle = "rgba(0,0,0,.55)"; context.beginPath(); context.arc(WIDTH / 2, HEIGHT / 2, 3, 0, Math.PI * 2); context.fill();
  [[175, 323, "rgba(0,0,0,.32)"], [941, 324, "rgba(0,0,0,.32)"]].forEach(([x, y, color]) => { context.strokeStyle = color; context.setLineDash([3, 6]); context.beginPath(); context.arc(x, y, 31, 0, Math.PI * 2); context.stroke(); context.setLineDash([]); });
}

function drawPlayer(player) {
  player.trail.slice().reverse().forEach((point, index) => {
    context.beginPath(); context.fillStyle = `rgba(0,0,0,${point.opacity * .16})`;
    context.arc(point.x, point.y, Math.max(2, PLAYER_RADIUS * ((index + 4) / 18)), 0, Math.PI * 2); context.fill();
  });
  if (player.chaser) { context.strokeStyle = "rgba(0,0,0,.9)"; context.lineWidth = 2; context.beginPath(); context.arc(player.x, player.y, PLAYER_RADIUS + 8, 0, Math.PI * 2); context.stroke(); }
  const light = context.createRadialGradient(player.x - 5, player.y - 6, 1, player.x, player.y, PLAYER_RADIUS + 5);
  light.addColorStop(0, "#ffffff"); light.addColorStop(.13, player.color); light.addColorStop(1, player.id === "one" ? "#111111" : "#a0a0a0");
  context.fillStyle = light; context.shadowColor = "rgba(0,0,0,.22)"; context.shadowBlur = 12; context.beginPath(); context.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2); context.fill(); context.shadowBlur = 0;
  context.fillStyle = player.id === "one" ? "#ffffff" : "#111111"; context.beginPath(); context.arc(player.x + player.direction.x * 6, player.y + player.direction.y * 6, 3.5, 0, Math.PI * 2); context.fill();
  if (player.chaser) { context.fillStyle = "rgba(17,17,17,.94)"; context.fillRect(player.x - 27, player.y - 36, 54, 15); context.fillStyle = "#ffffff"; context.font = "9px DM Mono"; context.textAlign = "center"; context.fillText("CHASER", player.x, player.y - 25); }
}

function draw() { drawArena(); drawPlayer(renderedPlayer(players.one)); drawPlayer(renderedPlayer(players.two)); }

function frame(timestamp) {
  if (!simulation.running || routeFromHash() !== "game") return;
  const delta = Math.min(.045, (timestamp - (simulation.lastFrame || timestamp)) / 1000);
  simulation.lastFrame = timestamp;
  tick(delta); draw(); updateMetrics();
  if (!network.connected && Math.floor(timestamp / 1000) !== Math.floor((timestamp - delta * 1000) / 1000)) { simulation.timer = Math.max(0, simulation.timer - 1); setTimer(); if (simulation.timer === 0) { simulation.running = false; elements.finalP1.textContent = players.one.score; elements.finalP2.textContent = players.two.score; setTimeout(() => navigate("result"), 500); return; } }
  requestAnimationFrame(frame);
}

function bindControls() {
  document.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => { if (button.classList.contains("local-demo")) network.session = null; navigate(button.dataset.route); }));
  document.querySelector("#leave-demo").addEventListener("click", () => {
    network.manualClose = true;
    network.wantsReady = false;
    sendReadyState(false);
    clearTimeout(network.reconnectTimer);
    clearSimulationTimers();
    network.socket?.close();
    network.connected = false;
    network.ready = false;
    navigate(network.session ? "lobby" : "landing");
  });
  document.querySelector("#rematch").addEventListener("click", () => navigate("game"));
  document.querySelector("#sound-toggle").addEventListener("click", (event) => { simulation.muted = !simulation.muted; event.currentTarget.textContent = simulation.muted ? "♩̸" : "♩"; toast(simulation.muted ? "Sound cues muted" : "Sound cues enabled"); });
  ["copy-room", "share-room"].forEach((id) => document.querySelector(`#${id}`).addEventListener("click", async () => { const code = network.session?.roomCode || "X7K2"; try { await navigator.clipboard.writeText(id === "copy-room" ? code : `${location.origin}${location.pathname}#lobby?room=${code}`); toast(id === "copy-room" ? "Room code copied" : "Invite link copied"); } catch { toast(`Room code: ${code}`); } }));
  document.querySelector("#create-room").addEventListener("click", async () => {
    const name = document.querySelector("#player-name").value.trim() || "Player";
    try {
      const response = await fetch("/api/rooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      if (!response.ok) throw new Error("Could not create room");
      const room = await response.json(); network.session = { roomCode: room.roomCode, name: room.hostName }; navigate("lobby");
    } catch { toast("Start FastAPI to create an online room"); }
  });
  document.querySelector("#join-room").addEventListener("click", async () => {
    const roomCode = document.querySelector("#join-code").value.trim().toUpperCase();
    const name = document.querySelector("#player-name").value.trim() || "Player";
    if (roomCode.length !== 4) { toast("Enter a four-character room code"); return; }
    try {
      const response = await fetch(`/api/rooms/${roomCode}`);
      if (!response.ok) throw new Error("Room not found");
      const room = await response.json(); if (!room.available) throw new Error("Room is full");
      network.session = { roomCode: room.roomCode, name }; navigate("lobby");
    } catch (error) { toast(error.message || "Room not found"); }
  });
  document.querySelector("#launch-room").addEventListener("click", () => {
    if (!network.session) { toast("Create or join a room first"); return; }
    network.wantsReady = true;
    navigate("game");
  });
  document.querySelector("#panel-collapse").addEventListener("click", (event) => { const body = document.querySelector("#panel-body"); body.classList.toggle("is-hidden"); event.currentTarget.textContent = body.classList.contains("is-hidden") ? "+" : "−"; });
  ["latency", "packet-loss", "jitter"].forEach((id) => document.querySelector(`#${id}`).addEventListener("input", (event) => {
    const value = Number(event.target.value);
    const output = document.querySelector(`#${id === "packet-loss" ? "loss" : id}-out`);
    output.textContent = `${value}${id === "packet-loss" ? "%" : " ms"}`;
    if (id === "latency") network.simulation.latency = value;
    if (id === "packet-loss") network.simulation.loss = value;
    if (id === "jitter") network.simulation.jitter = value;
    network.interpolationDelayMs = Math.max(100, Math.round(network.simulation.latency / 2 + network.simulation.jitter));
    addEvent(`${id.replace("-", " ")} set to ${value}${id === "packet-loss" ? "%" : " ms"}`);
  }));
  document.querySelectorAll(".toggle-row input").forEach((input) => input.addEventListener("change", (event) => addEvent(`${event.target.closest("label").querySelector("span").textContent} ${event.target.checked ? "enabled" : "disabled"}`)));
  document.querySelector("#reset-sim").addEventListener("click", () => { clearSimulationTimers(); ["latency", "packet-loss", "jitter"].forEach((id) => { const input = document.querySelector(`#${id}`); input.value = 0; input.dispatchEvent(new Event("input")); }); document.querySelectorAll(".toggle-row input").forEach((input) => { input.checked = true; }); Object.assign(network.simulation, { sent: 0, received: 0, dropped: 0 }); network.pendingPings.clear(); network.rttMs = null; addEvent("Network simulation reset"); toast("Simulation reset"); });
  document.querySelectorAll("[data-touch-direction]").forEach((button) => {
    const releaseTouch = (event) => touchPointers.delete(event.pointerId);
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      touchPointers.set(event.pointerId, button.dataset.touchDirection);
    });
    button.addEventListener("pointerup", releaseTouch);
    button.addEventListener("pointercancel", releaseTouch);
    button.addEventListener("lostpointercapture", releaseTouch);
  });
  document.addEventListener("keydown", (event) => { if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault(); if (["w", "W", "a", "A", "s", "S", "d", "D", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) keys.add(event.key); });
  document.addEventListener("keyup", (event) => keys.delete(event.key));
  window.addEventListener("blur", () => { keys.clear(); touchPointers.clear(); });
  window.addEventListener("hashchange", () => showRoute(routeFromHash()));
}

bindControls();
showRoute(routeFromHash());

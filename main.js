import { STR } from "./strings.js";
import { Game, COLS, ROWS, HIDDEN, TOTAL_ROWS, COLORS, pieceCells } from "./engine.js";
import { Sound } from "./sound.js";

// ---------------- strings into the DOM ----------------
for (const el of document.querySelectorAll("[data-str]")) {
  const k = el.getAttribute("data-str");
  if (STR[k] != null) el.textContent = STR[k];
}
document.getElementById("howList").innerHTML = [
  STR.controls, STR.ctrlMoveK, STR.ctrlRotateK, STR.ctrlSoftK, STR.ctrlHardK,
  STR.ctrlHoldK, STR.ctrlPauseK, "— — —", STR.ctrlMoveT, STR.ctrlRotateT, STR.ctrlHardT, STR.ctrlPad,
].map((s, i) => `<div${i === 0 ? ' style="color:var(--accent);font-weight:800;border:none"' : ""}>${s}</div>`).join("");

// ---------------- state ----------------
const snd = new Sound();
let game = null; let training=false,practiceLocks=0;
let mode = "title"; // title | playing | paused | over | menu
let best = 0;
try { best = +(localStorage.getItem("bringhen_platten_v3_best") || 0) || 0; } catch (e) { best = 0; }

const stage = document.getElementById("stage");
stage.style.backgroundImage = "linear-gradient(#102a34c9,#102a34dd),url('./assets/floor.webp')";

// screens
const screens = {
  title: document.getElementById("screenTitle"),
  how: document.getElementById("screenHow"),
  audio: document.getElementById("screenAudio"),
  pause: document.getElementById("screenPause"),
  over: document.getElementById("screenOver"),
};
const hud = document.getElementById("hud");
const touch = document.getElementById("touch");
let prevScreen = "title"; // where audio/how should return to

function showScreen(name) {
  for (const s of Object.values(screens)) s.classList.add("hidden");
  if (screens[name]) screens[name].classList.remove("hidden");
}
function isTouch() {
  return matchMedia("(pointer:coarse)").matches || ("ontouchstart" in window) ||
    (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) || window.innerWidth < 720;
}
function setMode(m) {
  mode = m;
  const inGame = (m === "playing");
  hud.classList.toggle("hidden", !inGame);
  touch.classList.toggle("show", inGame && isTouch());
  if (m === "title"){showScreen("title");document.getElementById("localBest").textContent="Dein Rekord: "+best+" · auf diesem Gerät";}
  else if (m === "paused") showScreen("pause");
  else if (m === "over") showScreen("over");
  else { for (const s of Object.values(screens)) s.classList.add("hidden"); }
}

// ---------------- canvas ----------------
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const DPR_CAP = 2;
let view = { cell: 24, bx: 0, by: 0, w: 0, h: 0, panel: 120 };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
  const W = window.innerWidth, H = window.innerHeight;
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // layout: board area + side panel. Reserve bottom space for touch on coarse pointers.
  const touchPad = (isTouch() ? 116 : 0);
  const topPad = 78;
  const availH = H - topPad - touchPad - 12;
  const sidePanel = W > 560 ? Math.min(150, W * 0.26) : 0; // side panel only on wider screens
  const availW = W - sidePanel - 16;
  let cell = Math.floor(Math.min(availW / COLS, availH / ROWS));
  cell = Math.max(10, cell);
  const boardW = cell * COLS, boardH = cell * ROWS;
  const totalW = boardW + (sidePanel ? sidePanel + 10 : 0);
  view.cell = cell;
  view.bx = Math.floor((W - totalW) / 2);
  view.by = topPad + Math.max(0, Math.floor((availH - boardH) / 2));
  view.w = boardW; view.h = boardH;
  view.panel = sidePanel;
  view.sideX = view.bx + boardW + 10;
}
addEventListener("resize", () => { resize(); refreshTouchVis(); });
addEventListener("orientationchange", () => setTimeout(() => { resize(); refreshTouchVis(); }, 100));
function refreshTouchVis() {
  touch.classList.toggle("show", mode === "playing" && isTouch());
}
resize();

// rounded rect helper
function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.round(Math.min(255, Math.max(0, r * f)));
  g = Math.round(Math.min(255, Math.max(0, g * f)));
  b = Math.round(Math.min(255, Math.max(0, b * f)));
  return `rgb(${r},${g},${b})`;
}
// draw a single candy block cell (embeds the FORMULA: rounded, thick navy outline, gradient, gloss)
function drawCell(px, py, cell, type, alpha = 1, ghost = false) {
  const c = COLORS[type] || "#888";
  const pad = Math.max(1, Math.floor(cell * 0.06));
  const x = px + pad, y = py + pad, s = cell - pad * 2;
  ctx.globalAlpha = alpha;
  if (ghost) {
    ctx.lineWidth = Math.max(2, cell * 0.09);
    ctx.strokeStyle = c;
    ctx.globalAlpha = 0.45;
    rr(x, y, s, s, cell * 0.22); ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  // body gradient
  const g = ctx.createLinearGradient(x, y, x, y + s);
  g.addColorStop(0, shade(c, 1.18));
  g.addColorStop(0.5, c);
  g.addColorStop(1, shade(c, 0.82));
  rr(x, y, s, s, cell * 0.22);
  ctx.fillStyle = g; ctx.fill();
  // thick dark-navy outline
  ctx.lineWidth = Math.max(2, cell * 0.10);
  ctx.strokeStyle = "#122e37";
  ctx.stroke();
  // gloss highlight
  ctx.globalAlpha = alpha * 0.55;
  rr(x + s * 0.16, y + s * 0.12, s * 0.68, s * 0.26, cell * 0.16);
  ctx.fillStyle = "rgba(255,255,255,.7)";
  ctx.fill();
  ctx.globalAlpha = 1;
}

// flash effect rows on line clear
let flashes = []; // {rows, t}
function pushFlash(rows) { flashes.push({ rows, t: 1 }); }

function drawBoardFrame() {
  const { bx, by, w, h, cell } = view;
  // outer frame
  ctx.save();
  rr(bx - 8, by - 8, w + 16, h + 16, 18);
  ctx.fillStyle = "rgba(17,43,52,.78)";
  ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = "#54727b"; ctx.stroke();
  // inner playfield
  rr(bx, by, w, h, 8);
  ctx.fillStyle = "rgba(8,29,37,.78)"; ctx.fill();
  ctx.clip();
  // subtle grid
  ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 1;
  for (let i = 1; i < COLS; i++) { ctx.beginPath(); ctx.moveTo(bx + i * cell, by); ctx.lineTo(bx + i * cell, by + h); ctx.stroke(); }
  for (let j = 1; j < ROWS; j++) { ctx.beginPath(); ctx.moveTo(bx, by + j * cell); ctx.lineTo(bx + w, by + j * cell); ctx.stroke(); }
  ctx.restore();
}

function drawPanelMini(label, type, x, y, boxW) {
  ctx.save();
  rr(x, y, boxW, boxW, 14);
  ctx.fillStyle = "rgba(17,43,52,.7)"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#54727b"; ctx.stroke();
  ctx.fillStyle = "#f1e4ce"; ctx.font = `800 ${Math.max(10,Math.floor(boxW * 0.16))}px "Baloo 2",sans-serif`;
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillText(label, x + 5, y + 8);
  if (type) {
    const cells = pieceCells(type, 0);
    let minx = 9, maxx = 0, miny = 9, maxy = 0;
    for (const [cx, cy] of cells) { minx = Math.min(minx, cx); maxx = Math.max(maxx, cx); miny = Math.min(miny, cy); maxy = Math.max(maxy, cy); }
    const pw = maxx - minx + 1, ph = maxy - miny + 1;
    const mc = Math.floor(boxW * 0.18);
    const offx = x + (boxW - pw * mc) / 2 - minx * mc;
    const offy = y + boxW * 0.32 + (boxW * 0.6 - ph * mc) / 2 - miny * mc;
    for (const [cx, cy] of cells) drawCell(offx + cx * mc, offy + cy * mc, mc, type);
  }
  ctx.restore();
}

function drawSide() {
  const { sideX, panel, by, cell } = view;
  if (!panel) return; // narrow screens: stats drawn on top instead
  let y = by;
  const boxW = panel;
  // HOLD
  drawPanelMini(STR.hold, game.hold, sideX, y, boxW); y += boxW + 8;
  // NEXT (show 3)
  ctx.save();
  rr(sideX, y, boxW, boxW * 1.9, 14);
  ctx.fillStyle = "rgba(17,43,52,.7)"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#54727b"; ctx.stroke();
  ctx.fillStyle = "#f1e4ce"; ctx.font = `800 ${Math.max(10,Math.floor(boxW * 0.16))}px "Baloo 2",sans-serif`;
  ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(STR.next, sideX + 10, y + 8);
  const mc = Math.max(10,Math.floor(boxW * 0.16));
  for (let i = 0; i < 3; i++) {
    const type = game.queue[i];
    if (!type) continue;
    const cells = pieceCells(type, 0);
    let minx = 9, maxx = 0; for (const [cx] of cells) { minx = Math.min(minx, cx); maxx = Math.max(maxx, cx); }
    const pw = maxx - minx + 1;
    const offx = sideX + (boxW - pw * mc) / 2 - minx * mc;
    const offy = y + boxW * 0.30 + i * boxW * 0.52;
    for (const [cx, cy] of cells) drawCell(offx + cx * mc, offy + cy * mc, mc, type);
  }
  ctx.restore();
  y += boxW * 1.9 + 8;
  // stats
  drawStatBox(sideX, y, boxW);
}
function drawStatBox(x, y, boxW) {
  ctx.save();
  rr(x, y, boxW, boxW * 1.15, 14);
  ctx.fillStyle = "rgba(17,43,52,.7)"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#54727b"; ctx.stroke();
  const lh = boxW * 0.38;
  const items = [[STR.score, game.score], [STR.lines, game.lines], [STR.level, game.level]];
  ctx.textAlign = "left";
  items.forEach((it, i) => {
    ctx.fillStyle = "#bdb4e0"; ctx.font = `700 ${Math.floor(boxW * 0.13)}px "Baloo 2",sans-serif`;
    ctx.textBaseline = "top"; ctx.fillText(it[0], x + 10, y + 8 + i * lh);
    ctx.fillStyle = "#f1d0a4"; ctx.font = `800 ${Math.floor(boxW * 0.2)}px "Baloo 2",sans-serif`;
    ctx.fillText(String(it[1]), x + 10, y + 8 + i * lh + boxW * 0.14);
  });
  ctx.restore();
}
// top stats bar for narrow screens
function drawTopStats() {
  if (view.panel) return;
  const { bx, by, w } = view;
  ctx.save();
  ctx.textBaseline = "alphabetic";
  const y = by - 14;
  ctx.font = `700 13px system-ui,sans-serif`;
  ctx.fillStyle = "#f1d0a4"; ctx.textAlign = "left";
  ctx.fillText(`${STR.score} ${game.score}`, 14, y);
  ctx.textAlign = "right";
  ctx.fillStyle = "#dfebe8";
  ctx.fillText(`${STR.lines} ${game.lines}  ·  ${STR.level} ${game.level+1}`, window.innerWidth-14, y);
  ctx.restore();
  // mini hold + next on top-left/right of board for narrow
}

function render() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  if (!game) return;
  drawBoardFrame();
  const { bx, by, cell } = view;
  // locked cells (skip hidden rows)
  ctx.save();
  rr(bx, by, view.w, view.h, 8); ctx.clip();
  for (let y = HIDDEN; y < TOTAL_ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = game.grid[y][x];
      if (t) drawCell(bx + x * cell, by + (y - HIDDEN) * cell, cell, t);
    }
  }
  if (!game.over && mode === "playing" || mode === "paused") {
    // ghost
    const gy = game.ghostY();
    for (const [cx, cy] of pieceCells(game.cur.type, game.cur.rot)) {
      const yy = gy + cy;
      if (yy >= HIDDEN) drawCell(bx + (game.cur.x + cx) * cell, by + (yy - HIDDEN) * cell, cell, game.cur.type, 1, true);
    }
    // active piece
    for (const [cx, cy] of game.cells()) {
      const yy = cy;
      if (yy >= HIDDEN) drawCell(bx + cx * cell, by + (yy - HIDDEN) * cell, cell, game.cur.type);
    }
  }
  // line-clear flash
  for (const f of flashes) {
    for (const ry of f.rows) {
      if (ry < HIDDEN) continue;
      ctx.globalAlpha = f.t * 0.8;
      ctx.fillStyle = "rgba(180,255,120,1)";
      ctx.fillRect(bx, by + (ry - HIDDEN) * cell, view.w, cell);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawSide();
  drawTopStats();
  // narrow-screen mini hold/next
  if (!view.panel) drawNarrowPanels();
}
function drawNarrowPanels() {
  const { bx, by, w } = view;
  const boxW = Math.min(56, bx-18);
  if (boxW >= 44) {
    drawPanelMini(STR.hold, game.hold, 5, by+18, boxW);
    drawPanelMini(STR.next, game.queue[0], window.innerWidth-5-boxW, by+18, boxW);
  } else {
    drawPanelMini(STR.hold, game.hold, window.innerWidth/2-56, 3, 52);
    drawPanelMini(STR.next, game.queue[0], window.innerWidth/2+4, 3, 52);
  }
}

// ---------------- input ----------------
const BIND = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowDown: "softDrop", KeyS: "softDrop",
  ArrowUp: "rotate", KeyW: "rotate", KeyX: "rotate",
  KeyZ: "rotateCCW",
  Space: "hardDrop",
  ShiftLeft: "hold", ShiftRight: "hold", KeyC: "hold",
  KeyP: "pause", Escape: "pause",
};
const PAD = { 14: "left", 15: "right", 13: "softDrop", 12: "rotate", 0: "rotate", 1: "rotateCCW", 2: "hold", 3: "hardDrop", 9: "pause" };

// DAS/ARR for held horizontal
const dasDelay = 9, arrRate = 2; // frames
const repeatState = { left: { held: false, t: 0 }, right: { held: false, t: 0 }, softDrop: { held: false } };

function doCommand(cmd) {
  if (!game) return;
  if (mode === "playing") {
    switch (cmd) {
      case "left": if (game.move(-1)) snd.move(); break;
      case "right": if (game.move(1)) snd.move(); break;
      case "rotate": if (game.rotate(1)) snd.rotate(); break;
      case "rotateCCW": if (game.rotate(-1)) snd.rotate(); break;
      case "hardDrop": game.hardDrop(); snd.hard(); break;
      case "hold": if (game.holdPiece()) snd.hold(); break;
      case "softDrop": break; // handled via state
      case "pause": pauseGame(); break;
    }
  } else if (mode === "paused" && cmd === "pause") {
    resumeGame();
  }
}

addEventListener("keydown", (e) => {
  const cmd = BIND[e.code];
  if (!cmd) return;
  e.preventDefault();
  if (e.repeat) return;
  if (cmd === "left" || cmd === "right") {
    repeatState[cmd].held = true; repeatState[cmd].t = 0;
    doCommand(cmd);
  } else if (cmd === "softDrop") {
    repeatState.softDrop.held = true;
    if (game) game.softDrop = true;
  } else {
    doCommand(cmd);
  }
}, { passive: false });

addEventListener("keyup", (e) => {
  const cmd = BIND[e.code];
  if (!cmd) return;
  if (cmd === "left" || cmd === "right") repeatState[cmd].held = false;
  else if (cmd === "softDrop") { repeatState.softDrop.held = false; if (game) game.softDrop = false; }
});

// touch buttons
for (const b of document.querySelectorAll(".tbtn")) {
  const cmd = b.getAttribute("data-cmd");
  const press = (e) => {
    e.preventDefault();
    if (cmd === "left" || cmd === "right") { repeatState[cmd].held = true; repeatState[cmd].t = 0; doCommand(cmd); }
    else if (cmd === "softDrop") { repeatState.softDrop.held = true; if (game) game.softDrop = true; }
    else doCommand(cmd);
  };
  const release = (e) => {
    e.preventDefault();
    if (cmd === "left" || cmd === "right") repeatState[cmd].held = false;
    else if (cmd === "softDrop") { repeatState.softDrop.held = false; if (game) game.softDrop = false; }
  };
  b.addEventListener("touchstart", press, { passive: false });
  b.addEventListener("touchend", release, { passive: false });
  b.addEventListener("touchcancel", release, { passive: false });
  b.addEventListener("mousedown", press);
  b.addEventListener("mouseup", release);
  b.addEventListener("mouseleave", release);
}
// tap board to rotate (touch)
canvas.addEventListener("touchstart", (e) => {
  if (mode !== "playing") return;
  const t = e.changedTouches[0];
  const { bx, by, w, h } = view;
  if (t.clientX >= bx && t.clientX <= bx + w && t.clientY >= by && t.clientY <= by + h) {
    e.preventDefault();
    doCommand("rotate");
  }
}, { passive: false });
// swipe down on board = hard drop
let swipeStart = null;
canvas.addEventListener("touchstart", (e) => { const t = e.changedTouches[0]; swipeStart = { x: t.clientX, y: t.clientY, time: performance.now() }; }, { passive: true });
canvas.addEventListener("touchend", (e) => {
  if (!swipeStart || mode !== "playing") { swipeStart = null; return; }
  const t = e.changedTouches[0];
  const dy = t.clientY - swipeStart.y, dx = t.clientX - swipeStart.x;
  const dt = performance.now() - swipeStart.time;
  if (dy > 60 && Math.abs(dy) > Math.abs(dx) * 1.5 && dt < 350) doCommand("hardDrop");
  swipeStart = null;
}, { passive: true });

// gamepad
let padPrev = {};
function pollPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    gp.buttons.forEach((b, i) => {
      const cmd = PAD[i];
      if (!cmd) return;
      const was = padPrev[i] || false;
      if (b.pressed && !was) {
        if (cmd === "left" || cmd === "right") { repeatState[cmd].held = true; repeatState[cmd].t = 0; doCommand(cmd); }
        else if (cmd === "softDrop") { repeatState.softDrop.held = true; if (game) game.softDrop = true; }
        else doCommand(cmd);
      }
      if (!b.pressed && was) {
        if (cmd === "left" || cmd === "right") repeatState[cmd].held = false;
        else if (cmd === "softDrop") { repeatState.softDrop.held = false; if (game) game.softDrop = false; }
      }
      padPrev[i] = b.pressed;
    });
    // analog stick horizontal
    const ax = gp.axes[0] || 0;
    handleAxis("padLeft", ax < -0.5, "left");
    handleAxis("padRight", ax > 0.5, "right");
    const ay = gp.axes[1] || 0;
    const sd = ay > 0.5;
    if (sd && !padPrev.sd) { repeatState.softDrop.held = true; if (game) game.softDrop = true; }
    if (!sd && padPrev.sd) { repeatState.softDrop.held = false; if (game) game.softDrop = false; }
    padPrev.sd = sd;
    break;
  }
}
function handleAxis(key, active, cmd) {
  if (active && !padPrev[key]) { repeatState[cmd].held = true; repeatState[cmd].t = 0; doCommand(cmd); }
  if (!active && padPrev[key]) repeatState[cmd].held = false;
  padPrev[key] = active;
}

// ---------------- loop ----------------
const STEP = 1000 / 60;
let acc = 0, last = performance.now(), frames = 0, fpsAt = last, fps = 0;
const dev = new URLSearchParams(location.search).has("dev");
if (dev) document.getElementById("dev").style.display = "block";

addEventListener("blur", () => { if (mode === "playing") pauseGame(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "playing") pauseGame(); });

function stepGame() {
  // horizontal DAS/ARR
  for (const dir of ["left", "right"]) {
    const r = repeatState[dir];
    if (r.held) {
      r.t++;
      if (r.t >= dasDelay && (r.t - dasDelay) % arrRate === 0) doCommand(dir);
    }
  }
  game.tick();
  // consume events for audio + fx
  for (const ev of game.drainEvents()) {
    if (ev.t === "clear") { snd.clear(ev.n); pushFlash(ev.rows); }
    else if (ev.t === "levelup") snd.levelup();
    else if(ev.t==="lock"){practiceLocks++;if(training&&practiceLocks>=4){pauseGame();document.querySelector("#screenPause h2").textContent="Training geschafft!";}}
    else if (ev.t === "gameover") onGameOver();
  }
  // advance flashes
  flashes = flashes.filter((f) => { f.t -= 0.08; return f.t > 0; });
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = now - last; last = now;
  pollPad();
  if (mode === "playing") {
    acc += Math.min(elapsed, 100)*(training?.65:1);
    while (acc >= STEP) { stepGame(); acc -= STEP; }
  } else {
    acc = 0;
  }
  render();
  if (dev) {
    frames++;
    if (now - fpsAt >= 500) { fps = Math.round(frames * 1000 / (now - fpsAt)); frames = 0; fpsAt = now; document.getElementById("dev").textContent = fps + " fps · " + mode; }
  }
}
requestAnimationFrame(frame);

// ---------------- flow control ----------------
function startGame() {
  practiceLocks=0;document.querySelector("#screenPause h2").textContent="Pause";
  game = new Game();
  game.softDrop = false;
  flashes = [];
  resize();
  setMode("playing");
  snd.ensure();
  snd.setMusicOn(snd.musicOn);
}
function pauseGame() {
  if (mode !== "playing") return;
  setMode("paused");
  if (game) game.softDrop = false;
  resetRepeats();
}
function resumeGame() {
  if (mode !== "paused") return;
  setMode("playing");
  last = performance.now();
}
function resetRepeats() {
  repeatState.left.held = repeatState.right.held = repeatState.softDrop.held = false;
  if (game) game.softDrop = false;
}
function onGameOver() {
  snd.gameover();
  let isNew = false;
  if (!training && game.score > best) { best = game.score; isNew = true; try { localStorage.setItem("bringhen_platten_v3_best", String(best)); } catch (e) {} }
  document.getElementById("ovScore").textContent = game.score;
  document.getElementById("ovLines").textContent = game.lines;
  document.getElementById("ovBest").textContent = best;
  document.getElementById("ovNew").style.display = isNew ? "block" : "none";
  setMode("over");
  resetRepeats();
}
function quitToTitle() {
  game = null;
  setMode("title");
  resetRepeats();
}

// ---------------- buttons ----------------
const click = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", () => { snd.ui(); fn(); }); };

click("btnStart",()=>{training=false;startGame();});
click("trainingBtn",()=>{training=true;startGame();});
click("coverStart",()=>{document.getElementById("brandCover").hidden=true;});
click("btnAgain", startGame);
click("btnResume", resumeGame);
click("btnQuit", quitToTitle);
click("btnOverBack", quitToTitle);

// how-to
click("btnHow", () => { prevScreen = "title"; showScreen("how"); });
click("btnPauseHow", () => { prevScreen = "pause"; showScreen("how"); });
click("btnHowBack", () => showScreen(prevScreen));

// audio menu
click("btnAudio1", () => { prevScreen = "title"; showScreen("audio"); });
click("btnPauseAudio", () => { prevScreen = "pause"; showScreen("audio"); });
click("btnAudioBack", () => showScreen(prevScreen));

// in-game HUD
click("btnMenu", () => { if (mode === "playing") pauseGame(); else if (mode === "paused") resumeGame(); });
document.getElementById("btnBack").addEventListener("click", () => {
  snd.ui();
  if (mode === "playing" || mode === "paused") quitToTitle();
});

// audio controls
const musicOnBtn = document.getElementById("musicOn"), musicOffBtn = document.getElementById("musicOff");
const sfxOnBtn = document.getElementById("sfxOn"), sfxOffBtn = document.getElementById("sfxOff");
function setMusicUI(on) { musicOnBtn.classList.toggle("on", on); musicOffBtn.classList.toggle("on", !on); snd.setMusicOn(on); }
function setSfxUI(on) { sfxOnBtn.classList.toggle("on", on); sfxOffBtn.classList.toggle("on", !on); snd.setSfxOn(on); }
musicOnBtn.addEventListener("click", () => { setMusicUI(true); snd.ui(); });
musicOffBtn.addEventListener("click", () => setMusicUI(false));
sfxOnBtn.addEventListener("click", () => { setSfxUI(true); snd.ui(); });
sfxOffBtn.addEventListener("click", () => setSfxUI(false));
document.getElementById("musicVol").addEventListener("input", (e) => snd.setMusicVol(e.target.value / 100));
document.getElementById("sfxVol").addEventListener("input", (e) => { snd.setSfxVol(e.target.value / 100); });
document.getElementById("sfxVol").addEventListener("change", () => snd.ui());

// resume audio context on first interaction
const kick = () => { snd.ensure(); };
addEventListener("pointerdown", kick, { once: true });
addEventListener("keydown", kick, { once: true });

// init
setMode("title");
render();

if(new URLSearchParams(location.search).has("qa"))window.__qa={get:()=>({mode,game,best,training})};
document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseGame()});
const audioSaved=JSON.parse(localStorage.getItem('bringhen_audio')||'{}');if(audioSaved.music===false)setMusicUI(false);if(audioSaved.sfx===false)setSfxUI(false);for(const id of ['musicOn','musicOff','sfxOn','sfxOff'])document.getElementById(id).addEventListener('click',()=>localStorage.setItem('bringhen_audio',JSON.stringify({music:snd.musicOn,sfx:snd.sfxOn})));

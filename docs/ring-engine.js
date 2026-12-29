// The ring animation engine, for the browser. A line-for-line copy of firmware/pebble-pager/ring.h: keep the two
// in step, and check them against each other after any change (see AGENTS.md). Used by virtual-pager.html.
const RING_PIXELS = 12;
const RING_STEP_MS = 5;
const RING_STEP_S = RING_STEP_MS / 1000;

const ringTune = {
  speed: 0.9, accel: 0.2, maxSpeed: 1.9, tail: 5.5, tailPower: 1.0, attackHz: 2.6, releaseHz: 1.5,
  leap: 1.2, recoil: 1.0, bounceHz: 3.0, bounceDamp: 0.35, stretch: 1.0, pastel: 0.2, whiteGain: 1.0, whiteFrom: 0.5, whiteTo: 0.9, peak: 1.4, budgetMa: 180.0, meter: 0.6, connect: 0.3, connectFade: 0.12, fail: 0.55
};

const ring = {
  down: false, level: 0, vel: 0, hop: 0, hopVel: 0, angle: 0, held: 0, speed: 0, color: [0, 0, 0, 0],
  failT: -1, blipT: -1, blipColor: [0, 0, 0, 0], blipAt: 0,
  busy: false, busyLevel: 0, busyAngle: 0, busyColor: [0, 0, 0, 0],
  meterFill: 0, meterTarget: 0, meterLevel: 0, meterColor: [0, 0, 0, 0], gaugeMs: -1, gaugePixels: 0,
  connectAt: -1, connectSecs: 0, connectFinishT: -1, connectFrom: 0, connectFill: 0, connectPx: new Array(RING_PIXELS).fill(0), connectLevel: 0, connectColor: [0, 0, 0, 0],
  play: null, playCount: 0, playIndex: 0, playLeftMs: 0, clock: 0
};

function ringSplit(rgb, out) {
  const r = ((rgb >> 16) & 255) / 255, g = ((rgb >> 8) & 255) / 255, b = (rgb & 255) / 255;
  const w = Math.min(r, Math.min(g, b)), top = Math.max(r, Math.max(g, b)) - w;
  if (top < 0.001) { out[0] = out[1] = out[2] = 0; out[3] = 1; return; }
  out[0] = (r - w) / top; out[1] = (g - w) / top; out[2] = (b - w) / top;
  out[3] = w * ringTune.pastel;
}

function ringSetColor(rgb) { ringSplit(rgb, ring.color); }

function ringPress(down) {
  if (down === ring.down) return;
  ring.down = down;
  const kick = 6.2831853 * ringTune.bounceHz * 1.4;
  if (down) { ring.held = 0; ring.speed = ringTune.speed; ring.hopVel += ringTune.leap * kick; }
  else ring.hopVel -= ringTune.recoil * kick;
}

function ringPlay(ms, count) {
  ring.play = ms; ring.playCount = count; ring.playIndex = 0;
  ring.playLeftMs = count > 0 ? ms[0] : 0;
  if (count > 0) ringPress(true);
}

function ringFail() { ring.failT = 0; }
function ringBlip(rgb, at = 0) { ringSplit(rgb, ring.blipColor); ring.blipAt = at; ring.blipT = 0; }
function ringBusy(rgb) { ringSplit(rgb, ring.busyColor); ring.busy = true; }
function ringBusyStop() { ring.busy = false; }

function ringMeter(rgb, fill, level) {
  ringSplit(rgb, ring.meterColor);
  ring.meterFill = fill; ring.meterTarget = level; ring.gaugeMs = -1;
}
function ringMeterStop() { ring.meterTarget = 0; ring.gaugeMs = -1; }
function ringGauge(rgb, pixels) {
  ringSplit(rgb, ring.meterColor);
  ring.gaugePixels = pixels; ring.gaugeMs = 0; ring.meterFill = 0; ring.meterTarget = 1;
}

function ringConnect(rgb, seconds) {
  if (ring.connectAt >= 0) return;
  ringSplit(rgb, ring.connectColor);
  ring.connectSecs = seconds; ring.connectAt = 0; ring.connectFinishT = -1; ring.connectFill = 0;
  ring.connectPx.fill(0);
}
function ringConnectFinish() {
  if (ring.connectAt < 0 || ring.connectFinishT >= 0) return;
  ring.connectFrom = Math.min(1.0, ring.connectAt / ring.connectSecs);
  ring.connectFinishT = 0;
}
function ringConnectStop() { ring.connectAt = -1; ring.connectFinishT = -1; }
function ringConnecting() { return ring.connectAt >= 0; }

function ringActive() {
  return ring.down || ring.level > 0 || ring.failT >= 0 || ring.blipT >= 0 || ring.play !== null ||
         ring.busy || ring.busyLevel > 0 || ring.meterTarget > 0 || ring.meterLevel > 0 ||
         ring.connectAt >= 0 || ring.connectLevel > 0;
}

function ringSmooth(a, b, x) {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
}

function ringStep() {
  const dt = RING_STEP_S, twoPi = 6.2831853;
  ring.clock += dt;

  if (ring.play) {
    ring.playLeftMs -= RING_STEP_MS;
    while (ring.play && ring.playLeftMs <= 0) {
      ring.playIndex++;
      if (ring.playIndex >= ring.playCount) { ring.play = null; ringPress(false); break; }
      ring.playLeftMs += ring.play[ring.playIndex];
      ringPress(ring.playIndex % 2 === 0);
    }
  }

  const w = twoPi * (ring.down ? ringTune.attackHz : ringTune.releaseHz);
  const target = ring.down ? 1.0 : 0.0;
  ring.vel += (w * w * (target - ring.level) - 2 * w * ring.vel) * dt;
  ring.level += ring.vel * dt;
  if (ring.level > 1) ring.level = 1;
  if (ring.level < 0 || (!ring.down && ring.level < 0.003 && ring.vel <= 0)) { ring.level = 0; ring.vel = 0; ring.hop = 0; ring.hopVel = 0; }

  const wb = twoPi * ringTune.bounceHz;
  ring.hopVel += (-wb * wb * ring.hop - 2 * ringTune.bounceDamp * wb * ring.hopVel) * dt;
  ring.hop += ring.hopVel * dt;

  if (ring.down) {
    ring.held += dt;
    ring.speed = Math.min(ringTune.maxSpeed, ringTune.speed + ringTune.accel * ring.held);
    ring.angle += ring.speed * dt;
  } else {
    ring.angle += ring.speed * Math.min(ring.level, 1.0) * dt;
  }
  if (ring.angle >= 1024) ring.angle -= 1024;

  if (ring.failT >= 0) { ring.failT += dt; if (ring.failT >= 1.35) ring.failT = -1; }
  if (ring.blipT >= 0) { ring.blipT += dt; if (ring.blipT >= 0.9) ring.blipT = -1; }

  ring.busyLevel += ((ring.busy ? 1.0 : 0.0) - ring.busyLevel) * 6.0 * dt;
  if (!ring.busy && ring.busyLevel < 0.003) ring.busyLevel = 0;
  if (ring.busyLevel > 0) { ring.busyAngle += 0.8 * dt; if (ring.busyAngle >= 1) ring.busyAngle -= 1; }

  if (ring.gaugeMs >= 0) {
    ring.gaugeMs += RING_STEP_MS;
    ring.meterFill = ring.gaugePixels * ringSmooth(0.0, 500.0, ring.gaugeMs);
    if (ring.gaugeMs >= 2500) { ring.gaugeMs = -1; ring.meterTarget = 0; }
  }
  ring.meterLevel += (ring.meterTarget - ring.meterLevel) * 8.0 * dt;
  if (ring.meterTarget === 0 && ring.meterLevel < 0.003) ring.meterLevel = 0;

  if (ring.connectAt >= 0) {
    ring.connectAt += dt;
    if (ring.connectFinishT >= 0) { ring.connectFinishT += dt; if (ring.connectFinishT >= 0.999) ringConnectStop(); }
    else if (ring.connectAt >= ring.connectSecs + 2.0) ringConnectStop();
    if (ring.connectAt >= 0)
      ring.connectFill = ring.connectFinishT >= 0 ? ring.connectFrom + (1.0 - ring.connectFrom) * ringSmooth(0.0, 1.0, ring.connectFinishT)
                                                  : Math.min(1.0, ring.connectAt / ring.connectSecs);
    if (ring.connectAt >= 0)
      for (let i = 0; i < RING_PIXELS; i++)
        if (ring.connectFill * RING_PIXELS > i) ring.connectPx[i] = Math.min(1.0, ring.connectPx[i] + dt / ringTune.connectFade);
  }
  const taken = ring.down || ring.level > 0.02 || ring.play !== null || ring.meterTarget > 0 || ring.meterLevel > 0.01;
  ring.connectLevel += ((ring.connectAt >= 0 && !taken ? 1.0 : 0.0) - ring.connectLevel) * 8.0 * dt;
  if ((ring.connectAt < 0 || taken) && ring.connectLevel < 0.003) ring.connectLevel = 0;
}

function ringAdvance(nowS) {
  if (nowS - ring.clock > 1.0) ring.clock = nowS - 1.0;
  while (ring.clock + RING_STEP_S <= nowS) ringStep();
}

function ringRender(out) {
  const px = [];
  const level = ring.level;
  let head = (ring.angle - Math.floor(ring.angle)) * RING_PIXELS + ring.hop;
  while (head < 0) head += RING_PIXELS;
  while (head >= RING_PIXELS) head -= RING_PIXELS;
  let tail = ringTune.tail * (0.35 + 0.65 * Math.min(1.0, level * 3.0)) + ringTune.stretch * ring.hop;
  if (tail < 1) tail = 1;
  const fading = ring.down ? 0 : 1 - Math.min(level, 1.0);
  for (let i = 0; i < RING_PIXELS; i++) {
    let behind = head - i;
    if (behind < 0) behind += RING_PIXELS;
    const ahead = RING_PIXELS - behind;
    let bright = 0, white = 0;
    if (ahead < 1) bright = 1 - ahead;
    else if (behind <= tail) {
      const along = behind / tail;
      bright = Math.pow(1 - along, ringTune.tailPower);
      white = ringSmooth(ringTune.whiteFrom, ringTune.whiteTo, along);
    }
    white += (1 - white) * fading * 0.85;
    bright *= level * ringTune.peak;
    px.push([ring.color[0] * (1 - white) * bright, ring.color[1] * (1 - white) * bright, ring.color[2] * (1 - white) * bright,
             (ring.color[3] * (1 - white) + ringTune.whiteGain * white) * bright]);
  }

  if (ring.failT >= 0) {
    const t = ring.failT;
    let pulse = 0;
    if (t < 0.6) pulse = Math.sin(3.1415927 * t / 0.6);
    else if (t >= 0.75) pulse = Math.sin(3.1415927 * (t - 0.75) / 0.6);
    pulse = pulse * pulse * ringTune.fail;
    for (let i = 0; i < RING_PIXELS; i++) px[i][0] += 0.9 * pulse;
  }
  if (ring.blipT >= 0) {
    let breath = Math.sin(3.1415927 * ring.blipT / 0.9);
    breath = breath * breath * ringTune.peak * 0.8;
    const at = [(ring.blipAt + RING_PIXELS - 1) % RING_PIXELS, ring.blipAt, (ring.blipAt + 1) % RING_PIXELS], share = [0.25, 1.0, 0.25];
    for (let k = 0; k < 3; k++)
      for (let c = 0; c < 4; c++) px[at[k]][c] += ring.blipColor[c] * breath * share[k];
  }
  if (ring.busyLevel > 0) {
    for (let i = 0; i < RING_PIXELS; i++) {
      let d = Math.abs(i - ring.busyAngle * RING_PIXELS) % (RING_PIXELS / 2.0);
      if (d > RING_PIXELS / 4.0) d = RING_PIXELS / 2.0 - d;
      if (d >= 1.5) continue;
      for (let c = 0; c < 4; c++) px[i][c] += ring.busyColor[c] * (1 - d / 1.5) * ring.busyLevel * 0.8;
    }
  }
  if (ring.connectLevel > 0) {
    for (let i = 0; i < RING_PIXELS; i++) {
      for (let c = 0; c < 4; c++) px[i][c] += ring.connectColor[c] * ring.connectPx[i] * ring.connectLevel * ringTune.connect;
    }
  }
  if (ring.meterLevel > 0) {
    for (let i = 0; i < RING_PIXELS; i++) {
      let lit = ring.meterFill - i;
      lit = lit < 0 ? 0 : lit > 1 ? 1 : lit;
      for (let c = 0; c < 4; c++) px[i][c] += ring.meterColor[c] * lit * ring.meterLevel * ringTune.meter;
    }
  }

  let sum = 0;
  for (let i = 0; i < RING_PIXELS; i++)
    for (let c = 0; c < 4; c++) {
      const v = px[i][c] < 0 ? 0 : px[i][c] > 1 ? 1 : px[i][c];
      px[i][c] = Math.pow(v, 2.2);
      sum += px[i][c];
    }
  const idle = RING_PIXELS * 1.0, draw = sum * 18.0;
  const scale = draw > ringTune.budgetMa - idle ? (ringTune.budgetMa - idle) / draw : 1.0;
  for (let i = 0; i < RING_PIXELS; i++)
    for (let c = 0; c < 4; c++) out[i][c] = Math.floor(px[i][c] * scale * 255.0 + 0.5);
  return idle + draw * scale;
}

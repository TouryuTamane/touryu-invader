(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const scoreEl = document.getElementById('score');
  const hiScoreEl = document.getElementById('hi-score');
  const waveEl = document.getElementById('wave');
  const livesEl = document.getElementById('lives');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlay-title');
  const overlaySubtitle = document.getElementById('overlay-subtitle');
  const startBtn = document.getElementById('start-btn');
  const btnLeft = document.getElementById('btn-left');
  const btnRight = document.getElementById('btn-right');
  const btnFire = document.getElementById('btn-fire');
  const btnMute = document.getElementById('btn-mute');

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;

  // --- Retro Sound Synthesizer (Web Audio API) ---
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.marchStep = 0;
      this.lastMarchStep = -1;
      this.marchFlashTimer = 0;
      // 「ドッ↗︎、ドッ→、ドッ↘︎、ドッ↓」の4拍パターン（開始周波数・終了周波数・表示ラベル）
      this.marchPattern = [
        { startFreq: 145, endFreq: 190, label: 'ドッ↗' }, // 1拍目: ドッ↗︎ (少し上がる)
        { startFreq: 140, endFreq: 140, label: 'ドッ→' }, // 2拍目: ドッ→ (真っ直ぐ)
        { startFreq: 130, endFreq: 100, label: 'ドッ↘' }, // 3拍目: ドッ↘︎ (少し下がる)
        { startFreq: 112, endFreq: 68,  label: 'ドッ↓' }  // 4拍目: ドッ↓ (低く沈む)
      ];
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    resetMarch() {
      this.marchStep = 0;
      this.lastMarchStep = -1;
      this.marchFlashTimer = 0;
    }

    toggleMute() {
      this.muted = !this.muted;
      btnMute.textContent = this.muted ? '🔇' : '🔊';
    }

    playShoot() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.14);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playAlienHit() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.18);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    }

    playPlayerHit() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const bufferSize = this.ctx.sampleRate * 0.45;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.4));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.45);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start(now);
    }

    playMarch(stepDuration = 0.14) {
      const currentIdx = this.marchStep;
      const beat = this.marchPattern[currentIdx];
      this.lastMarchStep = currentIdx;
      this.marchFlashTimer = Math.min(0.28, Math.max(0.1, stepDuration * 0.85));
      this.marchStep = (this.marchStep + 1) % this.marchPattern.length;

      if (this.muted || !this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();

      const now = this.ctx.currentTime;
      const dur = Math.min(0.15, Math.max(0.065, stepDuration * 0.75));

      // メイン矩形波 (輪郭のある「ドッ」)
      const oscMain = this.ctx.createOscillator();
      oscMain.type = 'square';
      // 最初の一瞬だけアタック感（打撃音）をつけてからピッチ変化させる
      oscMain.frequency.setValueAtTime(beat.startFreq * 1.25, now);
      oscMain.frequency.exponentialRampToValueAtTime(beat.startFreq, now + 0.018);
      oscMain.frequency.exponentialRampToValueAtTime(beat.endFreq, now + dur);

      // サブオシレーター（重低音の厚み）
      const oscSub = this.ctx.createOscillator();
      oscSub.type = 'sawtooth';
      oscSub.frequency.setValueAtTime(beat.startFreq * 0.5, now);
      oscSub.frequency.exponentialRampToValueAtTime(beat.endFreq * 0.5, now + dur);

      // ローパスフィルターで重厚なアナログ筐体サウンドに整形
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(3.0, now);
      filter.frequency.setValueAtTime(680, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + dur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.008, now + dur);

      oscMain.connect(filter);
      oscSub.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      oscMain.start(now);
      oscSub.start(now);
      oscMain.stop(now + dur + 0.01);
      oscSub.stop(now + dur + 0.01);
    }

    // UFO出現時のアピール音（「キュイーーーン！」）
    playUfoSpawn() {
      if (this.muted || !this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.28);

      // ビブラート変調でレトロUFO感を強調
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(18, now);
      lfoGain.gain.setValueAtTime(65, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.26, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.31);
      lfo.stop(now + 0.31);
    }

    // UFO飛行中の「ヒュイヒュイヒュイ…」移動音（アーケード版SN76477風）
    playUfoBeep() {
      if (this.muted || !this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const now = this.ctx.currentTime;
      const dur = 0.18;

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      // メイン音＋わずかにデチューンした矩形波で「ヒュイヒュイ」のうねりを作る
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(480, now);
      osc1.frequency.exponentialRampToValueAtTime(960, now + dur * 0.5);
      osc1.frequency.exponentialRampToValueAtTime(440, now + dur);

      osc2.type = 'square';
      osc2.frequency.setValueAtTime(486, now);
      osc2.frequency.exponentialRampToValueAtTime(972, now + dur * 0.5);
      osc2.frequency.exponentialRampToValueAtTime(446, now + dur);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(800, now);
      filter.Q.setValueAtTime(1.8, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.015, now + dur);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.01);
      osc2.stop(now + dur + 0.01);
    }

    // UFO撃墜時の特別な効果音（「ピロロロロ…！」）
    playUfoHit() {
      if (this.muted || !this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const now = this.ctx.currentTime;
      const dur = 0.55;

      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + dur);

      lfo.type = 'triangle';
      lfo.frequency.setValueAtTime(22, now);
      lfoGain.gain.setValueAtTime(140, now);

      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + dur);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      lfo.start(now);
      osc.stop(now + dur + 0.01);
      lfo.stop(now + dur + 0.01);
    }

    playWaveClear() {
      if (this.muted || !this.ctx) return;
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((freq, idx) => {
        const now = this.ctx.currentTime + idx * 0.09;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      });
    }
  }

  const sound = new SoundEngine();

  // --- Pixel Art Sprite Maps (1 = filled pixel) ---
  const SPRITES = {
    squid: [
      [
        '00011000',
        '00111100',
        '01111110',
        '11011011',
        '11111111',
        '00100100',
        '01011010',
        '10100101'
      ],
      [
        '00011000',
        '00111100',
        '01111110',
        '11011011',
        '11111111',
        '01011010',
        '10000001',
        '01000010'
      ]
    ],
    crab: [
      [
        '00100000100',
        '00010001000',
        '00111111100',
        '01101110110',
        '11111111111',
        '10111111101',
        '10100000101',
        '00011011000'
      ],
      [
        '00100000100',
        '10010001001',
        '10111111101',
        '11101110111',
        '11111111111',
        '01111111110',
        '00100000100',
        '01000000010'
      ]
    ],
    octopus: [
      [
        '000011110000',
        '011111111110',
        '111111111111',
        '111001100111',
        '111111111111',
        '000110011000',
        '001101101100',
        '110000000011'
      ],
      [
        '000011110000',
        '011111111110',
        '111111111111',
        '111001100111',
        '111111111111',
        '001101101100',
        '011000000110',
        '001100001100'
      ]
    ],
    ufo: [
      '0000011111100000',
      '0001111111111000',
      '0011111111111100',
      '0110110110110110',
      '1111111111111111',
      '0011100110011100',
      '0001000000001000'
    ],
    player: [
      '0000001000000',
      '0000011100000',
      '0000011100000',
      '0111111111110',
      '1111111111111',
      '1111111111111',
      '1111111111111'
    ]
  };

  function drawSprite(spriteRows, x, y, scale, color) {
    ctx.fillStyle = color;
    for (let r = 0; r < spriteRows.length; r++) {
      const row = spriteRows[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] === '1') {
          ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
        }
      }
    }
  }

  // --- Background Stars ---
  const stars = Array.from({ length: 70 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    size: Math.random() < 0.8 ? 1.5 : 2.5,
    alpha: 0.25 + Math.random() * 0.65,
    twinkleSpeed: 0.01 + Math.random() * 0.03
  }));

  // --- Game State ---
  let state = 'MENU'; // MENU, PLAYING, PAUSED, GAMEOVER
  let score = 0;
  let hiScore = Number(localStorage.getItem('space_invaders_hiscore') || 0);
  let wave = 1;
  let lives = 3;

  const keys = {
    left: false,
    right: false,
    fire: false
  };

  let player = null;
  let playerBullets = [];
  let alienBullets = [];
  let aliens = [];
  let bunkers = [];
  let particles = [];
  let floatingTexts = [];
  let ufo = null;

  // Alien movement control
  let alienDir = 1; // 1 = right, -1 = left
  let alienAnimFrame = 0;
  let alienMoveTimer = 0;
  let ufoSpawnTimer = 0;
  let ufoBeepTimer = 0;
  let respawnTimer = 0;

  function updateHud() {
    scoreEl.textContent = String(score).padStart(5, '0');
    hiScoreEl.textContent = String(hiScore).padStart(5, '0');
    waveEl.textContent = String(wave).padStart(2, '0');
    livesEl.innerHTML = '';
    for (let i = 0; i < Math.max(0, lives); i++) {
      const div = document.createElement('div');
      div.className = 'life-icon';
      livesEl.appendChild(div);
    }
  }

  function createPlayer() {
    return {
      w: 13 * 3,
      h: 7 * 3,
      x: WIDTH / 2 - (13 * 3) / 2,
      y: HEIGHT - 54,
      speed: 310,
      cooldown: 0,
      alive: true,
      invincibleTimer: 0
    };
  }

  function createBunkers() {
    bunkers = [];
    const bunkerCount = 4;
    const blockScale = 6;
    const shape = [
      '001111111100',
      '011111111110',
      '111111111111',
      '111111111111',
      '111111111111',
      '111100001111',
      '111000000111',
      '111000000111'
    ];
    const bunkerWidth = shape[0].length * blockScale;
    const totalSpacing = WIDTH - 140;
    const step = totalSpacing / (bunkerCount - 1);

    for (let b = 0; b < bunkerCount; b++) {
      const startX = 70 + b * step - bunkerWidth / 2;
      const startY = HEIGHT - 135;
      for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
          if (shape[r][c] === '1') {
            bunkers.push({
              x: startX + c * blockScale,
              y: startY + r * blockScale,
              w: blockScale,
              h: blockScale,
              hp: 2
            });
          }
        }
      }
    }
  }

  function createAliens() {
    aliens = [];
    const rows = 5;
    const cols = 11;
    const startX = 85;
    const startY = 78 + Math.min((wave - 1) * 14, 56);
    const spacingX = 52;
    const spacingY = 40;
    const scale = 3;

    for (let r = 0; r < rows; r++) {
      let type = 'octopus';
      let color = '#00f3ff';
      let points = 10;

      if (r === 0) {
        type = 'squid';
        color = '#ff007f';
        points = 30;
      } else if (r === 1 || r === 2) {
        type = 'crab';
        color = '#39ff14';
        points = 20;
      }

      const spriteCols = SPRITES[type][0][0].length;
      const w = spriteCols * scale;
      const h = 8 * scale;

      for (let c = 0; c < cols; c++) {
        aliens.push({
          row: r,
          col: c,
          type,
          color,
          points,
          x: startX + c * spacingX + (36 - w) / 2,
          y: startY + r * spacingY,
          w,
          h,
          scale,
          alive: true
        });
      }
    }

    alienDir = 1;
    alienAnimFrame = 0;
    alienMoveTimer = 0.5;
    sound.resetMarch();
  }

  function spawnParticles(x, y, color, count = 18) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 170;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2 + Math.random() * 3,
        color,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65
      });
    }
  }

  function spawnFloatingText(x, y, text, color = '#ffe600') {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.9
    });
  }

  function addScore(pts) {
    score += pts;
    if (score > hiScore) {
      hiScore = score;
      localStorage.setItem('space_invaders_hiscore', String(hiScore));
    }
    updateHud();
  }

  function startGame() {
    sound.init();
    score = 0;
    wave = 1;
    lives = 3;
    player = createPlayer();
    playerBullets = [];
    alienBullets = [];
    particles = [];
    floatingTexts = [];
    ufo = null;
    ufoSpawnTimer = 6 + Math.random() * 5;
    createBunkers();
    createAliens();
    updateHud();
    state = 'PLAYING';
    overlay.classList.add('hidden');
  }

  function nextWave() {
    wave++;
    playerBullets = [];
    alienBullets = [];
    ufo = null;
    ufoSpawnTimer = 6 + Math.random() * 6;
    sound.playWaveClear();
    createAliens();
    // Repair bunkers slightly every wave
    createBunkers();
    updateHud();
    spawnFloatingText(WIDTH / 2, HEIGHT / 2, `WAVE ${wave}`, '#39ff14');
  }

  function triggerGameOver(reason = 'GAME OVER') {
    state = 'GAMEOVER';
    overlayTitle.textContent = reason;
    overlaySubtitle.textContent = `FINAL SCORE: ${score}  |  HI-SCORE: ${hiScore}`;
    startBtn.textContent = 'PLAY AGAIN (ENTER)';
    overlay.classList.remove('hidden');
  }

  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function killPlayer() {
    if (!player.alive || player.invincibleTimer > 0) return;
    sound.playPlayerHit();
    spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '#39ff14', 32);
    player.alive = false;
    lives--;
    updateHud();
    if (lives <= 0) {
      setTimeout(() => triggerGameOver('GAME OVER'), 900);
    } else {
      respawnTimer = 1.4;
    }
  }

  function update(dt) {
    // Twinkle stars
    for (const s of stars) {
      s.alpha += s.twinkleSpeed;
      if (s.alpha > 0.9 || s.alpha < 0.2) s.twinkleSpeed *= -1;
    }

    if (state !== 'PLAYING') return;

    // Player respawn or movement
    if (!player.alive) {
      respawnTimer -= dt;
      if (respawnTimer <= 0 && lives > 0) {
        player = createPlayer();
        player.invincibleTimer = 1.8;
      }
    } else {
      if (player.invincibleTimer > 0) player.invincibleTimer -= dt;
      if (player.cooldown > 0) player.cooldown -= dt;

      if (keys.left) player.x -= player.speed * dt;
      if (keys.right) player.x += player.speed * dt;
      player.x = Math.max(24, Math.min(WIDTH - 24 - player.w, player.x));

      if (keys.fire && player.cooldown <= 0 && playerBullets.length < 2) {
        playerBullets.push({
          x: player.x + player.w / 2 - 2,
          y: player.y - 10,
          w: 4,
          h: 14,
          vy: -540
        });
        player.cooldown = 0.28;
        sound.playShoot();
      }
    }

    // UFO Logic
    if (!ufo) {
      ufoSpawnTimer -= dt;
      if (ufoSpawnTimer <= 0) {
        const fromLeft = Math.random() < 0.5;
        const w = 16 * 3;
        const h = 7 * 3;
        ufo = {
          x: fromLeft ? -w : WIDTH + w,
          y: 38,
          w,
          h,
          vx: fromLeft ? 135 : -135,
          points: [50, 100, 150, 300][Math.floor(Math.random() * 4)]
        };
        sound.playUfoSpawn();
        ufoBeepTimer = 0.26;
        ufoSpawnTimer = 11 + Math.random() * 7;
      }
    } else {
      ufo.x += ufo.vx * dt;
      ufoBeepTimer -= dt;
      if (ufoBeepTimer <= 0) {
        sound.playUfoBeep();
        ufoBeepTimer = 0.19;
      }
      if (ufo.x < -80 || ufo.x > WIDTH + 80) {
        ufo = null;
      }
    }

    // Player Bullets
    for (let i = playerBullets.length - 1; i >= 0; i--) {
      const b = playerBullets[i];
      b.y += b.vy * dt;

      if (b.y + b.h < 0) {
        playerBullets.splice(i, 1);
        continue;
      }

      // Check bunker hit
      let hitBunker = false;
      for (let j = bunkers.length - 1; j >= 0; j--) {
        if (rectsOverlap(b, bunkers[j])) {
          bunkers[j].hp--;
          if (bunkers[j].hp <= 0) bunkers.splice(j, 1);
          spawnParticles(b.x, b.y, '#39ff14', 5);
          playerBullets.splice(i, 1);
          hitBunker = true;
          break;
        }
      }
      if (hitBunker) continue;

      // Check UFO hit
      if (ufo && rectsOverlap(b, ufo)) {
        sound.playUfoHit();
        spawnParticles(ufo.x + ufo.w / 2, ufo.y + ufo.h / 2, '#ffe600', 26);
        spawnFloatingText(ufo.x + ufo.w / 2, ufo.y, `+${ufo.points}`, '#ffe600');
        addScore(ufo.points);
        ufo = null;
        playerBullets.splice(i, 1);
        continue;
      }

      // Check Alien hit
      for (const alien of aliens) {
        if (alien.alive && rectsOverlap(b, alien)) {
          alien.alive = false;
          sound.playAlienHit();
          spawnParticles(alien.x + alien.w / 2, alien.y + alien.h / 2, alien.color, 18);
          addScore(alien.points);
          playerBullets.splice(i, 1);
          break;
        }
      }
    }

    // Alive aliens count
    const aliveAliens = aliens.filter(a => a.alive);
    if (aliveAliens.length === 0) {
      nextWave();
      return;
    }

    // Alien step movement (classic acceleration as fewer aliens remain)
    const ratio = aliveAliens.length / 55;
    const stepInterval = Math.max(0.055, (0.07 + ratio * 0.55) * Math.pow(0.92, wave - 1));
    alienMoveTimer -= dt;
    if (sound.marchFlashTimer > 0) sound.marchFlashTimer -= dt;

    if (alienMoveTimer <= 0) {
      alienMoveTimer = stepInterval;
      alienAnimFrame = (alienAnimFrame + 1) % 2;
      sound.playMarch(stepInterval);

      const stepX = 11 * alienDir;
      let hitEdge = false;
      for (const a of aliveAliens) {
        if (
          (alienDir === 1 && a.x + a.w + stepX > WIDTH - 24) ||
          (alienDir === -1 && a.x + stepX < 24)
        ) {
          hitEdge = true;
          break;
        }
      }

      if (hitEdge) {
        alienDir *= -1;
        for (const a of aliveAliens) {
          a.y += 18;
        }
      } else {
        for (const a of aliveAliens) {
          a.x += stepX;
        }
      }

      // Check if aliens erode bunkers or reach Earth
      for (const a of aliveAliens) {
        for (let j = bunkers.length - 1; j >= 0; j--) {
          if (rectsOverlap(a, bunkers[j])) {
            bunkers.splice(j, 1);
          }
        }
        if (a.y + a.h >= player.y) {
          triggerGameOver('INVADED!');
          return;
        }
      }
    }

    // Alien Shooting (only bottom-most alien in each column shoots)
    const fireChance = (1.1 + wave * 0.25) * dt;
    if (Math.random() < fireChance && alienBullets.length < 4 + Math.floor(wave / 2)) {
      const bottomByCol = new Map();
      for (const a of aliveAliens) {
        const prev = bottomByCol.get(a.col);
        if (!prev || a.row > prev.row) {
          bottomByCol.set(a.col, a);
        }
      }
      const shooters = Array.from(bottomByCol.values());
      if (shooters.length > 0) {
        const shooter = shooters[Math.floor(Math.random() * shooters.length)];
        alienBullets.push({
          x: shooter.x + shooter.w / 2 - 2,
          y: shooter.y + shooter.h,
          w: 4,
          h: 12,
          vy: 230 + wave * 18
        });
      }
    }

    // Update Alien Bullets
    for (let i = alienBullets.length - 1; i >= 0; i--) {
      const b = alienBullets[i];
      b.y += b.vy * dt;

      if (b.y > HEIGHT) {
        alienBullets.splice(i, 1);
        continue;
      }

      // Hit bunker
      let hitBunker = false;
      for (let j = bunkers.length - 1; j >= 0; j--) {
        if (rectsOverlap(b, bunkers[j])) {
          bunkers[j].hp--;
          if (bunkers[j].hp <= 0) bunkers.splice(j, 1);
          spawnParticles(b.x, b.y, '#ff007f', 5);
          alienBullets.splice(i, 1);
          hitBunker = true;
          break;
        }
      }
      if (hitBunker) continue;

      // Hit player bullet
      let hitBullet = false;
      for (let j = playerBullets.length - 1; j >= 0; j--) {
        if (rectsOverlap(b, playerBullets[j])) {
          spawnParticles(b.x, b.y, '#ffffff', 8);
          playerBullets.splice(j, 1);
          alienBullets.splice(i, 1);
          hitBullet = true;
          break;
        }
      }
      if (hitBullet) continue;

      // Hit player
      if (player.alive && rectsOverlap(b, player)) {
        alienBullets.splice(i, 1);
        killPlayer();
      }
    }

    // Update Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update Floating Texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  function render() {
    ctx.fillStyle = '#04050c';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Draw Stars
    for (const s of stars) {
      ctx.fillStyle = `rgba(255, 255, 255, ${s.alpha.toFixed(2)})`;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }

    // Ground line
    ctx.strokeStyle = '#39ff14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, HEIGHT - 24);
    ctx.lineTo(WIDTH - 20, HEIGHT - 24);
    ctx.stroke();

    // Draw Bunkers
    for (const block of bunkers) {
      ctx.fillStyle = block.hp === 2 ? '#39ff14' : '#1d940b';
      ctx.fillRect(block.x, block.y, block.w, block.h);
    }

    // Draw UFO
    if (ufo) {
      drawSprite(SPRITES.ufo, ufo.x, ufo.y, 3, '#ffe600');
    }

    // Draw Aliens
    for (const alien of aliens) {
      if (!alien.alive) continue;
      const sprite = SPRITES[alien.type][alienAnimFrame];
      drawSprite(sprite, alien.x, alien.y, alien.scale, alien.color);
    }

    // Draw Player
    if (player && player.alive) {
      const blink = player.invincibleTimer > 0 && Math.floor(player.invincibleTimer * 12) % 2 === 0;
      if (!blink) {
        drawSprite(SPRITES.player, player.x, player.y, 3, '#39ff14');
      }
    }

    // Draw Player Bullets
    ctx.fillStyle = '#ffffff';
    for (const b of playerBullets) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    // Draw Alien Bullets
    ctx.fillStyle = '#ff4d6d';
    for (const b of alienBullets) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    // Draw Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Draw Floating Texts
    ctx.font = '14px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    for (const ft of floatingTexts) {
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    // Draw Invader March Beat Indicator (「ドッ↗︎、ドッ→、ドッ↘︎、ドッ↓」)
    if (state === 'PLAYING' && !sound.muted) {
      ctx.font = 'bold 12px "Press Start 2P", monospace';
      ctx.textAlign = 'left';
      const baseX = WIDTH - 275;
      const baseY = 22;
      sound.marchPattern.forEach((b, idx) => {
        const isActive = idx === sound.lastMarchStep && sound.marchFlashTimer > 0;
        ctx.fillStyle = isActive ? '#39ff14' : 'rgba(148, 163, 184, 0.35)';
        ctx.fillText(b.label, baseX + idx * 66, baseY);
      });

      if (ufo) {
        const blinkUfo = Math.floor(performance.now() / 120) % 2 === 0;
        ctx.fillStyle = blinkUfo ? '#ffe600' : '#ff007f';
        ctx.fillText('🛸 UFO出現中! (ヒュイヒュイ…)', 24, 22);
      }
    }

    if (state === 'PAUSED') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#00f3ff';
      ctx.font = '24px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', WIDTH / 2, HEIGHT / 2);
    }
  }

  // --- Input Handling ---
  window.addEventListener('keydown', (e) => {
    sound.init();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'Space') {
      e.preventDefault();
      keys.fire = true;
    }
    if (e.code === 'Enter' && (state === 'MENU' || state === 'GAMEOVER')) {
      startGame();
    }
    if (e.code === 'KeyP') {
      if (state === 'PLAYING') state = 'PAUSED';
      else if (state === 'PAUSED') state = 'PLAYING';
    }
    if (e.code === 'KeyM') {
      sound.toggleMute();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    if (e.code === 'Space') keys.fire = false;
  });

  startBtn.addEventListener('click', () => {
    startGame();
  });

  btnMute.addEventListener('click', () => {
    sound.toggleMute();
  });

  function bindHoldButton(btn, keyName) {
    const start = (e) => {
      e.preventDefault();
      sound.init();
      keys[keyName] = true;
    };
    const end = (e) => {
      e.preventDefault();
      keys[keyName] = false;
    };
    btn.addEventListener('mousedown', start);
    btn.addEventListener('mouseup', end);
    btn.addEventListener('mouseleave', end);
    btn.addEventListener('touchstart', start, { passive: false });
    btn.addEventListener('touchend', end, { passive: false });
  }

  bindHoldButton(btnLeft, 'left');
  bindHoldButton(btnRight, 'right');
  bindHoldButton(btnFire, 'fire');

  // --- Main Game Loop ---
  updateHud();
  createBunkers();
  createAliens();
  player = createPlayer();

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

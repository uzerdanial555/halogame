import type { EnemyKind, GameEvent, ObstacleKind, GameView, SessionStatus } from '../contract';
import type { Input, Seat } from '../input';
import { isHound } from '../render/foes';
import type { Stage } from '../render/stage';
import { firstTime, saved } from './store';

const WORLD = { salt: 'Dry Harbour', fungal: 'Canyon Outpost', sky: 'Hanging On', glass: 'Blackout Base', mills: 'Scrap Front' } as const;
const THUMB = '<svg viewBox="0 0 62 78" aria-hidden="true"><path class="thumb" d="M31 3 49 14 52 40 45 60 47 78H15l2-18-7-20 3-26Z"/></svg>';
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const HUD_HTML = `
<div id="pad"></div>
<div id="hud">
  <div id="hurt"></div><div id="low"></div>
  <div id="from"><i></i><i></i><i></i></div>
  <div id="hull" role="meter" aria-label="Health" aria-valuemin="0" aria-valuemax="100"><i class="lost"></i><i class="full"></i></div>
  <div id="cores" role="img" aria-label="Cores"><i></i><i></i><i></i><i></i><i></i></div>
  <div id="powers"><div class="power" data-p="magnet">Magnet</div><div class="power gold" data-p="overdrive">Overdrive</div><div class="power" data-p="doubleJump">Double jump</div></div>
  <div id="score">0</div><div id="combo"></div><div id="dist"></div>
  <div id="boss">The Anvil<div><s></s><s></s><s></s></div></div>
  <div id="reticle"><svg viewBox="-36 -36 72 72" aria-hidden="true"><path class="dark" d="M-25-6-6-25M25-6 6-25"/><path class="tick" d="M-24-7-7-24M24-7 7-24"/><path class="dot" d="M0-6 6 0 0 6-6 0Z"/></svg></div>
  <div id="stickL" class="stick"><svg viewBox="-80 -80 160 160" aria-hidden="true"><circle class="well" r="62"/><circle class="ring" r="66"/><path class="cue" d="M-46-11-57 0-46 11M46-11 57 0 46 11"/><path class="cue up" d="M-11-45 0-56 11-45"/></svg><i><svg viewBox="-36 -36 72 72" aria-hidden="true"><circle class="cap" r="31"/><g class="mark"><circle r="17"/><path d="M-17 0H-5M5 0H17M0 5V17"/><circle class="hub" r="4.500"/></g></svg></i></div>
  <div id="stickR" class="stick"><svg viewBox="-80 -80 160 160" aria-hidden="true"><circle class="well" r="62"/><circle class="ring" r="66"/><path class="cue" d="M-52 0H-43M52 0H43M0-52V-43M0 52V43"/></svg><i><svg viewBox="-36 -36 72 72" aria-hidden="true"><circle class="cap" r="31"/><g class="mark"><circle r="12"/><path d="M-21 0H-7M7 0H21M0-21V-7M0 7V21"/><circle class="hub" r="2.500"/></g></svg></i></div>
  <button id="shield" class="act"><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 2 25 6V14C25 20 20 24 14 27 8 24 3 20 3 14V6Z"/></svg><b>Shield</b><kbd>Shift</kbd></button>
  <button id="harpoon" class="act"><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M26 2 24 12 13 21 7 15 16 4ZM10 11 3 13 1 19 7 17ZM17 18 15 25 9 27 11 21Z"/></svg><b>Rocket</b><span id="spears"><u></u><u></u><u></u></span><kbd>E</kbd></button>
  <div id="banner"></div><div id="tip" hidden></div><div id="count" hidden></div><div id="net" hidden></div>
  <div id="hint" class="hint" hidden></div>
  <button id="pause" aria-label="Pause"></button>
</div>`;

interface Lesson { id: 'steer' | 'jump' | 'aim' | 'shield' | 'harpoon'; css: string; at: (seat: Seat) => [number, number]; touch: string; keys: string }
const LESSONS: readonly Lesson[] = [
  { id: 'steer', css: 'over', at: () => [-3, 0], touch: 'Slide to steer', keys: 'Hold A or D to steer' },
  { id: 'jump', css: 'over up', at: () => [-3, 0], touch: 'Flick up to jump', keys: 'W or Space jumps' },
  { id: 'aim', css: 'over drag', at: () => [-4, 0], touch: 'Hold to fire, slide to aim', keys: 'Hold the mouse to fire' },
  { id: 'shield', css: 'press', at: () => [-1, 0], touch: 'Shield smashes crates and Skitters', keys: 'Shift: shield smashes crates and Skitters' },
  { id: 'harpoon', css: 'press', at: () => [-2, 0], touch: 'Rocket. Five cores buy another', keys: 'Right click or E: rocket' },
];
/** Shown once each, the first time one comes near. */
const TIPS: Partial<Record<EnemyKind | ObstacleKind, string>> = {
  mite: '<b>Mites</b>: shoot them, or drive straight over them', spitter: '<b>Spitter</b>: it fires when it splits open', lobber: '<b>Lobber</b>: throws burning rocks. Clear the ring',
  scuttler: '<b>Skitter</b>: low enough to jump', roller: '<b>Grinder</b>: too tall to jump, and shields won\'t stop it. Steer round',
  hauler: '<b>Bulwark</b>: half the road wide. Find the gap', tall: 'Hazard stripes: go round', low: 'Pale top line: jump it', crate: 'Stencilled crates: dodge, or shield through',
};

export class Hud {
  private last: Record<string, string | number | boolean> = {}; private pt = { x: 0, y: 0 }; private pops: { e: HTMLElement; t: number; x: number; y: number }[] = []; private popN = 0;
  private lessons: Lesson[] = []; private lesson: Lesson | null = null; private lessonT = 0; private tipT = 0; private used = new Set<string>(); private hurtT = 0; private n: Record<string, HTMLElement> = {}; private spears: HTMLElement[]; private lamps: HTMLElement[]; private powers: HTMLElement[]; private bar: HTMLElement; private lost: HTMLElement; private arcs: { e: HTMLElement; t: number; a: number }[]; private cores: HTMLElement[]; private seat: Seat = 'both';

  constructor(private stage: Stage, private input: Input) {
    for (const k of ['hud', 'hull', 'score', 'combo', 'dist', 'boss', 'reticle', 'stickL', 'stickR', 'shield', 'harpoon', 'banner', 'tip', 'count', 'net', 'hint', 'hurt', 'low']) this.n[k] = el(k);
    const all = <T extends Element>(q: string) => [...document.querySelectorAll<T>(q)];
    this.spears = all('#spears u'); this.lamps = all('#boss s'); this.powers = all('.power'); this.bar = all<HTMLElement>('#hull .full')[0]!; this.lost = all<HTMLElement>('#hull .lost')[0]!; this.arcs = all<HTMLElement>('#from i').map((e) => ({ e, t: 0, a: 0 })); this.cores = all('#cores i');
    for (let i = 0; i < 8; i++) { const e = document.createElement('div'); e.className = 'pts'; this.n.hud!.append(e); this.pops.push({ e, t: 9, x: 0, y: 0 }); }
    input.onUse = (w) => { this.used.add(w); };
  }
  /** Run `fn` only when `v` changed: the DOM is touched as little as possible. */
  private set(k: string, v: string | number | boolean, fn: () => void) { if (this.last[k] !== v) { this.last[k] = v; fn(); } }

  private put = this.set.bind(this);

  begin(seat: Seat) {
    this.seat = seat; const h = this.n.hud!; h.className = `seat-${seat}`; this.last = {}; this.shown = this.trail = 1; this.held = 0; this.next = ''; this.bannerT = 0; this.hurtT = this.pulse = 0; this.n.hurt!.style.opacity = '0'; for (const a of this.arcs) { a.t = 0; a.e.style.opacity = '0'; } this.used.clear(); this.lesson = null; this.n.hint!.hidden = true; this.tip(''); this.n.banner!.classList.remove('show'); for (const p of this.pops) { p.t = 9; p.e.style.opacity = '0'; }
    const mine = (l: Lesson) => seat === 'both' || (seat === 'driver') === (l.id === 'steer' || l.id === 'jump' || l.id === 'shield');
    this.lessons = LESSONS.filter((l) => mine(l) && !saved.seen.includes(`do-${l.id}`));
  }

  events(list: readonly GameEvent[], v: GameView) {
    for (const e of list) {
      if (e.type === 'quakeWarn') { if (firstTime('chasm')) { this.tip('<b>Ground\'s splitting</b>: jump!'); this.tipT = 3; } }
      else if (e.type === 'rocketLaunch') { if (firstTime('rocket')) { this.tip(this.seat === 'gunner' ? '<b>Rocket</b>: shoot it down' : '<b>Rocket</b>: clear the red ring, or shoot it down'); this.tipT = 3.4; } }
      else if (e.type === 'rocketDown') { this.stage.toScreen(e.x, e.y + 1, e.z, this.pt); this.pop('Shot down!', this.pt.x, this.pt.y); }
      else if (e.type === 'lavaHit') this.calmTip();
      else if (e.type === 'chasmClear') { this.calmTip(); this.pop('Cleared!', innerWidth * 0.5, innerHeight * 0.42); }
      else if (e.type === 'hookOn') { this.banner(WORLD.sky, this.seat === 'gunner' ? 'Keep them off the ropes' : this.input.device === 'keys' ? 'A and D swing, W hoists' : 'Swing left and right. Flick up to hoist'); this.flew = true; }
      else if (e.type === 'heliDown') this.banner('We\'re hit', 'Hold on');
      else if (e.type === 'waveStart') this.soon(`Swarm ${e.wave}`); else if (e.type === 'waveClear') this.soon('Clear');
      else if (e.type === 'kill') { if (e.kind === 'mite') continue; // too many to count one by one
        this.stage.toScreen(e.x, e.y + 1.5, e.z, this.pt); this.pop(`+${e.points}`, this.pt.x, this.pt.y); }
      else if (e.type === 'nearMiss') this.pop('Close!', innerWidth * 0.5 + (v.skiff.x > 0 ? -90 : 90), innerHeight * 0.56);
      else if (e.type === 'hullHit') { const big = e.amount >= 20; if (big) this.hurtT = 1; else if (firstTime('heal')) { this.tip('Dodge fire for 4 seconds and your health refills'); this.tipT = 3.6; } this.flash(big); }
      else if (e.type === 'bossSpawn') this.banner('The Anvil', 'Shoot out its three emitters');
      else if (e.type === 'worldChange') { if ((v.worldBlend > 0 ? v.nextWorld : v.world) !== 'sky' || !this.flew) this.banner(WORLD[v.worldBlend > 0 ? v.nextWorld : v.world]); this.flew = false; }
      else if (e.type === 'harpoonReady') this.pop('Rocket loaded', innerWidth * 0.5, innerHeight * 0.3);
      else if (e.type === 'pickup' && e.kind !== 'core') this.pop({ magnet: 'Core magnet', overdrive: 'Overdrive', doubleJump: 'Double jump', shield: 'Shield', repair: 'Patched up' }[e.kind], innerWidth * 0.5, innerHeight * 0.44);
    }
  }
  private pop(text: string, x: number, y: number) { const p = this.pops[this.popN++ % this.pops.length]!; p.e.textContent = text; p.t = 0; p.x = Math.min(innerWidth - 120, Math.max(60, x)); p.y = Math.max(70, y); }
  banner(text: string, sub = '') { const b = this.n.banner!; b.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); } b.classList.remove('show', 'small'); void b.offsetWidth; b.classList.add('show'); this.bannerT = 2.6; }
  /** Swarm calls wait their turn behind a place name, and give way to a tip. */
  private soon(text: string) { this.next = text; }
  private next = ''; private shown = 1; private trail = 1; private held = 0; private pulse = 0; private arcN = 0; private mid = { x: 0, y: 0 };
  /** A crescent beside the truck on the side the shot came from. */
  private flash(big: boolean) { const a = this.arcs[this.arcN++ % this.arcs.length]!; a.a = this.stage.from; a.t = 1; a.e.classList.toggle('big', big); }
  /** Health: the bar itself moves at once, the pale chunk behind it shows what that cost, and then lets go. */
  private health(v: GameView, dt: number) {
    const k = Math.max(0, Math.min(1, v.hull / v.maxHull)), set = this.put; if (k < this.shown - 0.002) this.held = 0.45; this.shown += k < this.shown ? k - this.shown : (k - this.shown) * Math.min(1, dt * 14); if (Math.abs(k - this.shown) < 0.003) this.shown = k;
    if (this.trail < this.shown) this.trail = this.shown; else if ((this.held -= dt) <= 0) this.trail = Math.max(this.shown, this.trail - dt * 0.75);
    const at = (x: number) => `translateX(${((x - 1) * 100).toFixed(1)}%)`; set('bar', Math.round(this.shown * 500), () => { this.bar.style.transform = at(this.shown); }); set('lost', Math.round(this.trail * 500), () => { this.lost.style.transform = at(this.trail); });
    const h = Math.ceil(v.hull); set('hp', h, () => this.n.hull!.setAttribute('aria-valuenow', String(h))); set('tone', k < 0.25 ? 'red' : k < 0.5 ? 'amber' : '', () => { this.n.hull!.dataset.tone = String(this.last.tone); }); set('heal', v.healing, () => this.n.hull!.classList.toggle('heal', v.healing));
    // under 30: the edges close in, in time with the heartbeat
    const deep = v.over ? 0 : Math.min(1, Math.max(0, (0.3 - k) / 0.18)); this.pulse = (this.pulse + dt * (1.15 + deep * 0.5)) % 1; const beat = this.stage.calm ? 0.35 : Math.exp(-this.pulse * 5) + 0.6 * Math.exp(-Math.abs(this.pulse - 0.24) * 9), o = deep * (this.stage.calm ? 0.45 : 0.5 + 0.34 * Math.min(1, beat));
    set('deep', Math.round(o * 40), () => { this.n.low!.style.opacity = o.toFixed(2); });
    this.stage.toScreen(v.skiff.x, 1.1 + v.skiff.y, 0, this.mid); for (const a of this.arcs) { if (a.t <= 0) continue; a.t = Math.max(0, a.t - dt * 1.7); a.e.style.opacity = Math.min(1, a.t * 1.8).toFixed(2); a.e.style.transform = `translate(${this.mid.x.toFixed(0)}px,${this.mid.y.toFixed(0)}px) rotate(${(a.a * 57.3).toFixed(0)}deg)`; }
  }
  private flew = false; private bannerT = 0; private pw = [0, 0, 0];
  /** The split is behind us: stop saying jump. */
  private calmTip() { if (this.tipT > 0 && this.n.tip!.textContent!.startsWith('Ground')) { this.tip(''); this.tipT = 0; } }
  private tip(html: string) { const t = this.n.tip!; t.hidden = !html; if (html) { t.innerHTML = html; this.n.banner!.classList.remove('show'); } }

  frame(v: GameView, st: SessionStatus, dt: number, running: boolean) {
    const n = this.n, s = v.skiff, seat = this.seat, set = this.put;
    set('keys', this.input.device, () => n.hud!.classList.toggle('keys', this.input.device === 'keys'));
    set('done', v.over, () => n.hud!.classList.toggle('done', v.over));
    this.health(v, dt);
    set('cores', v.cores, () => this.cores.forEach((e, i) => e.classList.toggle('on', i < v.cores)));
    set('score', v.score, () => { n.score!.textContent = v.score.toLocaleString('en'); });
    set('combo', v.combo, () => { n.combo!.firstChild?.remove(); n.combo!.prepend(`x${v.combo}`); n.combo!.hidden = v.combo < 2; if (v.combo > 1) n.combo!.animate?.([{ scale: '1.7' }, { scale: '1' }], { duration: 220, easing: 'ease-out' }); });
    if (v.combo > 1) n.combo!.style.setProperty('--k', (v.comboTimer / 4).toFixed(2));
    set('dist', Math.floor(v.distance), () => { n.dist!.textContent = `${Math.floor(v.distance).toLocaleString('en')} m`; });
    // power-ups
    const pw = this.pw; pw[0] = v.power.magnet / 8; pw[1] = v.power.overdrive / 6; pw[2] = v.power.doubleJump / 10;
    for (let i = 0; i < 3; i++) { const on = pw[i]! > 0; set(`p${i}`, on, () => { this.powers[i]!.hidden = !on; }); if (on) this.powers[i]!.style.setProperty('--used', (1 - pw[i]!).toFixed(2)); }
    // boss
    const boss = v.bossActive ? v.enemies.find((e) => e.kind === 'moth') : undefined, hp = boss ? boss.hp / boss.maxHp : 0;
    set('boss', !!boss, () => { n.boss!.hidden = !boss; }); if (boss) set('bosshp', Math.round(hp * 90), () => this.lamps.forEach((e, i) => e.style.setProperty('--f', String(Math.min(1, Math.max(0, hp * 3 - i))))));
    // buttons fill from the left as they come back
    const shieldK = s.shield > 0 ? Math.min(1, s.shield / 2.5) : 1 - Math.min(1, s.shieldCooldown / 8);
    set('sh', Math.round(shieldK * 100), () => { n.shield!.style.setProperty('--k', shieldK.toFixed(2)); });
    set('shc', s.shield > 0 ? 'live' : s.shieldCooldown > 0 ? 'wait' : '', () => { n.shield!.className = `act ${this.last.shc}`; });
    set('hp#', v.harpoons, () => { n.harpoon!.className = `act ${v.harpoons ? '' : 'wait'}`; this.spears.forEach((e, i) => e.classList.toggle('on', i < v.harpoons)); });
    set('hpc', v.cores + v.harpoons * 10, () => { n.harpoon!.style.setProperty('--k', String(v.harpoons >= 3 ? 1 : v.cores / 5)); });
    // reticle follows the thumb at once, not the last sim step
    const own = seat !== 'driver', o = this.input.out; this.stage.reticle(v, own ? o.aimYaw : v.gun.yaw, own ? o.aimPitch : v.gun.pitch, this.pt);
    if (own && v.gun.lockedTarget !== null) { const e = v.enemies.find((q) => q.id === v.gun.lockedTarget); if (e && e.kind !== 'moth') { const x = this.pt.x, y = this.pt.y; this.stage.toScreen(e.x, e.y + this.stage.offset(e.id), e.z, this.pt); this.pt.x = x + (this.pt.x - x) * 0.7; this.pt.y = y + (this.pt.y - y) * 0.7; } }
    n.reticle!.style.transform = `translate(${this.pt.x.toFixed(1)}px,${(this.pt.y - (own ? this.stage.recoil * this.stage.feel.gun : 0)).toFixed(1)}px)`;
    set('ret', (v.gun.lockedTarget !== null ? 'lock' : '') + (v.gun.firing ? ' warm' : ''), () => { n.reticle!.className = String(this.last.ret); });
    this.stick(n.stickL!, this.input.drive, seat !== 'gunner'); this.stick(n.stickR!, this.input.aim, seat !== 'driver');
    // floaters
    for (const p of this.pops) { if (p.t > 0.9) continue; p.t += dt; const k = Math.min(1, p.t / 0.85); p.e.style.opacity = String(1 - k * k * k); p.e.style.transform = `translate(${p.x.toFixed(0)}px,${(p.y - 34 * (1 - (1 - k) * (1 - k))).toFixed(0)}px) translateX(-50%) scale(${(1.35 - Math.min(0.35, p.t * 3)).toFixed(2)})`; }
    if (this.hurtT > 0) { this.hurtT = Math.max(0, this.hurtT - dt * 2.4); n.hurt!.style.opacity = (this.hurtT * 0.8).toFixed(2); }
    // messages
    const cd = st.phase === 'countdown' && !st.intro ? Math.ceil(st.countdown) : 0; set('count', cd, () => { const c = n.count!; c.hidden = cd < 1; c.textContent = String(cd); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); });
    const p = st.partner, msg = st.phase === 'reconnecting' ? 'Lost your partner. Trying to reconnect' : p?.aiCovering && st.phase !== 'over' ? (p.role === 'driver' ? 'Partner gone. Autopilot is driving' : 'Partner gone. Autopilot has the gun') : '';
    set('net', msg, () => { n.net!.hidden = !msg; n.net!.textContent = msg; });
    if (this.next && this.bannerT <= 0.2 && this.tipT <= 0 && !v.over) { this.banner(this.next); this.n.banner!.classList.toggle('small', true); this.next = ''; }
    if (running) this.teach(v, dt); set('alarm', this.stage.alarm > 0.05, () => n.hud!.classList.toggle('alarm', this.stage.alarm > 0.05));
  }

  private stick(e: HTMLElement, s: { on: boolean; x: number; y: number; dx: number; dy: number }, mine: boolean) {
    const touch = this.input.device === 'touch' && mine, k = e.id, show = touch && s.on, idle = touch && !s.on;
    this.set(k, show ? 'on' : idle ? 'rest' : '', () => { e.className = `stick ${this.last[k]}`; });
    if (!touch) return; // at rest the stylesheet parks it; in use it sits wherever the thumb landed
    this.set(`${k}p`, s.on ? `${s.x | 0},${s.y | 0}` : '', () => { e.style.transform = s.on ? `translate(${s.x}px,${s.y}px)` : ''; }); const dx = s.on ? s.dx : 0, dy = s.on ? s.dy : 0; this.set(`${k}d`, `${dx | 0},${dy | 0}`, () => { (e.lastElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`; });
  }

  /** Ghost-thumb lessons, then one-line rules as each thing first turns up. */
  private teach(v: GameView, dt: number) {
    this.bannerT -= dt; const h = this.n.hint!;
    if (this.lesson) {
      this.lessonT += dt;
      if (this.used.has(this.lesson.id) || this.lessonT > 7) { if (this.lessonT > 0.7) { firstTime(`do-${this.lesson.id}`); this.lesson = null; h.hidden = true; this.lessonT = -0.5; } }
    } else if (this.lessons.length && (this.lessonT += dt) > 0) {
      const l = this.lesson = this.lessons.shift()!, keys = this.input.device === 'keys'; this.lessonT = 0; if (this.used.has(l.id)) { firstTime(`do-${l.id}`); this.lesson = null; return; }
      const [at] = l.at(this.seat), r = this.n[['shield', 'harpoon', 'stickL', 'stickR'][-at - 1]!]!.getBoundingClientRect(), x = keys ? innerWidth / 2 : r.left + r.width / 2, y = keys ? innerHeight * 0.4 : at < -2 ? r.top + r.height / 2 + 46 : r.top + 20;
      h.className = `hint ${l.css}`; h.innerHTML = `<span>${keys ? l.keys : l.touch}</span>${keys ? '' : THUMB}`; h.style.left = `${Math.min(innerWidth - 128, Math.max(128, x))}px`; h.style.top = `${y}px`; h.hidden = false;
      // short screens (a browser bar in landscape): drop the thumb rather than cover the score row or the pause button
      const clear = this.n.dist!.getBoundingClientRect().bottom + 8; if (!keys && h.getBoundingClientRect().top < clear) { h.classList.add('flat'); h.style.top = `${Math.max(r.top - 4, clear + h.offsetHeight)}px`; }
    }
    if (this.tipT > 0) { if ((this.tipT -= dt) <= 0) this.tip(''); return; }
    if (this.bannerT > 0) return;
    const drives = this.seat !== 'gunner';
    for (const e of v.enemies) if (e.kind === 'kite' && e.tell > 0 && !saved.seen.includes('kite') && firstTime('kite')) { this.tip(`<b>${isHound(e.id) ? 'Rotor Hound' : 'Shard Skiff'}</b>: steer out of the strip its laser marks`); this.tipT = 3.4; return; }
    for (const e of v.enemies) if ((!v.lift || e.kind === 'spitter' || e.kind === 'lobber') && e.z < 75 && e.z > 14 && TIPS[e.kind] && !saved.seen.includes(e.kind) && firstTime(e.kind)) { this.tip(TIPS[e.kind]!); this.tipT = 3.6; return; }
    if (drives && !v.lift) for (const o of v.obstacles) if (o.kind !== 'chasm' && o.z < 50 && o.z > 14 && !saved.seen.includes(o.kind) && firstTime(o.kind)) { this.tip(TIPS[o.kind]!); this.tipT = 2.4; return; }
  }
}

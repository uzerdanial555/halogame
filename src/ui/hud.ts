import type { EnemyKind, GameEvent, GameView, SessionStatus } from '../contract';
import type { Input, Seat } from '../input';
import type { Stage } from '../render/stage';
import { firstTime, saved } from './store';

const WORLD = { salt: 'Salt Flats', fungal: 'Fungal Canyon', glass: 'Glass Storm', mills: 'Windmill Scrapyard' } as const;
const THUMB = '<svg viewBox="0 0 62 78" aria-hidden="true"><path class="thumb" d="M31 3 49 14 52 40 45 60 47 78H15l2-18-7-20 3-26Z"/></svg>';
/** Stroke length of a button's or reticle's gauge. */
const GAUGE = 233, HEAT = 74;
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const HUD_HTML = `
<div id="pad"></div>
<div id="hud">
  <div id="hurt"></div>
  <div id="hull" role="img" aria-label="Hull"><i></i><i></i><i></i></div>
  <div id="cores" role="img" aria-label="Cores"><i></i><i></i><i></i><i></i><i></i></div>
  <div id="powers"><div class="power" data-p="magnet">Magnet</div><div class="power gold" data-p="overdrive">Overdrive</div><div class="power" data-p="doubleJump">Double jump</div></div>
  <div id="score">0</div><div id="combo"></div><div id="dist"></div>
  <div id="boss">Lantern Moth<div><s></s><s></s><s></s></div></div>
  <div id="reticle"><svg viewBox="-36 -36 72 72" aria-hidden="true"><path class="under" d="M-26 14A29.5 29.5 0 0 0 26 14"/><path class="heat" d="M-26 14A29.5 29.5 0 0 0 26 14" stroke-dasharray="${HEAT}"/><path class="dark" d="M-25-6-6-25M25-6 6-25"/><path class="tick" d="M-24-7-7-24M24-7 7-24"/><path class="dot" d="M0-6 6 0 0 6-6 0Z"/></svg></div>
  <div id="stickL" class="stick"><i></i></div><div id="stickR" class="stick"><i></i></div>
  <button id="shield" class="act" aria-label="Shield"><svg viewBox="0 0 84 84"><path class="face" d="M42 4 76 23V61L42 80 8 61V23Z"/><path class="sweep" d="M42 4 76 23V61L42 80 8 61V23Z" stroke-dasharray="${GAUGE}"/><path class="sign" d="M24 57V36l18-13 18 13v21H51V41l-9-6.500-9 6.500v16Z"/></svg><kbd>Shift</kbd></button>
  <button id="harpoon" class="act" aria-label="Harpoon"><svg viewBox="0 0 84 84"><path class="face" d="M42 4 76 23V61L42 80 8 61V23Z"/><path class="sweep" d="M42 4 76 23V61L42 80 8 61V23Z" stroke-dasharray="${GAUGE}"/><path class="sign" d="M56 18 60 40 53 35 33 57 27 51 47 31 38 24Z"/><g id="spears"><path class="sign" d="M20 63h11l-2 7H18Z"/><path class="sign" d="M35 63h11l-2 7H33Z"/><path class="sign" d="M50 63h11l-2 7H48Z"/></g></svg><kbd>E</kbd></button>
  <div id="banner"></div><div id="tip" hidden></div><div id="count" hidden></div><div id="net" hidden></div>
  <div id="hint" class="hint" hidden></div>
  <button id="pause" aria-label="Pause"></button>
</div>`;

interface Lesson { id: 'lane' | 'jump' | 'aim' | 'shield' | 'harpoon'; css: string; at: (seat: Seat) => [number, number]; touch: string; keys: string }
const LESSONS: readonly Lesson[] = [
  { id: 'lane', css: '', at: (s) => [s === 'driver' ? 0.3 : 0.14, 0.93], touch: 'Flick sideways to change lane', keys: 'A and D change lane' },
  { id: 'jump', css: 'up', at: (s) => [s === 'driver' ? 0.3 : 0.14, 0.93], touch: 'Flick up to jump', keys: 'W or Space jumps' },
  { id: 'aim', css: 'drag', at: (s) => [s === 'gunner' ? 0.5 : 0.86, 0.93], touch: 'Hold to fire, drag to aim', keys: 'Hold the mouse to fire' },
  { id: 'shield', css: 'press', at: () => [-1, 0], touch: 'Shield smashes crates and Scuttlers', keys: 'Shift: shield smashes crates and Scuttlers' },
  { id: 'harpoon', css: 'press', at: () => [-2, 0], touch: 'Harpoon. Five cores buy another', keys: 'Right click or E: harpoon' },
];
/** Shown once each, the first time one comes near. */
const TIPS: Partial<Record<EnemyKind | 'low' | 'tall' | 'crate', string>> = {
  scuttler: '<b>Scuttler</b>: low enough to jump', roller: '<b>Roller</b>: too tall to jump, and shields won\'t stop it. Change lane',
  hauler: '<b>Hauler</b>: takes two lanes. Find the gap', kite: '<b>Kite-Jaw</b>: leave the lane it paints', tall: 'Mast: change lane', low: 'Timber: jump it', crate: 'Crates: dodge, or shield through',
};

export class Hud {
  private last: Record<string, string | number | boolean> = {}; private pt = { x: 0, y: 0 }; private pops: { e: HTMLElement; t: number; x: number; y: number }[] = []; private popN = 0;
  private lessons: Lesson[] = []; private lesson: Lesson | null = null; private lessonT = 0; private tipT = 0; private used = new Set<string>(); private hurtT = 0; private n: Record<string, HTMLElement> = {}; private sweeps: SVGPathElement[]; private heat: SVGPathElement; private spears: SVGPathElement[]; private lamps: HTMLElement[]; private powers: HTMLElement[]; private hull: HTMLElement[]; private cores: HTMLElement[]; private seat: Seat = 'both';

  constructor(private stage: Stage, private input: Input) {
    for (const k of ['hud', 'hull', 'score', 'combo', 'dist', 'boss', 'reticle', 'stickL', 'stickR', 'shield', 'harpoon', 'banner', 'tip', 'count', 'net', 'hint', 'hurt']) this.n[k] = el(k);
    const all = <T extends Element>(q: string) => [...document.querySelectorAll<T>(q)];
    this.sweeps = all('.act .sweep'); this.heat = all<SVGPathElement>('#reticle .heat')[0]!; this.spears = all('#spears path'); this.lamps = all('#boss s'); this.powers = all('.power'); this.hull = all('#hull i'); this.cores = all('#cores i');
    for (let i = 0; i < 8; i++) { const e = document.createElement('div'); e.className = 'pts'; this.n.hud!.append(e); this.pops.push({ e, t: 9, x: 0, y: 0 }); }
    input.onUse = (w) => { this.used.add(w); };
  }
  /** Run `fn` only when `v` changed: the DOM is touched as little as possible. */
  private set(k: string, v: string | number | boolean, fn: () => void) { if (this.last[k] !== v) { this.last[k] = v; fn(); } }

  private put = this.set.bind(this);

  begin(seat: Seat) {
    this.seat = seat; const h = this.n.hud!; h.className = `seat-${seat}`; this.last = {}; this.used.clear(); this.lesson = null; this.n.hint!.hidden = true; this.tip(''); this.n.banner!.classList.remove('show'); for (const p of this.pops) { p.t = 9; p.e.style.opacity = '0'; }
    const mine = (l: Lesson) => seat === 'both' || (seat === 'driver') === (l.id === 'lane' || l.id === 'jump' || l.id === 'shield');
    this.lessons = LESSONS.filter((l) => mine(l) && !saved.seen.includes(`do-${l.id}`));
  }

  events(list: readonly GameEvent[], v: GameView) {
    for (const e of list) {
      if (e.type === 'kill') { this.stage.toScreen(e.x, e.y + 1.5, e.z, this.pt); this.pop(`+${e.points}`, this.pt.x, this.pt.y); }
      else if (e.type === 'nearMiss') this.pop('Close!', innerWidth * 0.5 + (v.skiff.x > 0 ? -90 : 90), innerHeight * 0.56);
      else if (e.type === 'hullHit') this.hurtT = 1;
      else if (e.type === 'bossSpawn') this.banner('Lantern Moth', 'Shoot out its three lanterns');
      else if (e.type === 'worldChange') this.banner(WORLD[v.worldBlend > 0 ? v.nextWorld : v.world]);
      else if (e.type === 'harpoonReady') this.pop('Harpoon ready', innerWidth * 0.5, innerHeight * 0.3);
      else if (e.type === 'pickup' && e.kind !== 'core') this.pop({ magnet: 'Core magnet', overdrive: 'Overdrive', doubleJump: 'Double jump', shield: 'Shield', repair: 'Hull patched' }[e.kind], innerWidth * 0.5, innerHeight * 0.44);
    }
  }
  private pop(text: string, x: number, y: number) { const p = this.pops[this.popN++ % this.pops.length]!; p.e.textContent = text; p.t = 0; p.x = Math.min(innerWidth - 120, Math.max(60, x)); p.y = Math.max(70, y); }
  banner(text: string, sub = '') { const b = this.n.banner!; b.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); } b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); this.bannerT = 2.6; }
  private bannerT = 0; private pw = [0, 0, 0];
  private tip(html: string) { const t = this.n.tip!; t.hidden = !html; if (html) t.innerHTML = html; }

  frame(v: GameView, st: SessionStatus, dt: number, running: boolean) {
    const n = this.n, s = v.skiff, seat = this.seat, set = this.put;
    set('keys', this.input.device, () => n.hud!.classList.toggle('keys', this.input.device === 'keys'));
    set('done', v.over, () => n.hud!.classList.toggle('done', v.over));
    set('hull', v.hull, () => { this.hull.forEach((e, i) => e.classList.toggle('gone', i >= v.hull)); n.hull!.classList.toggle('last', v.hull === 1); });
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
    set('boss', !!boss, () => { n.boss!.hidden = !boss; }); if (boss) set('hp', Math.round(hp * 90), () => this.lamps.forEach((e, i) => e.style.setProperty('--f', String(Math.min(1, Math.max(0, hp * 3 - i))))));
    // buttons: the rim is the timer
    const shieldK = s.shield > 0 ? Math.min(1, s.shield / 2.5) : 1 - Math.min(1, s.shieldCooldown / 8);
    set('sh', Math.round(shieldK * 100), () => { this.sweeps[0]!.style.strokeDashoffset = String(GAUGE * (1 - shieldK)); });
    set('shc', s.shield > 0 ? 'live' : s.shieldCooldown > 0 ? 'wait' : '', () => { n.shield!.className = `act ${this.last.shc}`; });
    set('hp#', v.harpoons, () => { n.harpoon!.className = `act ${v.harpoons ? '' : 'wait'}`; this.spears.forEach((e, i) => { e.style.opacity = i < v.harpoons ? '1' : '.25'; }); });
    set('hpc', v.cores + v.harpoons * 10, () => { this.sweeps[1]!.style.strokeDashoffset = String(GAUGE * (1 - (v.harpoons >= 3 ? 1 : v.cores / 5))); });
    // reticle follows the thumb at once, not the last sim step
    const own = seat !== 'driver', o = this.input.out; this.stage.reticle(v, own ? o.aimYaw : v.gun.yaw, own ? o.aimPitch : v.gun.pitch, this.pt);
    if (own && v.gun.lockedTarget !== null) { const e = v.enemies.find((q) => q.id === v.gun.lockedTarget); if (e && e.kind !== 'moth') { const x = this.pt.x, y = this.pt.y; this.stage.toScreen(e.x, e.y, e.z, this.pt); this.pt.x = x + (this.pt.x - x) * 0.7; this.pt.y = y + (this.pt.y - y) * 0.7; } }
    n.reticle!.style.transform = `translate(${this.pt.x.toFixed(1)}px,${this.pt.y.toFixed(1)}px)`;
    set('ret', (v.gun.locked ? 'hot' : v.gun.lockedTarget !== null ? 'lock' : '') + (v.gun.heat > 0.02 ? ' warm' : ''), () => { n.reticle!.className = String(this.last.ret); });
    set('heat', Math.round(v.gun.heat * 60), () => { this.heat.style.strokeDashoffset = String(HEAT * (1 - v.gun.heat)); });
    this.stick(n.stickL!, this.input.drive, seat !== 'gunner', 0.115); this.stick(n.stickR!, this.input.aim, seat !== 'driver', 0.885);
    // floaters
    for (const p of this.pops) { if (p.t > 0.9) continue; p.t += dt; const k = Math.min(1, p.t / 0.85); p.e.style.opacity = String(1 - k * k * k); p.e.style.transform = `translate(${p.x.toFixed(0)}px,${(p.y - 34 * (1 - (1 - k) * (1 - k))).toFixed(0)}px) translateX(-50%) scale(${(1.35 - Math.min(0.35, p.t * 3)).toFixed(2)})`; }
    if (this.hurtT > 0) { this.hurtT = Math.max(0, this.hurtT - dt * 2.4); n.hurt!.style.opacity = (this.hurtT * 0.8).toFixed(2); }
    // messages
    set('count', st.phase === 'countdown' ? st.countdown : 0, () => { const c = n.count!; c.hidden = st.phase !== 'countdown' || st.countdown < 1; c.textContent = String(st.countdown); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); });
    const p = st.partner, msg = st.phase === 'reconnecting' ? 'Lost your partner. Trying to reconnect' : p?.aiCovering && st.phase !== 'over' ? (p.role === 'driver' ? 'Partner gone. Autopilot is driving' : 'Partner gone. Autopilot has the gun') : '';
    set('net', msg, () => { n.net!.hidden = !msg; n.net!.textContent = msg; });
    if (running) this.teach(v, dt);
  }

  private stick(e: HTMLElement, s: { on: boolean; x: number; y: number; dx: number; dy: number }, mine: boolean, rest: number) {
    const touch = this.input.device === 'touch' && mine, k = e.id, show = touch && s.on, idle = touch && !s.on && this.seat === 'both' && !this.lesson;
    this.set(k, show ? 'on' : idle ? 'rest' : '', () => { e.className = `stick ${this.last[k]}`; });
    if (!touch) return; const x = s.on ? s.x : innerWidth * rest, y = s.on ? s.y : innerHeight - 74;
    this.set(`${k}p`, `${x | 0},${y | 0}`, () => { e.style.transform = `translate(${x}px,${y}px)`; }); const dx = s.on ? s.dx : 0, dy = s.on ? s.dy : 0; this.set(`${k}d`, `${dx | 0},${dy | 0}`, () => { (e.firstElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`; });
  }

  /** Ghost-thumb lessons, then one-line rules as each thing first turns up. */
  private teach(v: GameView, dt: number) {
    this.bannerT -= dt; const h = this.n.hint!;
    if (this.lesson) {
      this.lessonT += dt;
      if (this.used.has(this.lesson.id) || this.lessonT > 7) { if (this.lessonT > 0.7) { firstTime(`do-${this.lesson.id}`); this.lesson = null; h.hidden = true; this.lessonT = -0.5; } }
    } else if (this.lessons.length && (this.lessonT += dt) > 0) {
      const l = this.lesson = this.lessons.shift()!, keys = this.input.device === 'keys'; this.lessonT = 0; if (this.used.has(l.id)) { firstTime(`do-${l.id}`); this.lesson = null; return; }
      let [x, y] = l.at(this.seat); if (x < 0) { const r = this.n[x === -1 ? 'shield' : 'harpoon']!.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + 20; } else { x *= innerWidth; y *= innerHeight; }
      h.className = `hint ${l.css}`; h.innerHTML = `<span>${keys ? l.keys : l.touch}</span>${keys ? '' : THUMB}`; h.style.left = `${Math.min(innerWidth - 128, Math.max(128, x))}px`; h.style.top = `${y}px`; h.hidden = false;
    }
    if (this.tipT > 0) { if ((this.tipT -= dt) <= 0) this.tip(''); return; }
    if (this.bannerT > 0) return;
    const drives = this.seat !== 'gunner';
    for (const e of v.enemies) if (e.z < 75 && e.z > 14 && TIPS[e.kind] && !saved.seen.includes(e.kind) && firstTime(e.kind)) { this.tip(TIPS[e.kind]!); this.tipT = 3.6; return; }
    if (drives) for (const o of v.obstacles) if (o.z < 50 && o.z > 14 && !saved.seen.includes(o.kind) && firstTime(o.kind)) { this.tip(TIPS[o.kind]!); this.tipT = 2.4; return; }
  }
}

/** One class for solo and co-op. Solo is a session with no transport that owns both roles. */
import { INTRO_SECONDS, type GameEvent, type GameView, type LocalInput, type Role, type Session, type SessionPhase, type SessionStatus } from '../contract';
import { PROTOCOL, type Body, type Msg } from '../net/protocol';
import type { Transport } from '../net/transport';
import { botDrive, botGun, emptyInput } from '../sim/bot';
import { DT, HZ, X_MAX } from '../sim/constants';
import { hash } from '../sim/rng';
import { applyMsg, createSim, moveDriver, refresh, scoreOf, step, type Authority, type Driver, type SimState } from '../sim/sim';
import { restoreSnapshot, takeSnapshot } from '../sim/snapshot';
import { createView, updateView } from '../sim/view';

const SILENT = 3;
const GONE = 15;
const RESEND = 0.45;
const DRIVE_KEYS = ['x', 'vx', 'steer', 'y', 'vy', 'jumpT', 'jumpBase', 'jumpBuf', 'doubled',
  'shield', 'cooldown', 'mercy', 'hull', 'near', 'magnet', 'overdrive', 'doubleJump', 'calm', 'budget'] as const;
/** Fastest the drawn partner truck closes a prediction error, in metres per step. */
const EASE_STEP = 0.2;
/** Facts are bundled so that the message rate does not grow with the number of enemies. */
const BUNDLE = 0.1;

export interface SessionConfig {
  seed: number;
  code: string | null;
  transport: Transport | null;
  /** true for the peer that created the room */
  host: boolean;
  id: string;
}

export class GameSession implements Session {
  readonly view: GameView = createView();
  readonly status: SessionStatus;
  sim: SimState;

  private t: Transport | null;
  private id: string;
  private creator: boolean;
  private host: boolean;
  private peer: string | null = null;
  private formerPeer: string | null = null;
  private game = 0;
  private seed: number;
  private acc = 0;
  private clock = 0;
  private lastHeard = 0;
  private countdown = 0;
  private skipMine = false;
  private skipTheirs = false;
  private resumePhase: SessionPhase = 'playing';
  private nudge = 0;
  private listeners = new Set<(s: SessionStatus) => void>();
  private seq = 1;
  private nextBundle = 0;
  private pending = new Map<number, { msg: Msg; at: number }>();
  private seen = new Set<string>();
  private timers = { drive: 0, aim: 0, state: 0, ping: 0, hello: 0 };
  private lastDriveSig = -1;
  private lastDriveTick = 0;
  /** Gunner's phone: how far the drawn truck still is from the predicted one. */
  private ease = 0;
  private edges = emptyInput();
  private ai = emptyInput();
  private bufA: GameEvent[] = [];
  private bufB: GameEvent[] = [];
  private authority: Authority = { driver: true, gunner: true };
  private cleanup: (() => void)[] = [];

  constructor(cfg: SessionConfig) {
    this.t = cfg.transport;
    this.id = cfg.id;
    this.creator = this.host = cfg.host;
    this.seed = cfg.seed >>> 0;
    const solo = !cfg.transport;
    this.sim = createSim(this.seed, { solo });
    this.status = {
      phase: solo ? 'countdown' : 'lobby', mode: solo ? 'solo' : 'coop', code: cfg.code,
      myRole: solo ? 'both' : cfg.host ? 'driver' : 'gunner', partner: null,
      ready: false, countdown: solo ? INTRO_SECONDS : 0, intro: solo, pingMs: null, error: null,
    };
    this.countdown = this.status.countdown;
    updateView(this.sim, this.view);
    this.t?.onMessage((m) => this.receive(m));
    this.watchPage();
  }

  // ------------------------------------------------------------ public API

  update(dt: number, input: LocalInput): void {
    if (this.status.phase === 'closed') return;
    const real = Math.max(0, Math.min(1, dt));
    this.clock += real;
    if (this.t) this.netTick();

    const e = this.edges;
    e.steer = input.steer;
    e.jump ||= input.jump; e.shield ||= input.shield; e.harpoon ||= input.harpoon;
    e.aimYaw = input.aimYaw; e.aimPitch = input.aimPitch; e.firing = input.firing;

    const phase = this.status.phase;
    if (phase === 'countdown') {
      this.countdown -= real;
      const shown = Math.max(0, Math.ceil(this.countdown - 1e-6));
      const announced = Math.max(0, Math.ceil(this.status.countdown - 1e-6));
      if (this.countdown <= 1e-6) {
        this.status.phase = 'playing'; this.status.countdown = 0; this.status.intro = false; this.acc = 0; this.emit();
      }
      else {
        // The airdrop is drawn from this number, so during it the value is continuous.
        this.status.countdown = this.status.intro ? this.countdown : shown;
        if (shown !== announced) this.emit();
      }
      this.clearEdges();
    } else if (phase === 'playing') {
      this.acc = Math.min(this.acc + Math.min(real, 0.25), 0.25);
      let steps = Math.floor((this.acc + 1e-9) / DT);
      this.acc -= steps * DT;
      if (this.nudge >= 1) { steps++; this.nudge--; }
      else if (this.nudge <= -1 && steps > 0) { steps--; this.nudge++; }
      for (let i = 0; i < steps; i++) { this.fixedStep(); this.clearEdges(); }
    } else this.clearEdges();
    this.flush();
    updateView(this.sim, this.view);
    if (this.ease) this.view.skiff.x = Math.max(-X_MAX, Math.min(X_MAX, this.view.skiff.x + this.ease));
  }

  drainEvents(): readonly GameEvent[] {
    const out = this.sim.events;
    const next = out === this.bufA ? this.bufB : this.bufA;
    next.length = 0;
    this.sim.events = next;
    return out;
  }

  setRole(role: Role): void {
    if (!this.t || this.status.phase !== 'lobby' || this.status.myRole === role) return;
    this.applyRole(role);
    this.reliable({ t: 'role', role: other(role) });
    this.emit();
  }

  setReady(ready: boolean): void {
    if (!this.t || this.status.phase !== 'lobby') return;
    this.status.ready = ready;
    this.reliable({ t: 'ready', ready });
    this.emit();
    this.maybeStart();
  }

  pause(): void {
    const p = this.status.phase;
    if (p !== 'playing' && p !== 'countdown') return;
    this.status.phase = 'paused';
    this.status.intro = false;
    if (this.t) this.reliable({ t: 'pause' });
    this.emit();
  }

  /** Alone, cuts to the last second. With a partner, only once you have both asked. */
  skipIntro(): void {
    if (!this.status.intro) return;
    if (!this.t || !this.peer) return this.cut(1);
    if (this.skipMine) return;
    this.skipMine = true;
    if (this.host) this.maybeCut(); else this.reliable({ t: 'skip' });
  }

  resume(): void {
    if (this.status.phase !== 'paused') return;
    this.startCountdown();
    if (this.t) this.reliable({ t: 'resume' });
  }

  rematch(swapRoles = false): void {
    if (this.status.phase !== 'over') return;
    const seed = hash(this.seed, this.game + 1);
    let role = this.status.myRole;
    if (swapRoles && role !== 'both') role = other(role);
    this.newGame(this.game + 1, seed);
    if (role !== 'both') this.applyRole(role);
    if (this.t && role !== 'both') this.reliable({ t: 'rematch', game: this.game, seed, role: other(role) });
    this.startCountdown();
  }

  leave(): void {
    if (this.status.phase === 'closed') return;
    if (this.t && this.peer) this.send({ t: 'bye' });
    this.close(null);
  }

  onStatus(cb: (s: SessionStatus) => void): () => void {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  /** Guest side: announce ourselves until the host answers. */
  hello(): void { this.send({ t: 'hello', v: PROTOCOL }); this.timers.hello = this.clock + 0.5; }
  get joined(): boolean { return this.peer !== null; }

  close(error: SessionStatus['error']): void {
    this.status.error = error;
    this.status.phase = 'closed';
    this.status.intro = false;
    this.t?.close();
    for (const f of this.cleanup) f();
    this.emit();
  }

  private emit(): void {
    for (const f of this.listeners) f(this.status);
  }

  // ------------------------------------------------------------ simulation

  private fixedStep(): void {
    const s = this.sim, role = this.status.myRole, a = this.authority;
    const covering = !this.t || !!this.status.partner?.aiCovering || !this.status.partner;
    a.driver = covering || role === 'driver';
    a.gunner = covering || role === 'gunner';
    let drive: LocalInput = this.edges, gun: LocalInput = this.edges;
    if (role === 'gunner' && a.driver) { botDrive(s, this.ai); drive = this.ai; }
    if (role === 'driver' && a.gunner) { botGun(s, this.ai); gun = this.ai; }
    if (!a.driver) {
      // Do not keep steering on news that has gone stale.
      if (s.tick - this.lastDriveTick > HZ / 2) s.driver.steer = 0;
    }
    this.ease = Math.abs(this.ease) < 0.01 || a.driver
      ? 0 : this.ease - Math.max(-EASE_STEP, Math.min(EASE_STEP, this.ease * 0.18));
    step(s, drive, gun, a);
    if (s.over && a.driver) this.finish(true);
  }

  private clearEdges(): void {
    const e = this.edges;
    e.jump = e.shield = e.harpoon = false;
  }

  private finish(announce: boolean): void {
    if (this.status.phase === 'over') return;
    this.flush(true);
    this.status.phase = 'over';
    if (announce && this.t) {
      this.reliable({ t: 'over', score: scoreOf(this.sim), bonus: this.sim.bonus, kills: this.sim.kills, tick: this.sim.tick });
    }
    this.emit();
  }

  private newGame(game: number, seed: number): void {
    this.game = game; this.seed = seed;
    const events = this.sim.events;
    this.sim = createSim(seed, { solo: !this.t });
    events.length = 0;
    this.sim.events = events;
    this.lastDriveTick = 0; this.lastDriveSig = -1; this.nextBundle = 0; this.nudge = 0; this.acc = 0; this.ease = 0;
    this.pending.clear();
    this.status.intro = false;
  }

  /** The short countdown used by rematch, resume and rejoin. */
  private startCountdown(): void {
    this.status.phase = 'countdown';
    this.status.intro = false;
    this.countdown = 3;
    this.status.countdown = 3;
    this.emit();
  }

  /** The airdrop before a fresh game. `late` is how long ago the other phone began it. */
  private startIntro(late: number): void {
    this.skipMine = this.skipTheirs = false;
    this.status.phase = 'countdown';
    this.status.intro = true;
    this.countdown = INTRO_SECONDS - late;
    this.status.countdown = this.countdown;
    this.emit();
  }

  private cut(left: number): void {
    if (!this.status.intro || this.countdown <= left) return;
    this.countdown = this.status.countdown = left;
    this.emit();
  }

  private oneWay(): number { return (this.status.pingMs ?? 0) / 2000; }

  /** Host: once both have asked, give the message time to arrive so both land together. */
  private maybeCut(): void {
    if (!this.status.intro || !this.skipMine || !this.skipTheirs || this.countdown <= 1) return;
    this.reliable({ t: 'cut', left: 1 });
    this.cut(1 + this.oneWay());
  }

  private applyRole(role: Role): void {
    this.status.myRole = role;
    if (this.status.partner) this.status.partner.role = other(role);
  }

  private maybeStart(): void {
    const p = this.status.partner;
    if (!this.host || this.status.phase !== 'lobby' || !this.status.ready || !p?.ready || !p.connected) return;
    const role = this.status.myRole as Role;
    this.newGame(this.game + 1, this.seed);
    this.reliable({ t: 'start', game: this.game, seed: this.seed, hostRole: role });
    this.startIntro(0);
  }

  // ------------------------------------------------------------ network

  private send(body: Body, to = this.peer): void {
    this.t?.send({ ...body, from: this.id, g: this.game, to: to ?? undefined });
  }

  private reliable(body: Body): void {
    if (!this.t || !this.peer) return;
    const seq = this.seq++;
    const msg: Msg = { ...body, from: this.id, g: this.game, to: this.peer, seq };
    this.pending.set(seq, { msg, at: this.clock });
    this.t.send(msg);
  }

  /** Forward the sim's discrete facts: at once after a quiet moment, else bundled. */
  private flush(now = false): void {
    const out = this.sim.out;
    if (!out.length) return;
    if (this.t && this.status.partner?.connected) {
      if (!now && this.clock < this.nextBundle) return;
      this.nextBundle = this.clock + BUNDLE;
      this.reliable({ t: 'ev', evs: out.slice() });
    }
    out.length = 0;
  }

  private netTick(): void {
    const now = this.clock, st = this.status;
    if (!this.peer) {
      // A new guest knocks until answered; so does a guest who lost the creator and may be back.
      if ((!this.host || (!this.creator && this.formerPeer)) && now >= this.timers.hello) this.hello();
      return;
    }
    for (const p of this.pending.values()) {
      if (now - p.at >= RESEND) { p.at = now; this.t!.send(p.msg); }
    }
    if (now >= this.timers.ping) { this.timers.ping = now + 0.5; this.send({ t: 'ping', at: now }); }

    const quiet = now - this.lastHeard;
    if (quiet > GONE) this.dropPartner();
    else if (quiet > SILENT && st.phase !== 'reconnecting') {
      this.resumePhase = st.phase;
      st.phase = 'reconnecting';
      st.intro = false;
      if (st.partner) st.partner.connected = false;
      this.emit();
    }

    if (st.phase !== 'playing' && st.phase !== 'countdown') return;
    const s = this.sim, role = st.myRole;
    if (role === 'driver') {
      const d = s.driver;
      // A number, not a string: this runs every frame.
      const sig = (Math.round(d.steer * 2) + 2) * 4 + (d.jumpT === 0 ? 2 : 0) + (d.shield > 0 ? 1 : 0);
      if (now >= this.timers.drive || sig !== this.lastDriveSig) {
        this.timers.drive = now + 0.1; this.lastDriveSig = sig;
        this.send({ t: 'drive', tick: s.tick, d: DRIVE_KEYS.map((k) => +d[k]), bonus: s.bonus, combo: s.combo, comboT: s.comboT, kills: s.kills });
      }
    } else if (role === 'gunner' && now >= this.timers.aim) {
      this.timers.aim = now + 0.1;
      const g = s.gun, dmg: number[] = [];
      for (const e of s.enemies) if (e.hp < e.maxHp) dmg.push(e.id, e.maxHp - e.hp);
      for (const r of s.rockets) { const n = s.damage.get(r.id); if (n) dmg.push(r.id, n); }
      this.send({ t: 'aim', yaw: g.yaw, pitch: g.pitch, firing: g.firing, heat: g.heat, cores: g.cores, harpoons: g.harpoons, dmg });
    }
    if (this.host && now >= this.timers.state) {
      this.timers.state = now + 1;
      this.send({ t: 'state', tick: s.tick, playing: st.phase === 'playing' });
    }
  }

  private dropPartner(): void {
    const st = this.status;
    this.formerPeer = this.peer;
    this.peer = null;
    this.host = true;
    this.pending.clear();
    const silent = st.phase === 'reconnecting';
    const was = silent ? this.resumePhase : st.phase;
    if (was === 'lobby') {
      st.partner = null;
      st.phase = 'lobby';
    } else {
      st.partner = { role: other(st.myRole as Role), ready: false, connected: false, aiCovering: true };
      st.phase = was;
      // Silence ends any airdrop; a goodbye lets it play on, skipped if we had asked.
      if (silent && was === 'countdown') this.startCountdown();
      else if (this.skipMine) this.cut(1);
    }
    st.pingMs = null;
    this.emit();
  }

  private adopt(id: string): void {
    this.peer = id;
    this.formerPeer = null;
    this.lastHeard = this.clock;
    this.pending.clear();
  }

  /** Host side: seat a newcomer (or a returning partner) and hand them the game. */
  private seat(id: string): void {
    const st = this.status;
    const role = other(st.myRole as Role);
    this.adopt(id);
    this.sim.out.length = 0;
    const phase = st.phase === 'reconnecting' ? this.resumePhase : st.phase;
    const inGame = phase !== 'lobby';
    st.partner = { role, ready: false, connected: true, aiCovering: false };
    const stage = phase === 'countdown' ? 'playing' : phase as 'lobby' | 'playing' | 'paused' | 'over';
    this.reliable({
      t: 'welcome', role, ready: false, partnerReady: st.ready, game: this.game, seed: this.seed,
      phase: stage, snap: inGame ? takeSnapshot(this.sim) : null,
    });
    if (stage === 'playing') this.startCountdown();
    else { st.phase = phase; this.emit(); }
  }

  private receive(m: Msg): void {
    if (this.status.phase === 'closed' || (m.to && m.to !== this.id)) return;

    if (m.t === 'hello') {
      if (!this.host) return;
      if (m.v !== PROTOCOL) return this.send({ t: 'reject', reason: 'version-mismatch' }, m.from);
      if (m.from === this.peer) return;
      // A seat is free if empty, or if its holder has stopped talking (a reload, say).
      if (this.peer && this.clock - this.lastHeard < 1.5) return this.send({ t: 'reject', reason: 'room-full' }, m.from);
      return this.seat(m.from);
    }
    if (m.t === 'reject') { if (!this.peer && !this.formerPeer) this.close(m.reason); return; }
    if (m.t === 'welcome') {
      if (m.from !== this.peer) {
        if (this.peer && m.from !== this.formerPeer) return;
        if (!this.peer && this.creator && m.from === this.formerPeer) return;
        this.adopt(m.from);
      }
      this.host = false;
    } else if (m.from !== this.peer) {
      // The room's creator re-seats a partner who was written off but is still there.
      if (!this.peer && this.creator && m.from === this.formerPeer && m.t !== 'bye') this.seat(m.from);
      return;
    }

    this.lastHeard = this.clock;
    const st = this.status;
    if (st.phase === 'reconnecting') {
      if (st.partner) st.partner.connected = true;
      st.phase = this.resumePhase;
      if (st.phase === 'playing' || st.phase === 'countdown') this.startCountdown(); else this.emit();
    }
    if (m.seq !== undefined) {
      this.send({ t: 'ack', n: m.seq });
      const key = `${m.from}:${m.seq}`;
      if (this.seen.has(key)) return;
      this.seen.add(key);
    }
    this.handle(m);
  }

  private handle(m: Msg): void {
    const st = this.status, p = st.partner, s = this.sim;
    const stale = m.g !== this.game;
    switch (m.t) {
      case 'ack': this.pending.delete(m.n); break;
      case 'ping': this.send({ t: 'pong', at: m.at }); break;
      case 'pong': st.pingMs = Math.round((this.clock - m.at) * 1000); break;
      case 'welcome': {
        this.game = m.game; this.seed = m.seed;
        if (m.snap) {
          const events = s.events;
          this.sim = restoreSnapshot(m.snap);
          this.sim.events = events;
          this.lastDriveTick = 0;
        }
        st.partner = { role: other(m.role), ready: m.partnerReady, connected: true, aiCovering: false };
        st.myRole = m.role;
        st.ready = m.ready;
        if (m.phase === 'playing') this.startCountdown();
        else { st.phase = m.phase; this.emit(); }
        break;
      }
      case 'ready': if (p) { p.ready = m.ready; this.emit(); this.maybeStart(); } break;
      case 'role':
        if (st.phase === 'lobby') { this.applyRole(m.role); this.emit(); }
        break;
      case 'start':
        this.newGame(m.game, m.seed);
        this.applyRole(other(m.hostRole));
        this.startIntro(this.oneWay());
        if (typeof document !== 'undefined' && document.hidden) this.pause();
        break;
      case 'rematch':
        // If both ask at once, the host's choice of roles wins.
        if (m.game < this.game || (m.game === this.game && this.host)) break;
        this.newGame(m.game, m.seed);
        this.applyRole(m.role);
        this.startCountdown();
        break;
      case 'skip':
        if (!stale) { this.skipTheirs = true; this.maybeCut(); }
        break;
      case 'cut': if (!stale) this.cut(m.left); break;
      case 'pause':
        if (!stale && (st.phase === 'playing' || st.phase === 'countdown')) { st.phase = 'paused'; st.intro = false; this.emit(); }
        break;
      case 'resume': if (!stale && st.phase === 'paused') this.startCountdown(); break;
      case 'bye':
        this.dropPartner();
        this.formerPeer = null;
        break;
      case 'ev':
        if (!stale) {
          const own = { driver: st.myRole === 'driver', gunner: st.myRole === 'gunner' };
          for (const ev of m.evs) applyMsg(s, ev, own);
          refresh(s);
          this.flush();
        }
        break;
      case 'over':
        if (stale) break;
        s.tick = m.tick; s.bonus = m.bonus; s.kills = m.kills; s.over = true;
        s.driver.hull = 0;
        refresh(s);
        s.events.push({ type: 'gameOver' });
        this.finish(false);
        break;
      case 'drive':
        if (!stale && st.myRole === 'gunner' && m.tick > this.lastDriveTick) this.applyDrive(m);
        break;
      case 'aim':
        if (!stale && st.myRole === 'driver') {
          const g = s.gun;
          g.yaw = m.yaw; g.pitch = m.pitch; g.firing = m.firing; g.heat = m.heat;
          g.cores = m.cores; g.harpoons = m.harpoons;
          for (let i = 0; i < m.dmg.length; i += 2) {
            if (m.dmg[i + 1] > (s.damage.get(m.dmg[i]) ?? 0)) { s.damage.set(m.dmg[i], m.dmg[i + 1]); s.hurtAt.set(m.dmg[i], s.tick); }
          }
        }
        break;
      case 'state':
        if (!stale && m.playing && st.phase === 'playing') {
          const drift = m.tick + Math.round((st.pingMs ?? 0) / 2000 * HZ) - s.tick;
          this.nudge = Math.abs(drift) > 2 ? drift : 0;
        }
        break;
    }
  }

  /** Take the driver's state as of its tick and replay forward to ours. */
  private applyDrive(m: Extract<Msg, { t: 'drive' }>): void {
    const s = this.sim, d = s.driver;
    this.lastDriveTick = m.tick;
    const shown = d.x + this.ease, lean = d.swerve, jumping = d.jumpT >= 0, shielded = d.shield > 0;
    const w = d as unknown as Record<keyof Driver, number | boolean>;
    DRIVE_KEYS.forEach((k, i) => { w[k] = k === 'doubled' ? !!m.d[i] : m.d[i]; });
    const events = s.events, mark = events.length;
    for (let i = Math.min(30, s.tick - m.tick); i > 0; i--) moveDriver(s, d, null);
    events.length = mark;
    const now = d.vx > 6 ? 1 : d.vx < -6 ? -1 : 0;
    if (now && now !== lean) events.push({ type: 'swerve', dir: now });
    d.swerve = now;
    // Never snap: the road is narrow enough to glide over any error.
    this.ease = shown - d.x;
    if (!jumping && d.jumpT >= 0) events.push({ type: 'jump' });
    if (jumping && d.jumpT < 0) events.push({ type: 'land' });
    if (shielded !== d.shield > 0) events.push({ type: d.shield > 0 ? 'shieldOn' : 'shieldOff' });
    s.bonus = m.bonus; s.combo = m.combo; s.comboT = m.comboT; s.kills = m.kills;
  }

  // ------------------------------------------------------------ page lifecycle

  private watchPage(): void {
    if (typeof document === 'undefined') return;
    const hidden = (): void => { if (document.hidden) this.pause(); };
    const gone = (): void => this.leave();
    document.addEventListener('visibilitychange', hidden);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', hidden));
    if (!this.t) return;
    // Say goodbye on close or reload so the partner need not wait out the silence.
    window.addEventListener('pagehide', gone);
    this.cleanup.push(() => window.removeEventListener('pagehide', gone));
    // Animation frames stop in a hidden tab; keep the line warm from a timer.
    const beat = setInterval(() => { if (document.hidden && this.peer) this.send({ t: 'ping', at: this.clock }); }, 1000);
    this.cleanup.push(() => clearInterval(beat));
  }
}

const other = (r: Role): Role => r === 'driver' ? 'gunner' : 'driver';

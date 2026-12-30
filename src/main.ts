import './style.css';
import type { Session } from './contract';
import { createRoom, createSolo, joinRoom, onlineAvailable } from './session';
import { registerSW } from 'virtual:pwa-register';
import { Sound } from './audio';
import { Input } from './input';
import { canVibrate, feelOr, force, Haptics } from './input/haptics';
import { Idle } from './render/idle';
import { Stage } from './render/stage';
import { el, Hud, HUD_HTML } from './ui/hud';
import { Screens, SCREENS_HTML } from './ui/screens';
import { save, saved } from './ui/store';

function boot() {
  el('ui').innerHTML = HUD_HTML + SCREENS_HTML; el('hud').hidden = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let stage: Stage;
  try { stage = new Stage(document.querySelector<HTMLCanvasElement>('#view')!); }
  catch { el('ui').innerHTML = '<section class="screen sheet"><div class="plate"><h2>Can\'t draw the game</h2><p>This browser has WebGL turned off. Turn it on, or open Saltrunner in another browser.</p></div></section>'; return; }
  const calm = () => { stage.calm = reduce.matches; }; calm(); reduce.addEventListener('change', calm);

  const haptics = new Haptics(); let feltKey = '';
  /** The one setting drives vibration where there is any; elsewhere it is how hard the picture is knocked about. */
  const refeel = (sample = false) => {
    const st = session?.status, solo = (st?.mode ?? 'solo') === 'solo', seat = st?.myRole ?? 'both', key = `${saved.feel}${solo}${seat}${reduce.matches}`; if (key === feltKey && !sample) return; feltKey = key;
    const level = feelOr(saved.feel, solo, reduce.matches), shake = canVibrate ? feelOr(null, solo, reduce.matches) : level, k = force(shake, solo);
    haptics.setup(level, seat); stage.feel.hits = shake === 'off' ? 0 : shake === 'light' ? 0.6 : 1; stage.feel.gun = seat === 'driver' ? 0 : k; stage.feel.road = seat === 'gunner' ? 0 : k;
    screens.feel(level); if (sample) { if (canVibrate) haptics.test(level); else if (level !== 'off') { stage.knock(); sound.ui('thump'); } }
  };
  const sound = new Sound(saved, saved.own), input = new Input(el('pad'), el('shield'), el('harpoon')), hud = new Hud(stage, input), idle = new Idle();
  let skipShown: 'ask' | 'wait' | null = null, skipped = false, landing = false, session: Session | null = null, off: (() => void) | null = null, phase = '', overAt = 0, attempt = 0, lobbyAt = 0, tick = 0;
  let lock: WakeLockSentinel | null = null, reload: ((r?: boolean) => Promise<void>) | null = null;
  input.aimAt = (x, y, out) => stage.aimAt(x, y, session?.view ?? idle.view, out);
  const portrait = matchMedia('(orientation: portrait)');

  const awake = async (on: boolean) => { try { if (on && !lock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } else if (!on && lock) { const l = lock; lock = null; await l.release(); } } catch { lock = null; } };
  /** On a phone browser, claim the whole screen on the tap that starts play. Not every browser allows it. */
  const fill = () => { if (input.device !== 'touch' || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return; const d = document.documentElement; void d.requestFullscreen?.({ navigationUI: 'hide' }).then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => undefined); };

  let stale = false; const renew = () => { if (stale && !session && screens.now === 'title') { stale = false; location.reload(); } };
  function attach(s: Session) { drop(); session = s; phase = ''; off = s.onStatus(changed); changed(); }
  function drop() { haptics.stop(); off?.(); off = null; session = null; input.enabled = false; input.release(); }
  function home(why?: Session['status']['error']) { screens.skip(null); skipShown = null;
    const from = screens.now; drop(); attempt++; phase = ''; void awake(false); el('hud').hidden = true; stage.reset(); stage.setShot('title'); sound.scene('title');
    screens.show(from === 'join' && why ? 'join' : 'title'); if (why) screens.fail(why);
    if (new URLSearchParams(location.search).has('room')) history.replaceState(null, '', location.pathname);
    renew();
  }
  async function online(what: Promise<Session>, text: string, from: 'title' | 'join') {
    const mine = ++attempt; screens.waiting(text); const s = await what;
    if (mine !== attempt) { s.leave(); return; }
    if (s.status.phase === 'closed') { screens.show(from); if (s.status.error) screens.fail(s.status.error); return; }
    attach(s);
  }
  const screens = new Screens({
    solo: () => { fill(); attach(createSolo()); },
    create: () => { fill(); void online(createRoom(), 'Opening a room', 'title'); }, join: (c) => { fill(); void online(joinRoom(c), 'Finding the room', 'join'); },
    role: () => session?.setRole(session.status.myRole === 'driver' ? 'gunner' : 'driver'), ready: () => session?.setReady(!session.status.ready),
    resume: () => session?.resume(), retry: (swap) => session?.rematch(swap), skip: () => { skipped = true; (session as (Session & { skipIntro?(): void }) | null)?.skipIntro?.(); }, leave: () => { if (session) { const s = session; drop(); s.leave(); } home(); }, update: () => void reload?.(true), feel: (f) => { saved.feel = f; save(); refeel(true); },
  }, sound, onlineAvailable());
  el('pause').addEventListener('click', () => { sound.ui('tap'); session?.pause(); });
  input.onPause = () => { if (screens.closeSound()) return; if (session?.status.phase === 'paused') session.resume(); else if (screens.now === 'join') home(); else session?.pause(); };

  /** Called on every status change; only acts on phase edges. */
  function changed() {
    if (!session) return; refeel(); const st = session.status, was = phase; phase = st.phase;
    if (st.phase === 'closed') return home(st.error);
    if (st.phase === 'lobby') { if (was !== 'lobby') { el('hud').hidden = true; stage.setShot('title'); screens.show('lobby'); } screens.lobby(st); return; }
    if (st.phase === was) return;
    if (st.phase === 'countdown' && (was === '' || was === 'lobby' || was === 'over')) { stage.reset(); input.center(); input.seat = st.myRole; hud.begin(st.myRole); overAt = 0; tick = 0; skipped = false; }
    input.enabled = st.phase === 'playing' || st.phase === 'countdown' || st.phase === 'reconnecting'; if (st.phase === 'paused' || st.phase === 'over') input.release();
    el('hud').hidden = st.phase === 'countdown' && st.intro; stage.setShot('chase');
    if (st.phase === 'paused') { screens.paused(st); screens.show('pause'); } else if (st.phase !== 'over') screens.show('none');
    if (st.phase === 'playing' && was === 'countdown' && !landing) sound.ui('start'); landing = st.phase === 'countdown' && st.intro;
    sound.scene(st.phase === 'over' ? 'over' : 'run', st.phase === 'paused'); void awake(st.phase === 'playing' || st.phase === 'countdown');
  }

  let last = performance.now(), hold = false;
  function frame(now: number) { if (!hold) advance(Math.min(1, Math.max(0, (now - last) / 1000)), now); last = now; requestAnimationFrame(frame); }
  function advance(dt: number, now: number) {
    if (session) {
      const s = session;
      if (portrait.matches && s.status.phase === 'playing') s.pause();
      s.update(dt, input.read(dt));
    }
    if (session) { // update may have closed it
      const s = session, st = s.status, v = s.view, ev = s.drainEvents(), live = st.phase === 'playing' || st.phase === 'over';
      const intro = st.phase === 'countdown' && st.intro; el('hud').hidden = intro || st.phase === 'lobby' || screens.now === 'over'; const skip = intro && screens.now === 'none' ? skipped && st.mode === 'coop' ? 'wait' : 'ask' : null; if (skip !== skipShown) { skipShown = skip; screens.skip(skip); }
      const whole = Math.ceil(st.countdown); if (st.phase === 'countdown' && !intro && whole !== tick) { tick = whole; if (tick > 0) sound.ui('tick'); }
      if (ev.length) { stage.events(ev, v); sound.events(ev, v); hud.events(ev, v); }
      haptics.frame(v, ev, dt, st.phase === 'playing');
      if (st.phase === 'lobby') { if (now > lobbyAt) { lobbyAt = now + 1000; screens.lobby(st); } idle.update(dt); stage.events(idle.events, idle.view); stage.render(idle.view, dt, true); }
      else { stage.render(v, dt, live || st.phase === 'countdown', intro ? st.countdown : null); if (!intro) hud.frame(v, st, dt, st.phase === 'playing'); if (intro) sound.drop(st.countdown); else sound.frame(v, st.phase === 'playing', stage.alarm, stage.dread, stage.calm); }
      if (st.phase === 'over' && screens.now !== 'over') { overAt += dt; if (overAt > 1.9) { el('hud').hidden = true; screens.over(v.score, v.distance, st); screens.show('over'); } }
    } else { idle.update(Math.min(dt, 0.05)); stage.events(idle.events, idle.view); stage.render(idle.view, dt, true); sound.frame(idle.view, false); }
  }
  // a lost picture stops the run; if the phone won't give it back, only a reload will
  let stuck = 0; stage.onLost = (lost) => { clearTimeout(stuck); if (lost) { if (session?.status.phase === 'playing') session.pause(); stuck = window.setTimeout(() => screens.blank(true), 2500); } else screens.blank(false); };
  el('b-reload').addEventListener('click', () => location.reload());
  screens.best(); refeel(); reduce.addEventListener('change', () => refeel()); requestAnimationFrame(frame);

  // a new version takes over by itself: at once on the title, otherwise on the way back to it, never mid-run
  reload = registerSW({ onNeedRefresh: () => screens.offerUpdate(), onRegisteredSW: (_url, reg) => {
    if (!reg) return; const look = () => { if (!document.hidden && navigator.onLine) void reg.update().catch(() => undefined); };
    document.addEventListener('visibilitychange', look); addEventListener('pageshow', look); look(); setInterval(look, 20 * 60_000);
  } });
  if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { stale = true; renew(); });
  const room = new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (room && onlineAvailable()) { el<HTMLInputElement>('codein').value = room; screens.show('join'); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && session?.status.phase === 'playing') void awake(true); });

  if (import.meta.env.DEV) Object.assign(window, { __sr: { stage, sound, input, hud, screens, attach, refeel, saved, view: (v: Session['view'], ev: Parameters<Stage['events']>[0], dt: number, drop: number | null = null) => { stage.setShot('chase'); if (ev.length) { stage.events(ev, v); hud.events(ev, v); } stage.render(v, dt, true, drop); el('hud').hidden = drop !== null; if (drop === null) hud.frame(v, { phase: 'playing', mode: 'solo', code: null, myRole: 'both', partner: null, ready: true, countdown: 0, intro: false, pingMs: null, error: null }, dt, true); }, hold: (on: boolean) => { hold = on; }, step: (dt: number) => advance(dt, performance.now()), get session() { return session; } } });
}
boot();

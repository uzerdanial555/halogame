import './style.css';
import type { Session } from './contract';
import { createRoom, createSolo, joinRoom, onlineAvailable } from './session';
import { registerSW } from 'virtual:pwa-register';
import { Sound } from './audio';
import { Input } from './input';
import { Idle } from './render/idle';
import { Stage } from './render/stage';
import { el, Hud, HUD_HTML } from './ui/hud';
import { Screens, SCREENS_HTML } from './ui/screens';
import { saved } from './ui/store';

function boot() {
  el('ui').innerHTML = HUD_HTML + SCREENS_HTML; el('hud').hidden = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let stage: Stage;
  try { stage = new Stage(document.querySelector<HTMLCanvasElement>('#view')!); }
  catch { el('ui').innerHTML = '<section class="screen sheet"><div class="plate"><h2>Can\'t draw the game</h2><p>This browser has WebGL turned off. Turn it on, or open Saltrunner in another browser.</p></div></section>'; return; }
  const calm = () => { stage.calm = reduce.matches; }; calm(); reduce.addEventListener('change', calm);

  const sound = new Sound(saved, saved.own), input = new Input(el('pad'), el('shield'), el('harpoon')), hud = new Hud(stage, input), idle = new Idle();
  let session: Session | null = null, off: (() => void) | null = null, phase = '', overAt = 0, attempt = 0, lobbyAt = 0, tick = 0;
  let lock: WakeLockSentinel | null = null, reload: ((r?: boolean) => Promise<void>) | null = null;
  input.aimAt = (x, y, out) => stage.aimAt(x, y, session?.view ?? idle.view, out);
  const portrait = matchMedia('(orientation: portrait)');

  const awake = async (on: boolean) => { try { if (on && !lock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } else if (!on && lock) { const l = lock; lock = null; await l.release(); } } catch { lock = null; } };
  /** On a phone browser, claim the whole screen on the tap that starts play. Not every browser allows it. */
  const fill = () => { if (input.device !== 'touch' || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return; const d = document.documentElement; void d.requestFullscreen?.({ navigationUI: 'hide' }).then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => undefined); };

  function attach(s: Session) { drop(); session = s; phase = ''; off = s.onStatus(changed); changed(); }
  function drop() { off?.(); off = null; session = null; input.enabled = false; input.release(); }
  function home(why?: Session['status']['error']) {
    const from = screens.now; drop(); attempt++; phase = ''; void awake(false); el('hud').hidden = true; stage.reset(); stage.setShot('title'); sound.scene('title');
    screens.show(from === 'join' && why ? 'join' : 'title'); if (why) screens.fail(why);
    if (new URLSearchParams(location.search).has('room')) history.replaceState(null, '', location.pathname);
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
    resume: () => session?.resume(), retry: (swap) => session?.rematch(swap), leave: () => { if (session) { const s = session; drop(); s.leave(); } home(); }, update: () => void reload?.(true),
  }, sound, onlineAvailable());
  el('pause').addEventListener('click', () => { sound.ui('tap'); session?.pause(); });
  input.onPause = () => { if (screens.closeSound()) return; if (session?.status.phase === 'paused') session.resume(); else if (screens.now === 'join') home(); else session?.pause(); };

  /** Called on every status change; only acts on phase edges. */
  function changed() {
    if (!session) return; const st = session.status, was = phase; phase = st.phase;
    if (st.phase === 'closed') return home(st.error);
    if (st.phase === 'lobby') { if (was !== 'lobby') { el('hud').hidden = true; stage.setShot('title'); screens.show('lobby'); } screens.lobby(st); return; }
    if (st.phase === was) return;
    if (st.phase === 'countdown' && (was === '' || was === 'lobby' || was === 'over')) { stage.reset(); input.center(); input.seat = st.myRole; hud.begin(st.myRole); overAt = 0; tick = 0; }
    input.enabled = st.phase === 'playing' || st.phase === 'countdown' || st.phase === 'reconnecting'; if (st.phase === 'paused' || st.phase === 'over') input.release();
    el('hud').hidden = false; stage.setShot('chase');
    if (st.phase === 'paused') { screens.paused(st); screens.show('pause'); } else if (st.phase !== 'over') screens.show('none');
    if (st.phase === 'playing' && was === 'countdown') sound.ui('start');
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
      if (st.phase === 'countdown' && st.countdown !== tick) { tick = st.countdown; if (tick > 0) sound.ui('tick'); }
      if (ev.length) { stage.events(ev, v); sound.events(ev, v); hud.events(ev, v); }
      if (st.phase === 'lobby') { if (now > lobbyAt) { lobbyAt = now + 1000; screens.lobby(st); } idle.update(dt); stage.events(idle.events, idle.view); stage.render(idle.view, dt, true); }
      else { stage.render(v, dt, live || st.phase === 'countdown'); hud.frame(v, st, dt, st.phase === 'playing'); sound.frame(v, st.phase === 'playing'); }
      if (st.phase === 'over' && screens.now !== 'over') { overAt += dt; if (overAt > 1.9) { el('hud').hidden = true; screens.over(v.score, v.distance, st); screens.show('over'); } }
    } else { idle.update(Math.min(dt, 0.05)); stage.events(idle.events, idle.view); stage.render(idle.view, dt, true); sound.frame(idle.view, false); }
  }
  screens.best(); requestAnimationFrame(frame);

  // updates are offered on the title only, never mid-run
  reload = registerSW({ onNeedRefresh: () => screens.offerUpdate() });
  const room = new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (room && onlineAvailable()) { el<HTMLInputElement>('codein').value = room; screens.show('join'); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && session?.status.phase === 'playing') void awake(true); });

  if (import.meta.env.DEV) Object.assign(window, { __sr: { stage, sound, input, hud, screens, attach, hold: (on: boolean) => { hold = on; }, step: (dt: number) => advance(dt, performance.now()), get session() { return session; } } });
}
boot();

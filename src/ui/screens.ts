import type { SessionStatus } from '../contract';
import type { Sound } from '../audio';
import { el } from './hud';
import { canVibrate, type Feel } from '../input/haptics';
import { save, saved } from './store';

export type Screen = 'title' | 'join' | 'lobby' | 'pause' | 'over' | 'wait' | 'none';
export interface Actions { solo(): void; create(): void; join(code: string): void; role(): void; ready(): void; resume(): void; leave(): void; retry(swap: boolean): void; update(): void; skip(): void; feel(f: Feel): void }

const ERR = { 'room-full': 'That room already has two players.', 'room-not-found': 'No room with that code. Check it with your partner.', 'version-mismatch': 'You two have different versions. Both reload, then try again.', network: 'Couldn\'t reach the room. Check your connection and try again.' } as const;

export const SCREENS_HTML = `
<section id="title" class="screen" aria-label="Saltrunner">
  <h1 class="mark" aria-label="Saltrunner"><span>Salt</span><span>Runner</span></h1>
  <p class="tag">The sea dried up, and something hard came out from under it. One drives, one shoots.</p>
  <div class="stack"><button class="btn main" id="b-solo">Run solo</button><button class="btn" id="b-create">Create room</button><button class="btn" id="b-join">Join room</button></div>
  <p class="note bad" id="t-err" role="alert" hidden></p>
  <div class="best" id="t-best" hidden></div>
  <div class="corner"><span class="ver">v ${__VERSION__}</span><button class="btn quiet" id="b-update" hidden>Update ready. Reload</button><button class="btn quiet" data-sound>Settings</button></div>
</section>
<section id="wait" class="screen sheet" hidden><div class="plate"><h2 id="w-text">Opening a room</h2><div class="row"><button class="btn alt" data-leave>Cancel</button></div></div></section>
<section id="join" class="screen sheet" hidden><form class="plate" id="j-form"><h2>Join room</h2><label for="codein">Type the five-character code your partner sees.</label>
  <div class="row"><input id="codein" maxlength="5" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="ABCDE" enterkeyhint="go"><button class="btn main" type="submit">Join</button><button class="btn alt" type="button" data-leave>Back</button></div><p class="note bad" id="j-err" role="alert" hidden></p></form></section>
<section id="lobby" class="screen sheet" hidden><div class="plate">
  <div class="row apart"><div class="code" id="l-code" aria-label="Room code"></div><button class="btn alt" id="b-share">Share link</button></div>
  <div class="seats"><div class="seat" id="s-driver"><b>Driver</b><small></small><i></i></div><div class="seat" id="s-gunner"><b>Gunner</b><small></small><i></i></div></div>
  <div class="row"><button class="btn main" id="b-ready">Ready</button><button class="btn alt" id="b-swap">Swap seats</button><button class="btn alt" data-sound>Settings</button><button class="btn alt" data-leave>Leave</button></div><p id="l-note" aria-live="polite"></p></div></section>
<section id="paused" class="screen sheet" hidden><div class="plate"><h2>Paused</h2><p id="p-note"></p><span class="ver">v ${__VERSION__}</span><div class="row"><button class="btn main" id="b-resume">Resume</button><button class="btn alt" data-sound>Settings</button><button class="btn alt" data-leave>Leave run</button></div></div></section>
<section id="over" class="screen" hidden><h2>Stripped for parts</h2><div class="final" id="o-score">0</div><div class="facts"><span id="o-dist"></span><span id="o-best"></span></div><div class="stack"><button class="btn main" id="b-retry">Run again</button><button class="btn" id="b-swapover">Swap seats and run</button><button class="btn" data-leave>Leave</button></div></section>
<section id="sound" class="screen sheet" hidden role="dialog" aria-label="Settings"><div class="plate">
  <div class="row apart"><h2>Settings</h2><div class="row"><button class="btn alt" id="b-mute" aria-pressed="false">Mute</button><button class="btn main" id="b-done">Done</button></div></div>
  <label class="slide">Music<input type="range" id="v-music" min="0" max="100"><output></output></label><label class="slide">Effects<input type="range" id="v-sfx" min="0" max="100"><output></output></label>
  <div class="pick" role="group" aria-labelledby="f-name"><span id="f-name">${canVibrate ? 'Vibration' : 'Impact shake'}</span><div class="row">${(['off', 'light', 'full'] as const).map((f) => `<button class="btn alt" data-feel="${f}" aria-pressed="false">${f[0]!.toUpperCase()}${f.slice(1)}</button>`).join('')}</div>${canVibrate ? '' : '<small>Vibration isn\'t available in this browser</small>'}</div>
  <div class="own"><p id="m-name" class="name"></p><div class="row"><button class="btn alt" id="b-own">Play my own music</button><button class="btn alt" id="b-stored">Play my track</button><button class="btn alt" id="b-score">Use game soundtrack</button><button class="btn alt" id="b-remove">Remove</button><input type="file" id="f-own" accept="audio/*" hidden></div><p id="m-note">Your track stays on this device.</p></div></div></section>
<button class="btn quiet" id="b-skip" hidden>Skip</button>
<section id="blank" class="screen sheet" hidden role="alert"><div class="plate"><h2>The picture stopped</h2><p>Your phone took back its graphics memory. Reload to carry on; your best score is safe.</p><div class="row"><button class="btn main" id="b-reload">Reload</button></div></div></section>
<div id="rotate" role="alert"><svg viewBox="0 0 130 130" aria-hidden="true"><path fill="none" stroke="#f7ecd6" stroke-width="7" d="M41 8h48l8 8v98l-8 8H41l-8-8V16Z"/><path fill="#d4552a" d="M50 86 80 74v14L50 98Z"/><path fill="#35d3bd" d="M62 72V38l16 32Z"/></svg><b>Turn your phone sideways</b></div>`;

export class Screens {
  now: Screen = 'title'; private map: Record<Exclude<Screen, 'none'>, HTMLElement>; private code = '';

  constructor(act: Actions, private sound: Sound, private canPlayOnline: boolean) {
    this.map = { title: el('title'), join: el('join'), lobby: el('lobby'), pause: el('paused'), over: el('over'), wait: el('wait') };
    const on = (id: string, fn: () => void, snd: Parameters<Sound['ui']>[0] = 'tap') => el(id).addEventListener('click', () => { sound.ui(snd); fn(); });
    on('b-solo', act.solo, 'go');
    on('b-create', () => this.canPlayOnline ? act.create() : this.error('Online play isn\'t set up in this build. Solo works as usual.')); on('b-join', () => this.canPlayOnline ? this.show('join') : this.error('Online play isn\'t set up in this build. Solo works as usual.'));
    on('b-skip', act.skip); on('b-ready', act.ready, 'go'); on('b-swap', act.role); on('b-resume', act.resume, 'go'); on('b-retry', () => act.retry(false), 'go'); on('b-swapover', () => act.retry(true), 'go'); on('b-update', act.update);
    on('b-share', () => void this.share());
    document.querySelectorAll('[data-leave]').forEach((b) => b.addEventListener('click', () => { sound.ui('back'); act.leave(); }));
    document.querySelectorAll('[data-sound]').forEach((b) => b.addEventListener('click', () => { sound.ui('tap'); this.openSound(); }));
    const inp = el<HTMLInputElement>('codein'); inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); el('j-err').hidden = true; });
    el('j-form').addEventListener('submit', (e) => { e.preventDefault(); sound.ui('go'); if (inp.value.length < 5) return this.error('The code has five characters.'); inp.blur(); act.join(inp.value); });
    document.querySelectorAll<HTMLElement>('[data-feel]').forEach((b) => b.addEventListener('click', () => { sound.ui('tap'); act.feel(b.dataset.feel as Feel); }));
    this.soundPanel();
  }

  show(s: Screen) {
    if (s === this.now) return; this.now = s;
    for (const k in this.map) this.map[k as 'title'].hidden = k !== s;
    if (s === 'title') this.best(); if (s !== 'title') el('t-err').hidden = true; if (s === 'join') el('j-err').hidden = true;
    if (s === 'none') { (document.activeElement as HTMLElement | null)?.blur(); el('sound').hidden = true; }
    else if (matchMedia('(hover: hover)').matches || s === 'join') this.map[s].querySelector<HTMLElement>('input:not([hidden]), .btn.main')?.focus({ preventScroll: true });
  }
  waiting(text: string) { el('w-text').textContent = text; this.show('wait'); }
  error(text: string) { const e = el(this.now === 'join' ? 'j-err' : 't-err'); e.textContent = text; e.hidden = false; }
  fail(e: NonNullable<SessionStatus['error']>) { this.error(ERR[e]); }
  best() { const b = el('t-best'), m = Math.max(saved.best, saved.bestDuo); b.hidden = !m; b.textContent = saved.bestDuo ? `Best solo ${saved.best.toLocaleString('en')}, crew ${saved.bestDuo.toLocaleString('en')}` : `Best ${saved.best.toLocaleString('en')}`; }
  /** null hides it */
  skip(state: 'ask' | 'wait' | null) { const b = el<HTMLButtonElement>('b-skip'); b.hidden = !state; b.disabled = state === 'wait'; b.textContent = state === 'wait' ? 'Waiting for partner' : 'Skip'; }
  feel(f: Feel) { document.querySelectorAll<HTMLElement>('[data-feel]').forEach((b) => { const on = b.dataset.feel === f; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); }
  blank(on: boolean) { el('blank').hidden = !on; }
  offerUpdate() { el('b-update').hidden = false; }

  lobby(st: SessionStatus) {
    this.code = st.code ?? ''; el('l-code').textContent = this.code;
    for (const r of ['driver', 'gunner'] as const) {
      const s = el(`s-${r}`), mine = st.myRole === r, p = st.partner, ok = mine ? st.ready : !!p?.ready; s.className = `seat${mine ? ' mine' : ''}${ok ? ' ok' : ''}`;
      s.children[1]!.textContent = mine ? 'You' : p ? (p.connected ? 'Your partner' : 'Reconnecting') : 'Empty'; s.children[2]!.textContent = ok ? 'Ready' : '';
    }
    const b = el<HTMLButtonElement>('b-ready'); b.textContent = st.ready ? 'Not ready' : 'Ready'; b.classList.toggle('on', st.ready);
    el('l-note').textContent = !st.partner ? 'Send the link or read out the code. The run starts when you\'re both ready.' : st.ready && !st.partner.ready ? 'Waiting for your partner.' : st.pingMs !== null ? `Connected. ${st.pingMs} ms` : 'Connected.';
  }
  private async share() {
    const url = `${location.origin}${location.pathname}?room=${this.code}`, b = el('b-share');
    try { if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'Saltrunner', text: `Take the other seat. Room ${this.code}`, url }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } catch { b.textContent = 'Copy failed. Use the code'; }
    setTimeout(() => { b.textContent = 'Share link'; }, 2200);
  }
  paused(st: SessionStatus) { el('p-note').textContent = st.mode === 'coop' ? 'Paused for both of you. Either can resume.' : 'A three-second count, then you\'re off.'; }
  over(score: number, dist: number, st: SessionStatus) {
    const coop = st.mode === 'coop', key = coop ? 'bestDuo' : 'best', old = saved[key], beat = score > old; if (beat) { saved[key] = score; save(); }
    el('o-score').textContent = score.toLocaleString('en'); el('o-dist').innerHTML = `<b>${Math.floor(dist).toLocaleString('en')} m</b> covered`; const b = el('o-best'); b.className = beat ? 'new' : ''; b.textContent = beat ? 'New best' : `Best ${old.toLocaleString('en')}`; el('b-swapover').hidden = !coop;
  }

  // ------------------------------------------------------------ sound
  openSound() { this.track(); el('sound').hidden = false; }
  closeSound() { const s = el('sound'); if (s.hidden) return false; s.hidden = true; return true; }
  private track(msg = '') {
    const s = this.sound; el('m-name').textContent = s.trackName ? `Playing ${s.trackName}` : s.storedName ? `Playing the game soundtrack. Your track: ${s.storedName}` : 'Playing the game soundtrack'; el('b-stored').hidden = !s.storedName || !!s.trackName; el('b-score').hidden = !s.trackName; el('b-remove').hidden = !s.storedName; el('b-own').textContent = s.storedName ? 'Choose another' : 'Play my own music'; el('m-note').textContent = msg || 'Your track stays on this device.';
  }
  private soundPanel() {
    const apply = () => { this.sound.setVolumes(saved); save(); };
    for (const k of ['music', 'sfx'] as const) { const r = el<HTMLInputElement>(`v-${k}`), out = r.nextElementSibling!; const draw = () => { r.style.setProperty('--v', `${r.value}%`); out.textContent = r.value; }; r.value = String(Math.round(saved[k] * 100)); draw(); r.addEventListener('input', () => { saved[k] = +r.value / 100; draw(); apply(); }); if (k === 'sfx') r.addEventListener('change', () => this.sound.ui('tick')); }
    const m = el('b-mute'), draw = () => { m.textContent = saved.muted ? 'Unmute' : 'Mute'; m.classList.toggle('on', saved.muted); m.setAttribute('aria-pressed', String(saved.muted)); }; draw(); m.addEventListener('click', () => { saved.muted = !saved.muted; draw(); apply(); });
    el('b-done').addEventListener('click', () => { this.sound.ui('back'); this.closeSound(); });
    const f = el<HTMLInputElement>('f-own'); el('b-own').addEventListener('click', () => f.click());
    f.addEventListener('change', () => { const file = f.files?.[0]; f.value = ''; if (!file) return; el('m-note').textContent = 'Opening your track'; void this.sound.choose(file).then((bad) => { saved.own = !!this.sound.trackName; save(); this.track(bad ?? ''); }); });
    el('b-stored').addEventListener('click', () => void this.sound.useStored().then(() => { saved.own = true; save(); this.track(); }));
    el('b-score').addEventListener('click', () => { this.sound.useScore(); saved.own = false; save(); this.track(); });
    el('b-remove').addEventListener('click', () => void this.sound.remove().then(() => { saved.own = false; save(); this.track(); }));
  }
}

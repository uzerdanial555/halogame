/** The SessionApi that VIEW imports. */
import type { Session, SessionApi } from '../contract';
import { supabaseConfigured, supabaseTransport } from '../net/supabase';
import type { Transport } from '../net/transport';
import { emptyInput } from '../sim/bot';
import { GameSession } from './session';

/** No 0/O, 1/I/L. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomWords(n: number): Uint32Array {
  return crypto.getRandomValues(new Uint32Array(n));
}
export const makeCode = (): string =>
  Array.from(randomWords(5), (v) => CODE_ALPHABET[v % CODE_ALPHABET.length]).join('');
const makeId = (): string => Array.from(randomWords(3), (v) => v.toString(36)).join('');

export const onlineAvailable: SessionApi['onlineAvailable'] = () => supabaseConfigured();

export function createSolo(seed?: number): Session {
  return new GameSession({ seed: seed ?? randomWords(1)[0], code: null, transport: null, host: true, id: 'solo' });
}

type Connect = (code: string, id: string) => Promise<Transport> | Transport;

/** A closed session carrying an error, so callers only ever read `status`. */
function failed(code: string): Session {
  const s = new GameSession({ seed: 0, code, transport: { send() {}, onMessage() {}, close() {} }, host: false, id: 'x' });
  s.close('network');
  return s;
}

export async function hostRoom(connect: Connect, code = makeCode(), seed = randomWords(1)[0]): Promise<GameSession> {
  const id = makeId();
  return new GameSession({ seed, code, transport: await connect(code, id), host: true, id });
}

export async function guestRoom(connect: Connect, code: string): Promise<GameSession> {
  const id = makeId();
  const session = new GameSession({ seed: 0, code, transport: await connect(code, id), host: false, id });
  session.hello();
  return session;
}

export async function createRoom(): Promise<Session> {
  if (!supabaseConfigured()) return failed('');
  try { return await hostRoom(supabaseTransport); }
  catch { return failed(''); }
}

export async function joinRoom(input: string): Promise<Session> {
  const code = input.trim().toUpperCase();
  if (!supabaseConfigured()) return failed(code);
  try {
    const session = await guestRoom(supabaseTransport, code);
    // Resolve once the host has answered one way or the other.
    const idle = emptyInput();
    for (let waited = 0; waited < 6000 && !session.joined && session.status.phase !== 'closed'; waited += 100) {
      await new Promise((r) => setTimeout(r, 100));
      session.update(0.1, idle);
    }
    if (!session.joined && session.status.error === null) session.close('room-not-found');
    return session;
  } catch { return failed(code); }
}

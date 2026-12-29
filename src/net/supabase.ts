/** Supabase Realtime broadcast + presence on the public channel saltrunner:CODE. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Msg } from './protocol';
import type { Transport } from './transport';

let client: SupabaseClient | null = null;

export const supabaseConfigured = (): boolean =>
  !!(import.meta.env?.VITE_SUPABASE_URL && import.meta.env?.VITE_SUPABASE_KEY);

export function supabaseTransport(code: string, id: string): Promise<Transport> {
  client ??= createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_KEY!, {
    auth: { persistSession: false },
  });
  const c = client;
  const channel = c.channel(`saltrunner:${code}`, {
    config: { broadcast: { self: false }, presence: { key: id } },
  });
  let cb: ((m: Msg) => void) | null = null;
  channel.on('broadcast', { event: 'm' }, ({ payload }) => cb?.(payload as Msg));
  const transport: Transport = {
    send: (m) => { void channel.send({ type: 'broadcast', event: 'm', payload: m }); },
    onMessage: (f) => { cb = f; },
    close: () => { void c.removeChannel(channel); },
  };
  return new Promise((resolve, reject) => {
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') { void channel.track({ id }); resolve(transport); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { transport.close(); reject(new Error(status)); }
    });
  });
}

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_KEY?: string;
}

/** First characters of the commit this build came from, shown on the title and pause screens. */
declare const __VERSION__: string;

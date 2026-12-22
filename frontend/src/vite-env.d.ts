/// <reference types="vite/client" />

// Build-time env vars (define them in Vercel project settings, or a local
// frontend/.env.local — the latter is gitignored via *.local).
interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

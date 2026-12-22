import 'next-auth';

// Champs exposés par le callback session (voir lib/auth-callbacks.ts).
declare module 'next-auth' {
  interface Session {
    accessToken?: string;
    tenant?: string;
    roles?: string[];
    error?: string;
  }
}

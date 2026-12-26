// Les erreurs de démarrage ont un message traduisible, plutôt qu'une exception brute dans l'interface.
export type StartupFailure = 'webgl' | 'context-lost' | 'load' | 'timeout';

export function classifyStartupError(error: unknown): StartupFailure {
  const message = error instanceof Error ? error.message : String(error);
  return /webgl|graphics context/i.test(message) ? 'webgl' : 'load';
}

// Une connexion lente peut continuer à charger tant qu'elle progresse.
export const STARTUP_IDLE_MS = 90_000;

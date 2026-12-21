// services/rateLimit.ts — limite le nombre d'appels d'une même personne aux routes publiques.
// Compteurs en mémoire : suffisant pour freiner un robot, remis à zéro au redémarrage.

export function rateLimiter(max: number, windowMs: number): (key: string) => boolean {
  const calls = new Map<string, { count: number; resetAt: number }>();
  /** true si l'appel est autorisé */
  return (key) => {
    const now = Date.now();
    if (calls.size > 5_000) for (const [k, entry] of calls) if (entry.resetAt <= now) calls.delete(k);
    const entry = calls.get(key);
    if (!entry || entry.resetAt <= now) {
      calls.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    entry.count++;
    return entry.count <= max;
  };
}

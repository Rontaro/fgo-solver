/** The code of an invite link (/app?invite=CODE), or ''. */
export const inviteFromUrl = (): string => new URLSearchParams(window.location.search).get('invite')?.slice(0, 40) ?? '';

/** A link to choose a new password, made from the admin page (/login?user=NAME&reset=CODE), or null. */
export function resetFromUrl(): { user: string; code: string } | null {
  const q = new URLSearchParams(window.location.search), code = q.get('reset')?.slice(0, 60);
  return code ? { user: q.get('user')?.slice(0, 24) ?? '', code } : null;
}

/** Once used, the code leaves the address bar. */
export function dropInvite(): void {
  const u = new URL(window.location.href);
  for (const k of ['invite', 'reset', 'user']) u.searchParams.delete(k);
  window.history.replaceState(null, '', u.pathname + u.search + u.hash);
}

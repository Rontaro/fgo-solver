/** The code of an invite link (/app?invite=CODE), or ''. */
export const inviteFromUrl = (): string => new URLSearchParams(window.location.search).get('invite')?.slice(0, 40) ?? '';

/** Once used, the code leaves the address bar. */
export function dropInvite(): void {
  const u = new URL(window.location.href);
  u.searchParams.delete('invite');
  window.history.replaceState(null, '', u.pathname + u.search + u.hash);
}

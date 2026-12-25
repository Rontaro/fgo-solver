/** iPhone and iPad (an iPad says it is a Mac, but has a touch screen). */
export const isIos = (n: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator) =>
  /iP(hone|ad|od)/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1);

/**
 * Saves a .fga file. In a download iOS chooses the extension by itself (name.fga.json, or name.json): there the file
 * goes through the share sheet ("Save to Files"), which writes it with the name it is given.
 */
export async function saveFga(json: string, name: string): Promise<'shared' | 'cancelled' | 'downloaded'> {
  if (isIos()) {
    const data = { files: [new File([json], name, { type: 'application/octet-stream' })] };
    if (navigator.canShare?.(data)) {
      try { await navigator.share(data); return 'shared'; }
      catch (e) { if ((e as Error)?.name === 'AbortError') return 'cancelled'; }
    }
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

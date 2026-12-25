import { afterEach, describe, expect, it, vi } from 'vitest';
import { isIos, saveFga } from './save';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9)';
const setup = (userAgent: string, share?: (d: { files: File[] }) => Promise<void>) => {
  const a = { href: '', download: '', click: vi.fn() };
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints: 5, ...(share && { share, canShare: () => true }) });
  vi.stubGlobal('document', { createElement: () => a });
  return a;
};
afterEach(() => vi.unstubAllGlobals());

describe('saveFga', () => {
  it('iPhone: the share sheet gets the file with its .fga name', async () => {
    const got: File[] = [];
    const a = setup(IPHONE, async (d) => { got.push(...d.files); });
    expect(await saveFga('{}', '3T-x-1.fga')).toBe('shared');
    expect(got.map((f) => f.name)).toEqual(['3T-x-1.fga']);
    expect(a.click).not.toHaveBeenCalled();
  });
  it('iPhone: closing the sheet downloads nothing, a refused share falls back to the download', async () => {
    const fail = (name: string) => async () => { throw Object.assign(new Error(), { name }); };
    let a = setup(IPHONE, fail('AbortError'));
    expect(await saveFga('{}', 'x.fga')).toBe('cancelled');
    expect(a.click).not.toHaveBeenCalled();
    a = setup(IPHONE, fail('NotAllowedError'));
    expect(await saveFga('{}', 'x.fga')).toBe('downloaded');
    expect([a.download, a.click.mock.calls.length]).toEqual(['x.fga', 1]);
  });
  it('elsewhere: a plain download, even where sharing exists', async () => {
    const share = vi.fn(), a = setup(ANDROID, share);
    expect(await saveFga('{}', 'x.fga')).toBe('downloaded');
    expect(share).not.toHaveBeenCalled();
    expect(a.download).toBe('x.fga');
  });
  it('an iPad that says it is a Mac', () => {
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { dropsItem, dropsPath, storyPath, storyWar, PATHS, pageFor, servantNo, servantPath } from './router';

describe('pageFor', () => {
  it('maps the known paths', () => {
    expect(pageFor('/')).toBe('landing');
    expect(pageFor('/app')).toBe('app');
    expect(pageFor('/app/')).toBe('app');
    expect(pageFor('/app/solver')).toBe('app');
    expect(pageFor('/events')).toBe('events');
    expect(pageFor('/events/')).toBe('events');
    expect(pageFor('/goals')).toBe('goals');
    expect(pageFor('/settings')).toBe('settings');
    expect(pageFor('/login/')).toBe('login');
    expect(pageFor('/about')).toBe('about');
    expect(pageFor('/about/')).toBe('about');
    expect(pageFor('/About')).toBe('about');
  });

  it('sends unknown paths to the landing page', () => {
    expect(pageFor('')).toBe('landing');
    expect(pageFor('/nope')).toBe('landing');
    expect(pageFor('/application')).toBe('landing');
    expect(pageFor('/about/more')).toBe('landing');
    expect(pageFor('/index.html')).toBe('landing');
  });

  it('reads the servant of an address', () => {
    expect(pageFor(servantPath(431))).toBe('servant');
    expect(servantNo(servantPath(431))).toBe(431);
    expect(servantNo('/servants/431/')).toBe(431);
    expect(servantNo('/servants')).toBeNull();
    expect(servantNo('/servants/x')).toBeNull();
  });

  it('reads the item of an address', () => {
    expect(pageFor(dropsPath(6501))).toBe('drops');
    expect(pageFor(storyPath(301))).toBe('story');
    expect([storyWar(storyPath(301)), storyWar('/story')]).toEqual([301, null]);
    expect(dropsItem(dropsPath(6501))).toBe(6501);
    expect(dropsItem('/drops')).toBeNull();
  });

  it('round-trips every page path', () => {
    for (const [page, path] of Object.entries(PATHS)) expect(pageFor(path)).toBe(page);
  });
});

import { describe, expect, it } from 'vitest';

import { getMapboxLocale, markMapboxControlNames } from '../mapboxLocale';

function makeMapControls() {
  const container = document.createElement('div');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', 'Map');
  const logo = document.createElement('a');
  logo.className = 'mapboxgl-ctrl-logo';
  logo.href = 'https://www.mapbox.com/';
  logo.setAttribute('aria-label', 'Mapbox homepage');
  container.append(canvas, logo);
  return {
    container,
    canvas,
    logo,
    getCanvas: () => canvas,
    getContainer: () => container,
  };
}

// The map's control names are read by screen readers only, so the interview
// gives them in English and marks them English.
describe('native Mapbox control names', () => {
  it('supplies English control labels at construction', () => {
    expect(getMapboxLocale()).toEqual({
      'Map.Title': 'Map',
      'LogoControl.Title': 'Mapbox homepage',
    });
  });

  it('marks the named controls English', () => {
    const map = makeMapControls();
    markMapboxControlNames(map);
    expect(map.canvas).toHaveAttribute('lang', 'en');
    expect(map.logo).toHaveAttribute('lang', 'en');
  });
});

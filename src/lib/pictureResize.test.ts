import { describe, it, expect } from 'vitest';
import { fitWithin } from './pictureResize';

describe('fitWithin', () => {
  it('scales a landscape picture so its longer edge matches the limit', () => {
    expect(fitWithin(3200, 1800, 1600)).toEqual({ width: 1600, height: 900 });
  });

  it('scales a portrait picture by its height', () => {
    expect(fitWithin(1000, 4000, 1600)).toEqual({ width: 400, height: 1600 });
  });

  it('never enlarges a picture that already fits', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1600, 1600, 1600)).toEqual({ width: 1600, height: 1600 });
  });

  it('rounds to whole pixels and keeps at least one pixel per edge', () => {
    expect(fitWithin(1601, 3, 1600)).toEqual({ width: 1600, height: 3 });
    expect(fitWithin(10000, 1, 100)).toEqual({ width: 100, height: 1 });
  });
});

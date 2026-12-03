import { describe, expect, it } from 'vitest';
import { clampScroll, nearestSnap, pagedSnap } from './drag-scroll';

describe('nearestSnap', () => {
  const points = [0, 296, 592, 888];

  it('settles on the snap point nearest the projected position', () => {
    expect(nearestSnap(points, 120)).toBe(0);
    expect(nearestSnap(points, 160)).toBe(296);
    expect(nearestSnap(points, 700)).toBe(592);
  });

  it('settles on the ends past them', () => {
    expect(nearestSnap(points, -50)).toBe(0);
    expect(nearestSnap(points, 2000)).toBe(888);
  });

  it('keeps the projected position when the row has no snap points', () => {
    expect(nearestSnap([], 333)).toBe(333);
  });
});

describe('pagedSnap', () => {
  const slides = [0, 1000, 2000, 3000];
  const width = 1000;

  it('stays on the starting slide after a short drag', () => {
    expect(pagedSnap(slides, 1000, 1100, width)).toBe(1000);
    expect(pagedSnap(slides, 1000, 900, width)).toBe(1000);
  });

  it('moves one slide in the drag direction after a longer drag', () => {
    expect(pagedSnap(slides, 1000, 1200, width)).toBe(2000);
    expect(pagedSnap(slides, 1000, 800, width)).toBe(0);
  });

  it('never moves more than one slide, however far the glide goes', () => {
    expect(pagedSnap(slides, 0, 2900, width)).toBe(1000);
    expect(pagedSnap(slides, 3000, 0, width)).toBe(2000);
  });

  it('stays inside the slides at the ends', () => {
    expect(pagedSnap(slides, 3000, 3600, width)).toBe(3000);
    expect(pagedSnap(slides, 0, -600, width)).toBe(0);
  });

  it('works from the snap point nearest a start between slides', () => {
    expect(pagedSnap(slides, 1040, 1300, width)).toBe(2000);
  });

  it('keeps the projected position when there are no slides', () => {
    expect(pagedSnap([], 0, 500, width)).toBe(500);
  });
});

describe('clampScroll', () => {
  it('keeps a position inside the row', () => {
    expect(clampScroll(-20, 500)).toBe(0);
    expect(clampScroll(250, 500)).toBe(250);
    expect(clampScroll(900, 500)).toBe(500);
  });
});

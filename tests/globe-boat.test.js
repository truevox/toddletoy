import { makeIsLand, createBoat, sail, vecLon, vecLat, BOAT_START, STEP } from '../src/toys/globe-boat.js';
import { getGlobeData } from '../src/toys/globe-data.js';
import { lonLatToVec, angularDistance, RAD, DEG } from '../src/toys/globe-math.js';

const isLand = makeIsLand(getGlobeData().countries);
const at = b => [vecLon(b.v), vecLat(b.v)];

/** Sail towards (lon, lat) in frame-sized gulps, checking every one stays wet. */
function voyage(from, to, frames = 200, gulp = 3 * RAD) {
  const boat = createBoat({ lon: from[0], lat: from[1] });
  const target = lonLatToVec(to[0], to[1]);
  const path = [];
  for (let i = 0; i < frames; i++) {
    if (!sail(boat, target, gulp, isLand)) break;
    path.push(at(boat));
  }
  return { boat, path };
}

describe('the little boat', () => {
  test('starts in the Atlantic', () => {
    expect(isLand(BOAT_START.lon, BOAT_START.lat)).toBe(false);
  });

  test('knows land from sea, Antarctica included', () => {
    expect(isLand(20, 5)).toBe(true);
    expect(isLand(0, -80)).toBe(true);
    expect(isLand(-150, 0)).toBe(false);
  });

  test('over open water it goes straight to the finger', () => {
    const { boat } = voyage([-45, 14], [-30, 0]);
    expect(angularDistance(...at(boat), -30, 0) * DEG).toBeLessThan(0.3);
  });

  test('a finger in the middle of Africa leaves it at the coast', () => {
    const { boat, path } = voyage([-45, 14], [20, 12]);
    expect(path.length).toBeGreaterThan(5);
    for (const p of path) expect(isLand(...p)).toBe(false);
    expect(vecLon(boat.v)).toBeLessThan(-10);
    expect(vecLon(boat.v)).toBeGreaterThan(-20);
  });

  test('slides along a coast towards a finger inland', () => {
    // off West Africa, finger inland to the south east
    const { boat, path } = voyage([-20, 22], [5, 10]);
    for (const p of path) expect(isLand(...p)).toBe(false);
    expect(vecLat(boat.v)).toBeLessThan(19); // slid south well past where it met the shore
  });

  test.each([
    ['across the Americas', [-60, 20], [-120, 10]],
    ['across Panama', [-79.5, 11], [-79.5, 6]],
    ['into Antarctica', [0, -60], [0, -88]],
    ['across the date line', [170, -10], [-170, -10]],
    ['over the top', [-140, 76], [40, 76]],
  ])('never goes on land, however fast: %s', (_n, from, to) => {
    const { path } = voyage(from, to, 60, 90 * RAD);
    for (const p of path) expect(isLand(...p)).toBe(false);
  });

  test('one huge leap cannot tunnel through a continent', () => {
    const { boat } = voyage([-45, 14], [60, 0], 1, Math.PI);
    expect(vecLon(boat.v)).toBeLessThan(0);
    expect(STEP).toBeLessThan(0.5 * RAD);
  });

  test('heading is kept along the surface', () => {
    const { boat } = voyage([-45, 14], [-30, 0]);
    const dot = boat.heading[0] * boat.v[0] + boat.heading[1] * boat.v[1] + boat.heading[2] * boat.v[2];
    expect(Math.abs(dot)).toBeLessThan(0.01);
    expect(boat.heading[2]).toBeLessThan(0); // going south
  });

  test('can be led from the Atlantic to the Pacific round South America', () => {
    const boat = createBoat();
    const route = [[-35, 0], [-30, -20], [-45, -45], [-60, -59], [-80, -58], [-90, -35], [-95, -5]];
    for (const [lon, lat] of route) {
      for (let i = 0; i < 200 && sail(boat, lonLatToVec(lon, lat), 2 * RAD, isLand); i++) expect(isLand(...at(boat))).toBe(false);
      expect(angularDistance(...at(boat), lon, lat) * DEG).toBeLessThan(1);
    }
  });

  test('a few tiny nudges each move it', () => {
    const boat = createBoat();
    for (let i = 1; i <= 8; i++) {
      expect(sail(boat, lonLatToVec(-45 + i * 0.2, 14), 1, isLand)).toBeGreaterThan(0.1 * RAD);
    }
    expect(vecLon(boat.v)).toBeCloseTo(-43.4, 0);
  });
});

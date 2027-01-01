import {
  VALENCE, createGraph, addAtom, removeAtom, meet, meeting, breakBond, freeHands,
  orderBetween, component, components, isComplete, setOrder,
} from '../src/toys/atoms/rules.js';
import { KNOWN, identify } from '../src/toys/atoms/molecules.js';

const make = els => {
  const g = createGraph();
  return [g, [...els].map(el => addAtom(g, el))];
};

describe('joining hands', () => {
  test('as many hands join as both have free, up to three', () => {
    for (const [els, order] of [['HH', 1], ['OO', 2], ['NN', 3], ['CC', 3], ['CO', 2], ['HO', 1]]) {
      const [g, [a, b]] = make(els);
      meet(g, a, b);
      expect(orderBetween(g, a, b)).toBe(order);
    }
  });

  test('carbon dioxide just happens', () => {
    const [g, [c, o1, o2]] = make('COO');
    meet(g, c, o1); meet(g, c, o2);
    expect(identify(g, component(g, c))).toBe('co2');
  });

  test('a double hold loosens to make room', () => {
    const [g, [o1, o2, h]] = make('OOH');
    meet(g, o1, o2);
    expect(meet(g, h, o1).kind).toBe('loosen');
    expect(orderBetween(g, o1, o2)).toBe(1);
    expect(orderBetween(g, h, o1)).toBe(1);
    expect(freeHands(g, o2)).toBe(1);
  });

  test('a triple hold loosens one step', () => {
    const [g, [n1, n2, h]] = make('NNH');
    meet(g, n1, n2); meet(g, n1, h);
    expect(orderBetween(g, n1, n2)).toBe(2);
  });

  test('two free hands meeting H-H: they let go and both take it', () => {
    const [g, [h1, h2, o]] = make('HHO');
    meet(g, h1, h2);
    expect(meet(g, o, h2).kind).toBe('share');
    expect(orderBetween(g, h1, h2)).toBe(0);
    expect(identify(g, component(g, o))).toBe('h2o');
  });

  test('carbon meeting oxygen gas takes both: carbon dioxide', () => {
    for (const first of [0, 1]) {
      const [g, [c, o1, o2]] = make('COO');
      meet(g, o1, o2);
      expect(meet(g, ...(first ? [o2, c] : [c, o1])).kind).toBe('share');
      expect(identify(g, component(g, c))).toBe('co2');
      expect(orderBetween(g, o1, o2)).toBe(0);
    }
  });

  test('too few hands only loosen a closed pair, and nothing takes N≡N apart', () => {
    const [g, [o1, o2, o3]] = make('OOO');
    meet(g, o1, o2);
    expect(meet(g, o3, o1).kind).toBe('loosen');
    const [g2, [n1, n2, c]] = make('NNC');
    meet(g2, n1, n2);
    expect(meet(g2, c, n1).kind).toBe('loosen');
    expect(orderBetween(g2, n1, n2)).toBe(2);
    const [g3, [c2, o4, o5, h]] = make('COOH');
    meet(g3, c2, h); meet(g3, o4, o5);
    expect(meet(g3, c2, o4).kind).toBe('loosen');
  });

  test('one free hand is not enough to take H-H', () => {
    const [g, [h1, h2, o, h3]] = make('HHOH');
    meet(g, o, h3); meet(g, h1, h2);
    expect(meet(g, o, h1)).toBeNull();
  });

  test('full single holds are left alone, and atoms in one molecule make no ring', () => {
    const [g, [o, h1, h2, h3]] = make('OHHH');
    meet(g, o, h1); meet(g, o, h2);
    expect(meet(g, h3, o)).toBeNull();
    const [g2, [a, b, c]] = make('CCC');
    meet(g2, a, b);
    setOrder(g2, a, b, 1); meet(g2, b, c);
    expect(meeting(g2, a, c)).toBeNull();
  });
});

describe('pulling apart', () => {
  test('lets go, and neighbours with a spare hand each take it up', () => {
    const [g, [o1, o2, h1, h2]] = make('OOHH');
    meet(g, o1, h1); meet(g, o2, h2); meet(g, o1, o2);
    expect(identify(g, component(g, o1))).toBe('h2o2');
    breakBond(g, o1, h1);
    expect(orderBetween(g, o1, o2)).toBe(1);
    breakBond(g, o2, h2);
    expect(identify(g, component(g, o1))).toBe('o2');
  });

  test('breaking a hold that is not there does nothing', () => {
    const [g, [a, b]] = make('HH');
    expect(breakBond(g, a, b)).toBe(false);
  });
});

describe('recognition is by structure', () => {
  const build = (els, holds) => {
    const [g, ids] = make(els);
    holds.forEach(([i, j, o]) => setOrder(g, ids[i], ids[j], o));
    return identify(g, component(g, ids[0]));
  };

  test.each(Object.entries(KNOWN))('%s', (key, [els, holds]) => {
    expect(build(els, holds)).toBe(key);
  });

  test('dimethyl ether has the atoms of ethanol but is identified separately', () => {
    expect(build('COCHHHHHH', [[0, 1, 1], [1, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1], [2, 6, 1], [2, 7, 1], [2, 8, 1]])).toBe('dimethylEther');
  });

  test('a free hand means not yet; other complete shapes have no name', () => {
    expect(build('OH', [[0, 1, 1]])).toBeNull();
    expect(build('H' + 'O'.repeat(21) + 'H', Array.from({length:22},(_,i)=>[i,i+1,1]))).toBeNull();
  });
});

describe('every molecule can be built in every order of joining', () => {
  function* orders(list) {
    if (list.length < 2) { yield list; return; }
    for (let i = 0; i < list.length; i++) {
      for (const rest of orders([...list.slice(0, i), ...list.slice(i + 1)])) yield [list[i], ...rest];
    }
  }

  test.each(Object.entries(KNOWN))('%s: bringing its atoms together, pair by pair', (key, [els, holds]) => {
    let failed = 0, tried = 0;
    for (const order of orders(holds)) {
      tried++;
      const [g, ids] = make(els);
      let waiting = order;
      for (let pass = 0; pass < 3 && waiting.length; pass++) {
        waiting = waiting.filter(([i, j]) => !meet(g, ids[i], ids[j]) && !component(g, ids[i]).includes(ids[j]));
      }
      if (identify(g, component(g, ids[0])) !== key) failed++;
    }
    expect(tried).toBeGreaterThan(0);
    expect({ key, failed }).toEqual({ key, failed: 0 });
  });

  const reach = (key, steps) => {
    const [els] = KNOWN[key];
    const [g, ids] = make(els);
    for (const [op, i, j] of steps) {
      if (op === 'pull') expect(breakBond(g, ids[i], ids[j])).toBe(true);
      else expect(meet(g, ids[i], ids[j])).not.toBeNull();
    }
    return identify(g, component(g, ids[0]));
  };
  const m = (i, j) => ['meet', i, j];

  test('hydrogen peroxide from an oxygen molecule', () => {
    expect(reach('h2o2', [m(0, 1), m(2, 0), m(3, 1)])).toBe('h2o2');
  });

  test('ethylene from a triple-held pair of carbons, hydrogens put on either side first', () => {
    expect(reach('c2h4', [m(0, 1), m(2, 0), m(3, 1), m(4, 0), m(5, 1)])).toBe('c2h4');
  });

  test('ethanol from ethylene: one more hydrogen loosens the double hold', () => {
    expect(reach('ethanol', [m(0, 1), m(3, 0), m(4, 0), m(6, 1), m(7, 1), m(5, 0), m(2, 1), m(8, 2)])).toBe('ethanol');
  });

  test('water and ammonia and methane from hydrogen molecules', () => {
    expect(reach('h2o', [m(1, 2), m(0, 1)])).toBe('h2o');
    expect(reach('nh3', [m(1, 2), m(0, 1), m(0, 3)])).toBe('nh3');
    expect(reach('ch4', [m(1, 2), m(3, 4), m(0, 1), m(0, 3)])).toBe('ch4');
  });

  test('carbon dioxide from an oxygen molecule', () => {
    expect(reach('co2', [m(1, 2), m(0, 1)])).toBe('co2');
  });
});

describe('invariants under random play', () => {
  test('never more holds than hands, always symmetric, 1-3, no rings', () => {
    let seed = 7;
    const rand = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const g = createGraph();
    for (let step = 0; step < 20000; step++) {
      const ids = [...g.atoms.keys()];
      const pick = () => ids[rand(ids.length)];
      const what = rand(10);
      if (ids.length < 2 || (what === 0 && ids.length < 24)) addAtom(g, 'HHHOONCC'[rand(8)]);
      else if (what === 1) removeAtom(g, pick());
      else if (what < 4) {
        const a = pick(), n = [...g.atoms.get(a).bonds.keys()];
        if (n.length) breakBond(g, a, n[rand(n.length)]);
      } else meet(g, pick(), pick());

      if (step % 20) continue;
      for (const a of g.atoms.values()) {
        expect(freeHands(g, a.id)).toBeGreaterThanOrEqual(0);
        expect(freeHands(g, a.id)).toBeLessThanOrEqual(VALENCE[a.el]);
        for (const [b, o] of a.bonds) {
          expect(g.atoms.get(b).bonds.get(a.id)).toBe(o);
          expect([1, 2, 3]).toContain(o);
        }
      }
      for (const ids2 of components(g)) {
        const holds = ids2.reduce((s, i) => s + g.atoms.get(i).bonds.size, 0) / 2;
        expect(holds).toBe(ids2.length - 1);
        expect(typeof isComplete(g, ids2)).toBe('boolean');
      }
    }
  });
});

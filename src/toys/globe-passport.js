/**
 * Globe "passport": the countries a child has visited (selected) this time.
 * Deliberately a keepsake, not a collection: it has no total, is never saved,
 * and starts blank each time the globe is opened.
 */
const LEARN_KEY = 'toddletoy_globe_learned_v1';

export class Passport {
  /** @param storage object with getItem/setItem (may throw); only remembers that the gesture hint was understood */
  constructor(storage) {
    this.storage = storage;
    this.visited = new Set();
  }

  /** Visited country keys, in the order they were visited. */
  list() { return [...this.visited]; }

  stamp(key) { if (key && typeof key === 'string') this.visited.add(key); }

  clear() { this.visited.clear(); }

  /** Has the child already learned to drag and tap (so the ghost-hand can stop)? */
  isLearned() { try { return this.storage.getItem(LEARN_KEY) === '1'; } catch (_) { return false; } }
  markLearned() { try { this.storage.setItem(LEARN_KEY, '1'); } catch (_) { /* will hint again */ } }
}

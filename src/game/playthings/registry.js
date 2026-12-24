/**
 * The playthings (see Playthings.js for the module contract). One factory per module:
 *   (playthings) => module
 * Order is priority: the first module that says yes wins (fits/drop, fling, tap, pointerDown).
 * Add your module with one import and one entry.
 */
import { createBasket } from './basket.js';

export const REGISTRY = [createBasket];

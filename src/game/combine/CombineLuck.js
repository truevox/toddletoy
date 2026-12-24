/**
 * CombineLuck - the two gentle nudges that make combining last longer: while a
 * letter chunk is on screen new taps favour letters that extend it, and things a
 * child made (or still needs) are kept longer than things a tap made. Things that react,
 * and partners waiting for each other, get a while too (playthings/SpawnLuck.js).
 */
import { toyKeepMs } from '../playthings/SpawnLuck.js';

export const LETTER_SHARE = 0.45;     // random spawns that become a letter while a chunk waits
export const WANTED_SHARE = 0.65;     // random letters that extend a chunk
export const MADE_KEEP_MS = 60000;
export const LETTER_KEEP_MS = 30000;

export const isChunk = (obj) => !!(obj && obj.type === 'letter' && obj.itemData && obj.itemData.chunk);
const isSingleLetter = (obj) => !!(obj && obj.type === 'letter' && !isChunk(obj));

export function chunksOf(scene) {
    return (scene.objects || []).filter(o => o && o.active !== false && isChunk(o));
}

export function wantedFor(controller, chunks = chunksOf(controller.scene)) {
    if (!chunks.length || !controller.enabled()) return [];
    return controller.rules.wantedLetters(chunks.map(c => String(c.itemData.value)), controller.context()) || [];
}

function letterTypes(scene) {
    const config = scene.configManager && scene.configManager.getConfig();
    const content = (config && config.content) || {};
    return ['uppercaseLetters', 'lowercaseLetters'].filter(t => content[t] && content[t].enabled && content[t].weight > 0);
}

/** A letter spawn type instead of the usual weighted pick, or null. */
export function luckySpawnType(controller) {
    if (!controller.enabled()) return null;
    const types = letterTypes(controller.scene);
    const chunks = chunksOf(controller.scene);
    if (!types.length || !chunks.length || controller.random() >= LETTER_SHARE) return null;
    const lower = chunks[chunks.length - 1].itemData.case === 'lower';
    return types.find(t => (t === 'lowercaseLetters') === lower) || types[0];
}

/** A letter item that extends a chunk on screen, or null to pick at random as usual. */
export function luckyLetter(controller, spawnType) {
    const wanted = wantedFor(controller);
    if (!wanted.length || controller.random() >= WANTED_SHARE) return null;
    const value = String(wanted[Math.floor(controller.random() * wanted.length)]);
    const upper = spawnType !== 'lowercaseLetters';
    const text = upper ? value.toUpperCase() : value.toLowerCase();
    const things = controller.scene.thingsData;
    const found = ((things && things.letters) || []).find(l => l.value === text && l.case === (upper ? 'upper' : 'lower'));
    return found ? { ...found, type: 'letter' } : null;
}

/** Auto-cleanup age limit for one object (never shorter than the parent's setting). */
export function keepFor(obj, baseMs, chunkOnScreen, onScreen) {
    if (obj.made) return Math.max(baseMs, MADE_KEEP_MS);
    if (chunkOnScreen && isSingleLetter(obj)) return Math.max(baseMs, LETTER_KEEP_MS);
    return Math.max(baseMs, toyKeepMs(obj, onScreen));
}

/** A loaded basket or a topped pizza: other things are inside it. */
export const holdsThings = (obj) => !!(obj.basketItems?.length || obj.pizzaToppings?.length);

/** Screen-capacity order: 0 goes first, then letters a chunk is waiting for, made things, holders. */
export function evictionRank(obj, wanted) {
    if (holdsThings(obj)) return 3;
    if (obj.made) return 2;
    if (isSingleLetter(obj) && wanted.has(String(obj.itemData && obj.itemData.value).toUpperCase())) return 1;
    return 0;
}

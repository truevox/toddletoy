/**
 * The only link between the sandbox and the discovery book: listens for
 * 'discovery' events, keeps objects clear of the button, and pauses the game
 * while the book is open.
 */
import emojisBundled from '../../../public/emojis.json';
import thingsBundled from '../../../public/things.json';
import { Discoveries, buildCatalogue } from '../combine/Discoveries.js';
import { safeStorage } from '../../utils/safeStorage.js';
import { BookButton } from './BookButton.js';
import { DiscoveryBook } from './DiscoveryBook.js';
import { artFor } from './BookPages.js';
import { injectBookStyles } from './bookStyles.js';

const NEWEST_KEPT = 3;
/** Canvas px kept clear for both corner buttons when the DOM cannot be measured. */
export const BOOK_KEEP_OUT_HEIGHT = 112;

export function installDiscoveryBook(scene, deps = {}) {
    injectBookStyles();
    scene.discoveries ??= new Discoveries(safeStorage);
    // Always read through the scene: whoever owns the store may set it after this runs
    const discoveries = { has: (page, key) => scene.discoveries.has(page, key) };
    const catalogue = deps.buildCatalogue || buildCatalogue;
    const newest = new Set();
    // Only /toy shows the button: the scene may finish booting after the parent has left
    let active = window.location.pathname === '/toy';
    let pausedByBook = false;

    const codes = () => {
        const list = scene.configManager?.getLanguages?.()?.enabled?.map(l => l.code) || [];
        return list.length ? list : ['en'];
    };

    const touchAll = () => {
        const now = Date.now();
        (scene.objects || []).forEach(o => { if (o) o.lastTouchedTime = now; });
    };

    const onOpen = () => {
        scene.sceneInputHandler?.cancelAllPointers?.();
        scene.inputManager?.clearHeldKeys?.();
        scene.inputManager?.setInputPaused?.(true);
        scene.speechManager?.cancelSpeech?.();
        scene.audioManager?.stopAllTones?.();
        pausedByBook = !scene.scene.isPaused();
        if (pausedByBook) scene.scene.pause();
    };

    const onClose = ({ resume }) => {
        touchAll();
        if (!resume) return;
        scene.inputManager?.setInputPaused?.(false);
        if (pausedByBook) scene.scene.resume();
    };

    const book = new DiscoveryBook({
        configManager: scene.configManager,
        discoveries,
        newest,
        getCodes: codes,
        getPages: () => catalogue({
            languages: codes(),
            emojis: scene.emojiData || emojisBundled,
            things: scene.thingsData || thingsBundled,
        }),
        onOpen,
        onClose,
    });
    const button = new BookButton({ onOpen: () => book.open() });

    // The sandbox honours one keep-out rectangle, so grow the exit button's downwards
    const ownMethod = Object.prototype.hasOwnProperty.call(scene, 'updateKeepOutRects');
    const original = scene.updateKeepOutRects;
    const extend = () => {
        const rect = scene.keepOutRects?.[0];
        if (!rect || !button.visible) return;
        const bottom = button.el.getBoundingClientRect().bottom;
        rect.height = Math.max(rect.height, BOOK_KEEP_OUT_HEIGHT, Math.ceil(bottom) + 8);
    };
    scene.updateKeepOutRects = function updateKeepOutRects() {
        original?.call(scene);
        extend();
    };

    const refresh = () => {
        const show = active && scene.discoveries.count > 0 && !scene.gridMode?.enabled;
        const changed = show !== button.visible;
        if (show) button.show(); else button.hide();
        if (!changed) return;
        scene.updateKeepOutRects();
        scene.softPhysics?.wake?.();
        if (show) (scene.objects || []).forEach(o => scene.keepObjectInBounds?.(o));
    };

    const onDiscovery = ({ page, key, isNew, item } = {}) => {
        if (!isNew) return;
        newest.add(`${page}:${key}`);
        if (newest.size > NEWEST_KEPT) newest.delete(newest.values().next().value);
        refresh();
        button.celebrate(item ? artFor(item) : null);
    };

    // Coming back from the background resumes the scene; keep it asleep under the book
    const onVisibility = () => {
        if (!document.hidden && book.isOpen && !scene.scene.isPaused()) {
            pausedByBook = true;
            scene.scene.pause();
        }
    };

    const controller = {
        book,
        button,
        enter() { active = true; refresh(); },
        leave() {
            active = false;
            book.close({ resume: false });
            refresh();
        },
        destroy() {
            book.close({ resume: false });
            scene.events.off('discovery', onDiscovery);
            document.removeEventListener('visibilitychange', onVisibility);
            button.destroy();
            if (ownMethod) scene.updateKeepOutRects = original;
            else delete scene.updateKeepOutRects;
            if (scene.discoveryBook === controller) delete scene.discoveryBook;
        },
    };

    scene.events.on('discovery', onDiscovery);
    document.addEventListener('visibilitychange', onVisibility);
    scene.discoveryBook = controller;
    refresh();
    return controller;
}

/**
 * The only link between the sandbox and the scrapbook: listens for
 * 'combined' events, keeps objects clear of the button, and pauses the game
 * while the book is open.
 */
import { Scrapbook } from './Scrapbook.js';
import { BookButton } from './BookButton.js';
import { ScrapbookView } from './ScrapbookView.js';
import { injectBookStyles } from './bookStyles.js';

/** Canvas px kept clear for both corner buttons when the DOM cannot be measured. */
export const BOOK_KEEP_OUT_HEIGHT = 112;

export function installScrapbook(scene) {
    injectBookStyles();
    const made = new Scrapbook();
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

    const book = new ScrapbookView({
        configManager: scene.configManager,
        getMade: () => made.list(),
        getCodes: codes,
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
        const show = active && !made.isEmpty && !scene.gridMode?.enabled;
        const changed = show !== button.visible;
        if (show) button.show(); else button.hide();
        if (!changed) return;
        scene.updateKeepOutRects();
        scene.softPhysics?.wake?.();
        if (show) (scene.objects || []).forEach(o => scene.keepObjectInBounds?.(o));
    };

    // Quiet on purpose: the combination is the event, not its entry in a book
    const onCombined = (entry) => {
        made.add(entry);
        refresh();
    };

    // Coming back from the background resumes the scene; keep it asleep under the book
    const onVisibility = () => {
        if (!document.hidden && book.isOpen && !scene.scene.isPaused()) {
            pausedByBook = true;
            scene.scene.pause();
        }
    };

    const controller = {
        made,
        book,
        button,
        /** The sandbox was opened: a new visit starts with an empty scrapbook. */
        enter() { active = true; made.clear(); refresh(); },
        leave() {
            active = false;
            book.close({ resume: false });
            refresh();
        },
        destroy() {
            book.close({ resume: false });
            scene.events.off('combined', onCombined);
            document.removeEventListener('visibilitychange', onVisibility);
            button.destroy();
            if (ownMethod) scene.updateKeepOutRects = original;
            else delete scene.updateKeepOutRects;
            if (scene.scrapbook === controller) delete scene.scrapbook;
        },
    };

    scene.events.on('combined', onCombined);
    document.addEventListener('visibilitychange', onVisibility);
    scene.scrapbook = controller;
    refresh();
    return controller;
}

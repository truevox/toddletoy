import { createToyAccess } from '../src/modes/ToyAccess.js';
import { ToyModeSelector } from '../src/modes/ToyModeSelector.js';

const extras = ['orrery', 'atoms', 'music', 'light', 'magnet', 'marble', 'building', 'water', 'machine'];
const all = ['sandbox', 'orrery', 'globe', 'atoms', 'music', 'light', 'magnet', 'marble', 'sand', 'building', 'water', 'machine'];

describe('Free / Plus toy catalog', () => {
    test('the live preview is unchanged; unknown modes are unavailable', () => {
        const access = createToyAccess();
        expect(access.availableModes()).toEqual(all);
        expect(access.canOpen('unknown')).toBe(false);
        expect(all.filter(access.isTemporaryFree)).toEqual(extras);
        expect(access.isTemporaryFree('unknown')).toBe(false);
    });
    test('commercial Free always has the full Play, Globe and Sand tables', () => {
        const access = createToyAccess({ preview: false });
        expect(access.availableModes()).toEqual(['sandbox', 'globe', 'sand']);
        expect(access.canOpen('sandbox')).toBe(true);
        expect(access.canOpen('globe')).toBe(true);
        expect(access.canOpen('sand')).toBe(true);
        expect(all.some(access.isTemporaryFree)).toBe(false);
        extras.forEach(mode => expect(access.canOpen(mode)).toBe(false));
    });
    test('verified Plus provides all current toys without a second tier within Sandbox', () => {
        expect(createToyAccess({ preview: false, plusOwned: true }).availableModes()).toEqual(all);
        expect(all.some(createToyAccess({plusOwned:true}).isTemporaryFree)).toBe(false);
        expect(createToyAccess({ preview: false, plusOwned: 'true' }).availableModes()).toEqual(['sandbox', 'globe', 'sand']);
    });
    test('restricted selector hides unavailable toys, offers no sales prompts and prevents programmatic launch', () => {
        document.body.innerHTML = '';
        const router = { navigate: jest.fn(), allowToyAccess: jest.fn() };
        const selector = new ToyModeSelector(router, { shouldSkipConfig: () => false }, createToyAccess({ preview: false }));
        selector.show();
        expect(document.querySelectorAll('.toy-card')).toHaveLength(3);
        expect(document.querySelector('.toy-card').getAttribute('aria-label')).toMatch(/^Play Table\./);
        expect(document.body.textContent).toContain('Part of the Bitstream Family');
        expect(document.body.textContent).not.toMatch(/buy|unlock|purchase|\$4\.99/i);
        extras.forEach(mode => selector._selectMode(mode));
        expect(router.navigate).not.toHaveBeenCalled();
        selector._selectMode('sandbox');
        expect(router.navigate).toHaveBeenCalledWith('/config');
        selector.destroy();
    });
});

// Exercise actual route registration, including direct URLs and history.
jest.mock('../src/config/ConfigScreen.js', () => ({
    ConfigScreen: jest.fn().mockImplementation(() => ({ show: jest.fn(), hide: jest.fn() }))
}));
import { AppRoutes } from '../src/routes/routes.js';

describe('Restricted app routes', () => {
    test.each(extras)('direct /%s cannot bypass unavailable toy', mode => {
        document.body.innerHTML = '';
        window.history.replaceState({}, '', '/' + mode);
        const app = new AppRoutes(createToyAccess({ preview: false }));
        expect(window.location.pathname).toBe('/');
        expect(app.currentScreen).toBe('selector');
        expect(document.querySelectorAll('.toy-card')).toHaveLength(3);
        expect(document.querySelector('.toy-card').getAttribute('aria-label')).toMatch(/^Play Table\./);
        app.router.navigate('/' + mode);
        expect(window.location.pathname).toBe('/');
        expect(app.currentScreen).toBe('selector');
    });
});

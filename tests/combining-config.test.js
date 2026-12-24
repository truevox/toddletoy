jest.mock('../src/config/ConfigScreen.css', () => ({}));
jest.mock('../src/config/HelpSystem.css', () => ({}));
jest.mock('../src/config/DocumentationStyles.css', () => ({}));

import { ConfigManager } from '../src/config/ConfigManager.js';
import { ConfigScreen } from '../src/config/ConfigScreen.js';

describe('the "Things react to each other" switch', () => {
    beforeEach(() => { localStorage.clear(); localStorage.setItem('toddletoy-seen-onboarding', 'true'); document.body.innerHTML = ''; });
    const open = () => {
        const manager = new ConfigManager();
        const screen = new ConfigScreen(manager, { allowToyAccess() {}, navigate() {} });
        screen.show();
        return { manager, box: document.querySelector('#combining-enabled') };
    };

    test('is on by default, also for settings saved before it existed', () => {
        localStorage.setItem('toddleToyConfig', JSON.stringify({ advanced: { skipConfig: false } }));
        const { manager, box } = open();
        expect(manager.getConfig().advanced.combining.enabled).toBe(true);
        expect(box.checked).toBe(true);
    });

    test('is saved when switched off and comes back off', () => {
        const { box } = open();
        box.checked = false;
        box.dispatchEvent(new Event('change', { bubbles: true }));
        document.body.innerHTML = '';
        const again = open();
        expect(again.manager.getConfig().advanced.combining.enabled).toBe(false);
        expect(again.box.checked).toBe(false);
    });

    test('reset to defaults switches it back on', () => {
        const { manager } = open();
        manager.getConfig().advanced.combining.enabled = false;
        manager.resetToDefaults();
        expect(manager.getConfig().advanced.combining.enabled).toBe(true);
    });
});

describe('what the switch says', () => {
    test('is "Things react to each other", with the same id and saved key', () => {
        localStorage.clear();
        localStorage.setItem('toddletoy-seen-onboarding', 'true');
        document.body.innerHTML = '';
        new ConfigScreen(new ConfigManager(), { allowToyAccess() {}, navigate() {} }).show();
        const label = document.querySelector('#combining-enabled').closest('label');
        expect(label.textContent).toContain('Things react to each other');
    });
});

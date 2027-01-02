/**
 * Route definitions for the toddler toy application
 */
import { Router } from './Router.js';
import { safeStorage } from '../utils/safeStorage.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { ConfigScreen } from '../config/ConfigScreen.js';
import { ToyModeSelector } from '../modes/ToyModeSelector.js';
import { createToyAccess } from '../modes/ToyAccess.js';
import { ParentExitButton } from '../ui/ParentExitButton.js';

export class AppRoutes {
    constructor(toyAccess = createToyAccess()) {
        this.toyAccess = toyAccess;
        this.router = new Router();
        this.configManager = new ConfigManager();

        // Screens / toys
        this.modeSelector = null;
        this.configScreen = null;
        this.game = null;
        this.orreryToy = null;
        this.globeToy = null;
        this.atomsToy = null;
        this.musicToy = null;
        this.lightToy = null;
        this.magnetToy = null;
        this.marbleToy = null;
        this.sandToy = null;
        this.buildingToy = null;
        this.waterToy = null;
        this.machineToy = null;
        this.parentExit = null; // hold-to-exit corner control, shown only on the sandbox toy
        // Cached GlobeToy class from lazy import (instance-scoped, not module-level)
        this._GlobeToyClass = null;
        this._OrreryToyClass = null;
        this._AtomsToyClass = null;
        this._gameModulePromise = null;

        this.currentScreen = null;

        this.setupRoutes();
        this.router.init();
    }

    setupRoutes() {
        // Root: toy mode selector (new entry point)
        this.router.addRoute('/', () => {
            this.showModeSelector();
        });

        // Config screen (was previously '/')
        this.router.addRoute('/config', () => {
            this.showConfigScreen();
        });

        // Main sandbox toy – only accessible after going through /config
        this.router.addRoute('/toy', () => {
            if (!this.router.isToyAccessAllowed()) {
                console.log('Direct toy access denied, redirecting to mode selector');
                this.router.replace('/');
                return;
            }
            this.showToyScreen();
        });

        // Orrery solar-system toy
        this.router.addRoute('/orrery', () => {
            if (!this.toyAccess.canOpen('orrery')) {
                this.router.replace('/');
                return;
            }
            this.showOrreryScreen();
        });

        // Globe toy
        this.router.addRoute('/globe', () => {
            if (!this.toyAccess.canOpen('globe')) {
                this.router.replace('/');
                return;
            }
            this.showGlobeScreen();
        });

        // Atoms toy
        this.router.addRoute('/atoms', () => {
            if (!this.toyAccess.canOpen('atoms')) {
                this.router.replace('/');
                return;
            }
            this.showAtomsScreen();
        });

        this.router.addRoute('/music', () => {
            if (!this.toyAccess.canOpen('music')) { this.router.replace('/'); return; }
            this.showMusicScreen();
        });

        this.router.addRoute('/light', () => {
            if (!this.toyAccess.canOpen('light')) { this.router.replace('/'); return; }
            this.showLightScreen();
        });

        this.router.addRoute('/magnet', () => {
            if (!this.toyAccess.canOpen('magnet')) { this.router.replace('/'); return; }
            this.showMagnetScreen();
        });

        this.router.addRoute('/marble', () => {
            if (!this.toyAccess.canOpen('marble')) { this.router.replace('/'); return; }
            this.showMarbleScreen();
        });

        this.router.addRoute('/sand', () => {
            if (!this.toyAccess.canOpen('sand')) { this.router.replace('/'); return; }
            this.showSandScreen();
        });

        this.router.addRoute('/building', () => {
            if (!this.toyAccess.canOpen('building')) { this.router.replace('/'); return; }
            this.showBuildingScreen();
        });

        this.router.addRoute('/water', () => {
            if (!this.toyAccess.canOpen('water')) { this.router.replace('/'); return; }
            this.showWaterScreen();
        });

        this.router.addRoute('/machine', () => {
            if (!this.toyAccess.canOpen('machine')) { this.router.replace('/'); return; }
            this.showMachineScreen();
        });

        // Admin: force-show config with admin flag
        this.router.addRoute('/admin', () => {
            this.showConfigScreen(true, true);
        });
    }

    // ── Mode Selector ────────────────────────────────────────────────────────
    showModeSelector() {
        this.hideCurrentScreen();

        if (!this.modeSelector) {
            this.modeSelector = new ToyModeSelector(this.router, this.configManager, this.toyAccess);
        }

        this.modeSelector.show();
        this.currentScreen = 'selector';
        document.title = 'ToddleToy';
    }

    // ── Config Screen ────────────────────────────────────────────────────────
    showConfigScreen(forceShow = false, isAdmin = false) {
        console.log('showConfigScreen called, forceShow:', forceShow);

        // Honour "skip config" preference – jump straight to toy
        if (!forceShow && this.configManager.shouldSkipConfig()) {
            console.log('Skipping config, redirecting to toy');
            this.router.allowToyAccess();
            this.router.replace('/toy');
            return;
        }

        this.hideCurrentScreen();

        if (!this.configScreen) {
            this.configScreen = new ConfigScreen(this.configManager, this.router);
        }

        this.configScreen.show(isAdmin);
        // Warm the game bundle while the parent reads the settings
        this.loadGameModule().catch(() => { this._gameModulePromise = null; });
        this.currentScreen = 'config';
        document.title = isAdmin ? 'ToddleToy – Admin' : 'ToddleToy – Configure';
    }

    // ── Sandbox Toy ──────────────────────────────────────────────────────────
    showToyScreen() {
        const hasConfig = safeStorage.getItem('toddleToyConfig') !== null;
        if (!hasConfig) {
            this.router.replace('/');
            return;
        }

        this.hideCurrentScreen();

        this.currentScreen = 'toy';
        document.title = 'ToddleToy – Play Table';
        this.showParentExit();

        if (this.game) {
            const scene = this.getGameScene();
            if (scene && scene.inputManager && scene.inputManager.setInputPaused) scene.inputManager.setInputPaused(false);
            if (scene && scene.scene && scene.scene.isPaused()) scene.scene.resume();
            this.resetToyState();
            // Pick up settings changed since the toy was last entered
            if (scene && scene.autoCleanupManager) scene.autoCleanupManager.updateAutoCleanupConfig();
            if (scene && scene.scrapbook) scene.scrapbook.enter();
            return;
        }

        // The game engine is a large chunk; it is fetched the first time the
        // sandbox is opened (and warmed up from the config screen).
        this.loadGameModule().then((GameClass) => {
            // The user may have left, or a second navigation may have won the race
            if (this.game || this.currentScreen !== 'toy') return;
            this.game = new GameClass(this.configManager);
        }).catch((err) => {
            console.error('Sandbox failed to load:', err);
            this._gameModulePromise = null;
            if (this.currentScreen === 'toy') this.router.navigate('/');
        });
    }

    /** Lazy-load the Phaser game bundle once */
    loadGameModule() {
        if (!this._gameModulePromise) {
            this._gameModulePromise = import('../game.js').then((mod) => mod.ToddlerToyGame);
        }
        return this._gameModulePromise;
    }

    // ── Parent exit (hold-to-exit) ───────────────────────────────────────────
    showParentExit() {
        if (!this.parentExit) {
            this.parentExit = new ParentExitButton({ onExit: () => this.exitToy() });
        }
        this.parentExit.show();
    }

    /** Deliberate parent exit from the sandbox back to the toy selector */
    exitToy() {
        if (this.currentScreen !== 'toy') return;
        // Stop tones/speech and clear objects so nothing keeps playing behind the selector
        this.resetToyState();
        // Programmatic navigation to a registered route unlocks the toy in Router.handleRouteChange
        this.router.navigate('/');
    }

    // ── Orrery ───────────────────────────────────────────────────────────────
    async showOrreryScreen() {
        this.hideCurrentScreen();
        // Set immediately so a quick navigation away is handled correctly
        this.currentScreen = 'orrery';
        document.title = 'ToddleToy – Space Table';

        if (!this.orreryToy) {
            // Lazy-load: keeps the toy's code out of the entry chunk
            if (!this._OrreryToyClass) {
                try {
                    const mod = await import('../toys/OrreryToy.js');
                    this._OrreryToyClass = mod.OrreryToy;
                } catch (err) {
                    console.error('OrreryToy failed to load:', err);
                    this.router.replace('/');
                    return;
                }
            }
            // Guard: user may have navigated away while the import was in flight
            if (this.router.getCurrentRoute() !== '/orrery') return;
            if (!this.orreryToy) this.orreryToy = new this._OrreryToyClass(this.router, this.configManager);
        }

        if (this.router.getCurrentRoute() !== '/orrery') return;
        this.orreryToy.show();
    }

    // ── Globe ────────────────────────────────────────────────────────────────
    async showGlobeScreen() {
        this.hideCurrentScreen();

        if (!this.globeToy) {
            // Lazy-load so missing file doesn't crash startup
            if (!this._GlobeToyClass) {
                try {
                    const mod = await import('../toys/GlobeToy.js');
                    this._GlobeToyClass = mod.GlobeToy;
                } catch (err) {
                    console.error('GlobeToy failed to load:', err);
                    this.router.replace('/');
                    return;
                }
            }
            // Guard: user may have navigated away while the import was in-flight
            if (this.router.getCurrentRoute() !== '/globe') return;
            this.globeToy = new this._GlobeToyClass(this.router, this.configManager);
        }

        this.globeToy.show();
        this.currentScreen = 'globe';
        document.title = 'ToddleToy – Globe Table';
    }

    // ── Atoms ────────────────────────────────────────────────────────────────
    async showAtomsScreen() {
        this.hideCurrentScreen();
        this.currentScreen = 'atoms';
        document.title = 'ToddleToy – Atomic Table';

        if (!this.atomsToy) {
            if (!this._AtomsToyClass) {
                try {
                    const mod = await import('../toys/atoms/AtomsToy.js');
                    this._AtomsToyClass = mod.AtomsToy;
                } catch (err) {
                    console.error('AtomsToy failed to load:', err);
                    this.router.replace('/');
                    return;
                }
            }
            if (this.router.getCurrentRoute() !== '/atoms') return;
            if (!this.atomsToy) this.atomsToy = new this._AtomsToyClass(this.router, this.configManager);
        }

        if (this.router.getCurrentRoute() !== '/atoms') return;
        this.atomsToy.show();
    }

    async showMusicScreen() {
        this.hideCurrentScreen();
        this.currentScreen = 'music';
        document.title = 'ToddleToy – Music Table';
        try {
            if (!this.musicToy) {
                const { MusicTable } = await import('../toys/music/MusicTable.js');
                if (this.router.getCurrentRoute() !== '/music') return;
                if (!this.musicToy) this.musicToy = new MusicTable(this.router, this.configManager);
            }
            if (this.router.getCurrentRoute() === '/music') this.musicToy.show();
        } catch (err) {
            console.error('Music Table failed to load:', err);
            if (this.router.getCurrentRoute() === '/music') this.router.replace('/');
        }
    }

    async showLightScreen() {
        this.hideCurrentScreen();
        this.currentScreen = 'light';
        document.title = 'ToddleToy – Light Table';
        try {
            if (!this.lightToy) {
                const { LightTable } = await import('../toys/light/LightTable.js');
                if (this.router.getCurrentRoute() !== '/light') return;
                if (!this.lightToy) this.lightToy = new LightTable(this.router);
            }
            if (this.router.getCurrentRoute() === '/light') this.lightToy.show();
        } catch (err) {
            console.error('Light Table failed to load:', err);
            if (this.router.getCurrentRoute() === '/light') this.router.replace('/');
        }
    }

    async showMagnetScreen() {
        this.hideCurrentScreen();
        this.currentScreen = 'magnet';
        document.title = 'ToddleToy – Magnet Table';
        try {
            if (!this.magnetToy) {
                const { MagnetTable } = await import('../toys/magnet/MagnetTable.js');
                if (this.router.getCurrentRoute() !== '/magnet') return;
                if (!this.magnetToy) this.magnetToy = new MagnetTable(this.router, this.configManager);
            }
            if (this.router.getCurrentRoute() === '/magnet') this.magnetToy.show();
        } catch (err) {
            console.error('Magnet Table failed to load:', err);
            if (this.router.getCurrentRoute() === '/magnet') this.router.replace('/');
        }
    }

    async showMarbleScreen() {
        this.hideCurrentScreen();
        this.currentScreen = 'marble';
        document.title = 'ToddleToy – Marble Table';
        try {
            if (!this.marbleToy) {
                const { MarbleTable } = await import('../toys/marble/MarbleTable.js');
                if (this.router.getCurrentRoute() !== '/marble') return;
                if (!this.marbleToy) this.marbleToy = new MarbleTable(this.router, this.configManager);
            }
            if (this.router.getCurrentRoute() === '/marble') this.marbleToy.show();
        } catch (err) {
            console.error('Marble Table failed to load:', err);
            if (this.router.getCurrentRoute() === '/marble') this.router.replace('/');
        }
    }

    async showSandScreen() {
        this.hideCurrentScreen();
        this.currentScreen = 'sand';
        document.title = 'ToddleToy – Sand Table';
        try {
            if (!this.sandToy) {
                const { SandTable } = await import('../toys/sand/SandTable.js');
                if (this.router.getCurrentRoute() !== '/sand') return;
                if (!this.sandToy) this.sandToy = new SandTable(this.router, this.configManager);
            }
            if (this.router.getCurrentRoute() === '/sand') this.sandToy.show();
        } catch (err) {
            console.error('Sand Table failed to load:', err);
            if (this.router.getCurrentRoute() === '/sand') this.router.replace('/');
        }
    }

    async showBuildingScreen() {
        this.hideCurrentScreen();
        this.currentScreen = 'building';
        document.title = 'ToddleToy – Building Table';
        try {
            if (!this.buildingToy) {
                const { BuildingTable } = await import('../toys/building/BuildingTable.js');
                if (this.router.getCurrentRoute() !== '/building') return;
                if (!this.buildingToy) this.buildingToy = new BuildingTable(this.router, this.configManager);
            }
            if (this.router.getCurrentRoute() === '/building') this.buildingToy.show();
        } catch (err) {
            console.error('Building Table failed to load:', err);
            if (this.router.getCurrentRoute() === '/building') this.router.replace('/');
        }
    }

    async showWaterScreen() {
        this.hideCurrentScreen();
        this.currentScreen = 'water';
        document.title = 'ToddleToy – Water Table';
        try {
            if (!this.waterToy) {
                const { WaterTable } = await import('../toys/water/WaterTable.js');
                if (this.router.getCurrentRoute() !== '/water') return;
                if (!this.waterToy) this.waterToy = new WaterTable(this.router, this.configManager);
            }
            if (this.router.getCurrentRoute() === '/water') this.waterToy.show();
        } catch (err) {
            console.error('Water Table failed to load:', err);
            if (this.router.getCurrentRoute() === '/water') this.router.replace('/');
        }
    }

    async showMachineScreen() {
        this.hideCurrentScreen();
        this.currentScreen = 'machine';
        document.title = 'ToddleToy – Machine Table';
        try {
            if (!this.machineToy) {
                const { MachineTable } = await import('../toys/machine/MachineTable.js');
                if (this.router.getCurrentRoute() !== '/machine') return;
                if (!this.machineToy) this.machineToy = new MachineTable(this.router);
            }
            if (this.router.getCurrentRoute() === '/machine') this.machineToy.show();
        } catch (err) {
            console.error('Machine Table failed to load:', err);
            if (this.router.getCurrentRoute() === '/machine') this.router.replace('/');
        }
    }

    // ── Helpers ──────────────────────────────────────────────────────────────
    hideCurrentScreen() {
        switch (this.currentScreen) {
            case 'selector':
                if (this.modeSelector) this.modeSelector.hide();
                break;
            case 'config':
                if (this.configScreen) this.configScreen.hide();
                break;
            case 'toy':
                if (this.parentExit) this.parentExit.hide();
                {
                    // Stop speech/tones and freeze the scene while another screen is on top
                    const scene = this.getGameScene();
                    if (scene) {
                        // Close the scrapbook and take its button away first
                        if (scene.scrapbook) scene.scrapbook.leave();
                        if (scene.speechManager) scene.speechManager.cancelSpeech();
                        if (scene.audioManager && scene.audioManager.stopAllTones) scene.audioManager.stopAllTones();
                        if (scene.inputManager && scene.inputManager.setInputPaused) scene.inputManager.setInputPaused(true);
                        if (scene.scene) scene.scene.pause();
                    }
                }
                break;
            case 'orrery':
                if (this.orreryToy) this.orreryToy.hide();
                break;
            case 'globe':
                if (this.globeToy) this.globeToy.hide();
                break;
            case 'atoms':
                if (this.atomsToy) this.atomsToy.hide();
                break;
            case 'music':
                if (this.musicToy) this.musicToy.hide();
                break;
            case 'light':
                if (this.lightToy) this.lightToy.hide();
                break;
            case 'magnet':
                if (this.magnetToy) this.magnetToy.hide();
                break;
            case 'marble':
                if (this.marbleToy) this.marbleToy.hide();
                break;
            case 'sand':
                if (this.sandToy) this.sandToy.hide();
                break;
            case 'building':
                if (this.buildingToy) this.buildingToy.hide();
                break;
            case 'water':
                if (this.waterToy) this.waterToy.hide();
                break;
            case 'machine':
                if (this.machineToy) this.machineToy.hide();
                break;
        }
    }

    /** The running Phaser GameScene, or null before the sandbox has been opened */
    getGameScene() {
        const phaserGame = this.game && this.game.gameInstance;
        if (!phaserGame || !phaserGame.scene) return null;
        return phaserGame.scene.getScene('GameScene') || null;
    }

    resetToyState() {
        const scene = this.getGameScene();
        if (scene && scene.resetToyState) scene.resetToyState();
    }

    getCurrentRoute() { return this.router.getCurrentRoute(); }
    navigate(path)    { this.router.navigate(path); }
    getConfigManager(){ return this.configManager; }
}

/**
 * MovementManager - Handles smooth object movement and positioning
 * Extracted from GameScene to follow "wide and shallow" principle
 */
import { viewSize } from './DisplayScale.js';
import { clampPositionToBounds, defaultKeepOutRects, DEFAULT_EDGE_MARGIN } from '../../positioning/BoundsClamp.js';

export class MovementManager {
    constructor(scene) {
        this.scene = scene;
        
        // Initialize smooth movement state
        this.movingObjects = new Map(); // Objects currently lerping to target positions
        this.lerpSpeed = 0.15; // Lerp interpolation speed (0.1 = slow, 0.3 = fast)
        
        console.log('MovementManager initialized');
    }

    /**
     * Linear interpolation between two values
     * @param {number} start - Starting value
     * @param {number} end - Ending value
     * @param {number} progress - Progress from 0 to 1
     * @returns {number} Interpolated value
     */
    lerp(start, end, progress) {
        return start + (end - start) * progress;
    }

    /**
     * Clamp a desired anchor position so the whole composite object (glyph,
     * labels, number-mode rows, counting rows) stays inside the visible area.
     * @returns {{x:number,y:number}}
     */
    clampPosition(obj, x, y, margin = DEFAULT_EDGE_MARGIN) {
        const scale = this.scene && this.scene.scale;
        if (!scale) return { x, y };
        const bounds = viewSize(this.scene);
        // Canvas-space rectangles objects must stay out of (default: under the parent exit button)
        const keepOut = Array.isArray(this.scene.keepOutRects) ? this.scene.keepOutRects : defaultKeepOutRects(bounds);
        return clampPositionToBounds(obj, x, y, bounds, margin, keepOut);
    }

    /**
     * Set object position and update all component positions
     * @param {Object} obj - Phaser game object
     * @param {number} x - Target X position
     * @param {number} y - Target Y position
     */
    setObjectPosition(obj, x, y) {
        if (!obj || !obj.active) return;
        
        // Set object position
        obj.setPosition(x, y);
        
        // Playthings' attachments ride along at once (physics moves things after motion is drawn)
        if (obj.attachments) this.scene.playthings?.attachments.place(obj);

        // Update all component positions using stored relative offsets
        if (obj.componentLayout) {
            // Update all language words using stored layout
            if (obj.componentLayout.allLanguageWords) {
                obj.componentLayout.allLanguageWords.forEach(langGroup => {
                    const actualWords = obj.allLanguageWords?.find(actual => 
                        actual.languageCode === langGroup.languageCode
                    )?.words || [];
                    
                    langGroup.words.forEach((layoutInfo, index) => {
                        const wordObj = actualWords[index];
                        if (wordObj && wordObj.active) {
                            // Use stored offset to maintain relative positioning
                            const newWordX = x + layoutInfo.offsetX - (wordObj.width / 2);
                            const newWordY = y + layoutInfo.offsetY;
                            wordObj.setPosition(newWordX, newWordY);
                        }
                    });
                });
            }

            // Update legacy component layout for backward compatibility
            if (obj.componentLayout.englishWords) {
                obj.englishWords?.forEach((wordObj, index) => {
                    if (wordObj && wordObj.active && obj.componentLayout.englishWords[index]) {
                        const layoutInfo = obj.componentLayout.englishWords[index];
                        const newWordX = x + layoutInfo.offsetX - (wordObj.width / 2);
                        const newWordY = y + layoutInfo.offsetY;
                        wordObj.setPosition(newWordX, newWordY);
                    }
                });
            }

            if (obj.componentLayout.spanishWords) {
                obj.spanishWords?.forEach((wordObj, index) => {
                    if (wordObj && wordObj.active && obj.componentLayout.spanishWords[index]) {
                        const layoutInfo = obj.componentLayout.spanishWords[index];
                        const newWordX = x + layoutInfo.offsetX - (wordObj.width / 2);
                        const newWordY = y + layoutInfo.offsetY;
                        wordObj.setPosition(newWordX, newWordY);
                    }
                });
            }

            // Update number mode components
            if (obj.componentLayout.numberModes) {
                obj.componentLayout.numberModes.forEach(component => {
                    if (component.object && component.object.active) {
                        component.object.setPosition(x + component.offsetX, y + component.offsetY);
                    }
                });
            }
        }
    }

    /**
     * Move object to target position with optional smooth animation
     * @param {Object} obj - Phaser game object to move
     * @param {number} targetX - Target X position
     * @param {number} targetY - Target Y position
     * @param {boolean} useSmooth - Whether to use smooth movement (default: true)
     */
    moveObjectTo(obj, targetX, targetY, useSmooth = true) {
        if (!obj || !obj.active) return;

        // Keep the whole composite object on screen
        ({ x: targetX, y: targetY } = this.clampPosition(obj, targetX, targetY));

        if (useSmooth) {
            // Store current position as start point for interpolation
            const startX = obj.x;
            const startY = obj.y;

            // Add to smooth movement queue
            this.movingObjects.set(obj.id, {
                object: obj,
                targetX: targetX,
                targetY: targetY,
                startX: startX,
                startY: startY,
                progress: 0
            });
        } else {
            // Immediate positioning (original functionality)
            this.setObjectPosition(obj, targetX, targetY);
        }
    }

    /**
     * Update all moving objects (called each frame)
     */
    updateObjectMovements() {
        for (const [objId, movement] of this.movingObjects.entries()) {
            const { object, targetX, targetY, startX, startY } = movement;
            
            if (!object.active) {
                this.movingObjects.delete(objId);
                continue;
            }
            
            movement.progress += this.lerpSpeed;
            
            if (movement.progress >= 1) {
                // Movement complete
                this.setObjectPosition(object, targetX, targetY);
                this.movingObjects.delete(objId);
            } else {
                // Interpolate position
                const currentX = this.lerp(startX, targetX, movement.progress);
                const currentY = this.lerp(startY, targetY, movement.progress);
                this.setObjectPosition(object, currentX, currentY);
            }
        }
    }

    /**
     * Check if an object is currently moving
     * @param {string} objId - Object ID
     * @returns {boolean} True if object is moving
     */
    hasMovingObject(objId) {
        return this.movingObjects.has(objId);
    }

    /**
     * Get movement information for an object
     * @param {string} objId - Object ID
     * @returns {Object|null} Movement info or null if not moving
     */
    getMovementInfo(objId) {
        return this.movingObjects.get(objId) || null;
    }

    /**
     * Clear movement animation for a specific object
     * @param {string} objId - Object ID to clear movement for
     */
    clearMovement(objId) {
        if (this.movingObjects.has(objId)) {
            this.movingObjects.delete(objId);
        }
    }

    /**
     * Clear all movement animations
     */
    clearAllMovements() {
        this.movingObjects.clear();
    }

    /**
     * Get count of currently moving objects
     * @returns {number} Number of moving objects
     */
    getMovementCount() {
        return this.movingObjects.size;
    }

    /**
     * Set lerp speed for movement animations
     * @param {number} speed - Lerp speed (0.1 = slow, 0.3 = fast)
     */
    setLerpSpeed(speed) {
        this.lerpSpeed = Math.max(0.01, Math.min(1, speed)); // Clamp between 0.01 and 1
    }

    /**
     * Get current lerp speed
     * @returns {number} Current lerp speed
     */
    getLerpSpeed() {
        return this.lerpSpeed;
    }

    /**
     * Cleanup resources
     */
    destroy() {
        this.clearAllMovements();
        console.log('MovementManager destroyed');
    }
}
/**
 * Zone Mapping System
 * Maps UI elements to semantic zones for confusion detection
 */

class ZoneManager {
    constructor() {
        this.zones = new Map();
        this.initializeZones();
    }

    /**
     * Initialize all checkout zones with their bounding boxes
     */
    initializeZones() {
        // Wait for DOM to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.mapZones());
        } else {
            this.mapZones();
        }
    }

    /**
     * Map all zones from DOM elements
     */
    mapZones() {
        const zoneElements = document.querySelectorAll('[data-zone]');
        
        zoneElements.forEach(element => {
            const zoneName = element.getAttribute('data-zone');
            const rect = element.getBoundingClientRect();
            
            this.zones.set(zoneName, {
                name: zoneName,
                element: element,
                x: rect.left + window.scrollX,
                y: rect.top + window.scrollY,
                width: rect.width,
                height: rect.height,
                centerX: rect.left + rect.width / 2,
                centerY: rect.top + rect.height / 2
            });
        });

        // Store in global config
        FOCAL_CONFIG.zones = Object.fromEntries(this.zones);
        
        console.log('Zones initialized:', Array.from(this.zones.keys()));
    }

    /**
     * Get zone at a specific point
     * @param {number} x - X coordinate
     * @param {number} y - Y coordinate
     * @returns {string|null} Zone name or null
     */
    getZoneAtPoint(x, y) {
        for (const [zoneName, zone] of this.zones) {
            if (x >= zone.x && x <= zone.x + zone.width &&
                y >= zone.y && y <= zone.y + zone.height) {
                return zoneName;
            }
        }
        return null;
    }

    /**
     * Get zone object by name
     * @param {string} zoneName - Name of the zone
     * @returns {Object|null} Zone object or null
     */
    getZone(zoneName) {
        return this.zones.get(zoneName) || null;
    }

    /**
     * Get all zones
     * @returns {Map} All zones
     */
    getAllZones() {
        return this.zones;
    }

    /**
     * Recalculate zone positions (useful after window resize)
     */
    recalculateZones() {
        this.mapZones();
    }
}

// Initialize global zone manager
const zoneManager = new ZoneManager();

// Recalculate on window resize
window.addEventListener('resize', () => {
    zoneManager.recalculateZones();
});


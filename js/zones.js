/**
 * ============================================================
 * Zone Mapping System
 * ------------------------------------------------------------
 * Purpose:
 * 1. Convert DOM elements into semantic "zones"
 * 2. Provide fast lookup: (gazeX, gazeY) → zone
 * 3. Act as the spatial foundation for confusion detection
 *
 * Key Design Decisions:
 * - Zones are derived from DOM, not hardcoded
 * - Coordinates are stored in *document space*
 * - Recalculation is supported (resize, layout shifts)
 * ============================================================
 */

class ZoneManager {
    constructor() {
        /**
         * Stores all zones
         * Key   → zone name (string)
         * Value → zone metadata (object)
         */
        this.zones = new Map();

        /**
         * Ensure zones are initialized only after DOM is ready
         * This prevents null bounding boxes
         */
        this.initializeZones();
    }

    /* =========================================================
       DOM READY HANDLING
       ========================================================= */

    initializeZones() {
        if (document.readyState === 'loading') {
            document.addEventListener(
                'DOMContentLoaded',
                () => this.mapZones()
            );
        } else {
            this.mapZones();
        }
    }

    /* =========================================================
       CORE ZONE MAPPING LOGIC
       ========================================================= */

    mapZones() {
        /**
         * Clear previous mappings
         * Important when recalculating after resize/layout change
         */
        this.zones.clear();

        /**
         * Select all elements explicitly marked as zones
         * This avoids accidental inclusion of unrelated DOM nodes
         */
        const zoneElements = document.querySelectorAll('[data-zone]');

        zoneElements.forEach(element => {
            const zoneName = element.getAttribute('data-zone');

            /**
             * Bounding box relative to viewport
             */
            const rect = element.getBoundingClientRect();

            /**
             * Convert viewport coordinates → document coordinates
             * Gaze tracking operates in document space
             */
            const zone = {
                name: zoneName,
                element,

                // Top-left corner (document coordinates)
                x: rect.left + window.scrollX,
                y: rect.top + window.scrollY,

                // Dimensions
                width: rect.width,
                height: rect.height,

                // Precompute center for faster distance calculations
                centerX: rect.left + rect.width / 2 + window.scrollX,
                centerY: rect.top + rect.height / 2 + window.scrollY
            };

            this.zones.set(zoneName, zone);
        });

        /**
         * Expose zones to global config (read-only usage)
         * This allows analytics / debugging modules to inspect zones
         */
        if (typeof FOCAL_CONFIG !== 'undefined') {
            FOCAL_CONFIG.zones = Object.fromEntries(this.zones);
        }

        console.log(
            '[ZoneManager] Zones mapped:',
            Array.from(this.zones.keys())
        );
    }

    /* =========================================================
       ZONE QUERY METHODS
       ========================================================= */

    /**
     * Determine which zone a point lies in
     * Used for real-time gaze → zone mapping
     *
     * @param {number} x - Gaze X (document coordinates)
     * @param {number} y - Gaze Y (document coordinates)
     * @returns {string|null} Zone name or null
     */
    getZoneAtPoint(x, y) {
        //WebGazer gives viewport coordinates. Sections can move without a resize.
        for (const [name, zone] of this.zones) {
            const rect = zone.element.getBoundingClientRect();
            if (x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom) return name;
        }

        return null;
    }

    /**
     * Retrieve full metadata for a zone
     *
     * @param {string} zoneName
     * @returns {Object|null}
     */
    getZone(zoneName) {
        return this.zones.get(zoneName) || null;
    }

    /**
     * Get all zones (read-only usage recommended)
     *
     * @returns {Map}
     */
    getAllZones() {
        return this.zones;
    }

    /* =========================================================
       LAYOUT CHANGE HANDLING
       ========================================================= */

    /**
     * Recalculate zones
     * Should be called when:
     * - Window resizes
     * - Dynamic content expands/collapses
     * - Checkout steps change
     */
    recalculateZones() {
        this.mapZones();
    }
}

/* =============================================================
   GLOBAL INSTANCE
   ============================================================= */

/**
 * Single global zone manager
 * Used by:
 * - Confusion detection
 * - Analytics
 * - Summarizer
 */
const zoneManager = new ZoneManager();

/* =============================================================
   AUTO-RECALCULATION HOOKS
   ============================================================= */

/**
 * Recalculate zones on resize
 * This is essential for responsive layouts
 */
window.addEventListener('resize', () => {
    zoneManager.recalculateZones();
});

/**
 * OPTIONAL:
 * If your checkout dynamically changes height (accordions, errors),
 * call `zoneManager.recalculateZones()` after those updates.
 */

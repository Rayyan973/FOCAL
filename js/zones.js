class ZoneManager {
    constructor() {
        this.zones = new Map();
        this.initializeZones();
    }

    initializeZones() {
        if(document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.mapZones());
        } else {
            this.mapZones();
        }
    }

    mapZones() {
        this.zones.clear();
        const elements = document.querySelectorAll('[data-zone]');

        for(const element of elements) {
            const name = element.getAttribute('data-zone');
            const rect = element.getBoundingClientRect();

            //keep document coordinates for the zone registry
            const x = rect.left + window.scrollX, y = rect.top + window.scrollY;
            this.zones.set(name, {
                name, element, x, y,
                width: rect.width,
                height: rect.height,
                centerX: rect.left + rect.width/2 + window.scrollX,
                centerY: rect.top + rect.height/2 + window.scrollY
            });
        }

        if(typeof FOCAL_CONFIG !== 'undefined') {
            FOCAL_CONFIG.zones = Object.fromEntries(this.zones);
        }
    }

    getZoneAtPoint(x, y) {
        //WebGazer uses the viewport, so check the current bounds after scrolling
        for(const [name, zone] of this.zones) {
            const rect = zone.element.getBoundingClientRect();
            if(x>=rect.left && x<rect.right && y>=rect.top && y<rect.bottom) return name;
        }
        return null;
    }

    getZone(zoneName) {
        return this.zones.get(zoneName) || null;
    }

    getAllZones() {
        return this.zones;
    }

    recalculateZones() {
        this.mapZones();
    }
}

const zoneManager = new ZoneManager();
window.addEventListener('resize', () => zoneManager.recalculateZones());

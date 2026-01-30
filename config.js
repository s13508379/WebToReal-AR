// Configuration object for the 3D PNG Layer Animator
const CONFIG = {
    // Application settings
    app: {
        name: "3D PNG Layer Animator",
        version: "1.0.0",
        debug: false
    },

    // Default animation settings
    animation: {
        defaultDuration: 12,
        fps: 60,
        timelineResolution: 0.1
    },

    // Audio settings
    audio: {
        defaultVolume: 0.8,
        maxTracks: 50,
        supportedFormats: ['mp3', 'wav', 'ogg', 'aac']
    },

    // 3D Scene settings
    scene: {
        backgroundColor: 0x000000,
        cameraPosition: { x: 0, y: 0, z: 10 },
        lightIntensity: 1.0,
        gridSize: 20,
        renderOnDemand: true
    },

    // Performance settings
    performance: {
        maxFrameDrops: 10,
        deltaTimeCap: 0.05, // 50ms max frame time
        audioDriftThreshold: 1.0, // 1 second
        updateInterval: 100 // UI update interval in ms
    },

    // Timeline settings
    timeline: {
        snapToGrid: true,
        gridInterval: 0.1,
        defaultZoom: 1.0,
        maxZoom: 10.0,
        minZoom: 0.1
    },

    // Export settings
    export: {
        defaultFormat: 'html',
        includeDebug: false,
        optimizeAssets: true
    },

    // System URLs and paths
    system: {
        EDITOR_URL: './index.html',
        AR_EXPERIENCE_URL: './project.html',
        BASE_PATH: './',
        ASSETS_PATH: './assets/',
        MODELS_PATH: './models/',
        IMAGES_PATH: './images/',
        AUDIO_PATH: './audio/'
    },

    // Legacy support - maintain SYSTEM property for existing code
    SYSTEM: {
        get EDITOR_URL() { return CONFIG.system.EDITOR_URL; },
        get AR_EXPERIENCE_URL() { return CONFIG.system.AR_EXPERIENCE_URL; }
    },

    // Initialization function
    init: function() {
        console.log(`${this.app.name} v${this.app.version} - Configuration loaded`);
        
        // Set debug mode based on URL parameter
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('debug') === 'true') {
            this.app.debug = true;
            console.log('Debug mode enabled');
        }

        // Initialize global timeline duration
        if (typeof state !== 'undefined') {
            state.totalDuration = this.animation.defaultDuration;
        }

        // Set performance monitoring
        if (typeof window !== 'undefined') {
            window.CONFIG = this;
        }
    },

    // Utility functions
    utils: {
        clamp: function(value, min, max) {
            return Math.min(Math.max(value, min), max);
        },
        
        formatTime: function(seconds) {
            const minutes = Math.floor(seconds / 60);
            const secs = Math.floor(seconds % 60);
            return `${minutes}:${secs.toString().padStart(2, '0')}`;
        },

        generateId: function() {
            return Date.now().toString() + '_' + Math.random().toString(36).substr(2, 9);
        }
    }
};

// Auto-initialize if DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
        CONFIG.init();
    });
} else {
    CONFIG.init();
}

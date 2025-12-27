/**
 * Analytics and Validation Dashboard
 * Tracks metrics and visualizes gaze data
 */

class Analytics {
    constructor() {
        this.sessionStartTime = Date.now();
        this.completionTime = null;
        this.gazeHeatmap = [];
        this.metricsChart = null;
        this.chartData = {
            labels: [],
            confusion: [],
            interventions: []
        };
    }

    /**
     * Initialize analytics
     */
    initialize() {
        this.setupEventListeners();
        this.initializeChart();
        this.startMetricsCollection();
    }

    /**
     * Setup dashboard event listeners
     */
    setupEventListeners() {
        const toggle = document.getElementById('dashboardToggle');
        const close = document.getElementById('closeDashboard');
        const dashboard = document.getElementById('analyticsDashboard');

        if (toggle) {
            toggle.addEventListener('click', () => {
                if (dashboard) {
                    dashboard.style.display = dashboard.style.display === 'none' ? 'block' : 'none';
                    if (dashboard.style.display === 'block') {
                        this.updateDashboard();
                    }
                }
            });
        }

        if (close) {
            close.addEventListener('click', () => {
                if (dashboard) {
                    dashboard.style.display = 'none';
                }
            });
        }
    }

    /**
     * Record gaze point for heatmap
     */
    recordGazePoint(gazePoint) {
        if (!gazePoint) return;

        this.gazeHeatmap.push({
            x: gazePoint.x,
            y: gazePoint.y,
            timestamp: gazePoint.timestamp
        });

        // Keep only recent points (last 1000)
        if (this.gazeHeatmap.length > 1000) {
            this.gazeHeatmap.shift();
        }
    }

    /**
     * Record confusion event
     */
    recordConfusionEvent(event) {
        const timeElapsed = (Date.now() - this.sessionStartTime) / 1000;
        this.chartData.labels.push(timeElapsed.toFixed(0) + 's');
        this.chartData.confusion.push(1);
        this.chartData.interventions.push(adaptiveUI.getInterventionCount());
    }

    /**
     * Record completion
     */
    recordCompletion() {
        this.completionTime = Date.now();
        this.updateDashboard();
    }

    /**
     * Initialize metrics chart
     */
    initializeChart() {
        const ctx = document.getElementById('metricsChart');
        if (!ctx) return;

        this.metricsChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: this.chartData.labels,
                datasets: [
                    {
                        label: 'Confusion Events',
                        data: this.chartData.confusion,
                        borderColor: 'rgb(255, 99, 132)',
                        backgroundColor: 'rgba(255, 99, 132, 0.2)',
                        tension: 0.1
                    },
                    {
                        label: 'Interventions',
                        data: this.chartData.interventions,
                        borderColor: 'rgb(54, 162, 235)',
                        backgroundColor: 'rgba(54, 162, 235, 0.2)',
                        tension: 0.1
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                scales: {
                    y: {
                        beginAtZero: true
                    }
                }
            }
        });
    }

    /**
     * Update chart with new data
     */
    updateChart() {
        if (this.metricsChart) {
            this.metricsChart.data.labels = this.chartData.labels;
            this.metricsChart.data.datasets[0].data = this.chartData.confusion;
            this.metricsChart.data.datasets[1].data = this.chartData.interventions;
            this.metricsChart.update();
        }
    }

    /**
     * Generate heatmap visualization
     */
    generateHeatmap() {
        const canvas = document.getElementById('heatmapCanvas');
        if (!canvas || this.gazeHeatmap.length === 0) return;

        const ctx = canvas.getContext('2d');
        const width = canvas.width;
        const height = canvas.height;

        // Clear canvas
        ctx.clearRect(0, 0, width, height);

        // Create a 2D grid for heatmap
        const gridSize = 20;
        const grid = {};

        // Count gaze points in each grid cell
        this.gazeHeatmap.forEach(point => {
            const gridX = Math.floor((point.x / window.innerWidth) * (width / gridSize));
            const gridY = Math.floor((point.y / window.innerHeight) * (height / gridSize));
            const key = `${gridX},${gridY}`;
            
            if (!grid[key]) {
                grid[key] = 0;
            }
            grid[key]++;
        });

        // Find max intensity
        let maxCount = 0;
        Object.values(grid).forEach(count => {
            if (count > maxCount) maxCount = count;
        });

        // Draw heatmap
        Object.keys(grid).forEach(key => {
            const [gx, gy] = key.split(',').map(Number);
            const intensity = grid[key] / maxCount;
            
            const x = gx * gridSize;
            const y = gy * gridSize;

            // Color gradient: blue (low) -> yellow (medium) -> red (high)
            const hue = (1 - intensity) * 240; // 240 = blue, 0 = red
            const saturation = 100;
            const lightness = 50 + intensity * 30;

            ctx.fillStyle = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
            ctx.fillRect(x, y, gridSize, gridSize);
        });
    }

    /**
     * Start collecting metrics
     */
    startMetricsCollection() {
        // Update metrics every second
        setInterval(() => {
            this.updateMetrics();
        }, 1000);
    }

    /**
     * Update metrics display
     */
    updateMetrics() {
        const timeElapsed = (Date.now() - this.sessionStartTime) / 1000;
        
        const timeElement = document.getElementById('timeToCompletion');
        if (timeElement) {
            if (this.completionTime) {
                const totalTime = (this.completionTime - this.sessionStartTime) / 1000;
                timeElement.textContent = `${totalTime.toFixed(1)}s`;
            } else {
                timeElement.textContent = `${timeElapsed.toFixed(1)}s`;
            }
        }

        const confusionElement = document.getElementById('confusionEvents');
        if (confusionElement) {
            const events = confusionDetector.getConfusionEvents();
            confusionElement.textContent = events.length;
        }

        const interventionsElement = document.getElementById('interventionsShown');
        if (interventionsElement) {
            interventionsElement.textContent = adaptiveUI.getInterventionCount();
        }

        const statusElement = document.getElementById('completionStatus');
        if (statusElement) {
            statusElement.textContent = this.completionTime ? 'Completed' : 'In Progress';
        }
    }

    /**
     * Update entire dashboard
     */
    updateDashboard() {
        this.updateMetrics();
        this.generateHeatmap();
        this.updateChart();
    }

    /**
     * Reset analytics
     */
    reset() {
        this.sessionStartTime = Date.now();
        this.completionTime = null;
        this.gazeHeatmap = [];
        this.chartData = {
            labels: [],
            confusion: [],
            interventions: []
        };
        
        if (this.metricsChart) {
            this.metricsChart.destroy();
            this.initializeChart();
        }
    }
}

// Initialize global analytics
const analytics = new Analytics();


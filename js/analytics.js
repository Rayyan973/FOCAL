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
        this.metricsInterval = null;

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

        if (toggle && dashboard) {
            toggle.addEventListener('click', () => {
                dashboard.style.display =
                    dashboard.style.display === 'none' ? 'block' : 'none';

                if (dashboard.style.display === 'block') {
                    this.updateDashboard();
                }
            });
        }

        if (close && dashboard) {
            close.addEventListener('click', () => {
                dashboard.style.display = 'none';
            });
        }
    }

    /**
     * Record gaze point for heatmap
     */
    recordGazePoint(gazePoint) {
        if (!gazePoint || typeof gazePoint.x !== 'number') return;

        this.gazeHeatmap.push({
            x: gazePoint.x,
            y: gazePoint.y,
            timestamp: gazePoint.timestamp || Date.now()
        });

        if (this.gazeHeatmap.length > 1000) {
            this.gazeHeatmap.shift();
        }
    }

    /**
     * Record confusion event
     */
    recordConfusionEvent(event) {
        const timeElapsed =
            (Date.now() - this.sessionStartTime) / 1000;

        this.chartData.labels.push(`${timeElapsed.toFixed(0)}s`);
        this.chartData.confusion.push(1);

        const interventions =
            typeof adaptiveUI !== 'undefined'
                ? adaptiveUI.getInterventionCount()
                : 0;

        this.chartData.interventions.push(interventions);

        this.updateChart();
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
        const canvas = document.getElementById('metricsChart');
        if (!canvas) return;

        if (typeof Chart === 'undefined') {
            console.warn('Chart.js not loaded. Metrics chart disabled.');
            return;
        }

        this.metricsChart = new Chart(canvas, {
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
                        beginAtZero: true,
                        ticks: { precision: 0 }
                    }
                }
            }
        });
    }

    /**
     * Update chart with new data
     */
    updateChart() {
        if (!this.metricsChart) return;

        this.metricsChart.data.labels = this.chartData.labels;
        this.metricsChart.data.datasets[0].data = this.chartData.confusion;
        this.metricsChart.data.datasets[1].data = this.chartData.interventions;
        this.metricsChart.update();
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

        ctx.clearRect(0, 0, width, height);

        const gridSize = 20;
        const grid = {};

        this.gazeHeatmap.forEach(point => {
            const gridX = Math.floor(
                (point.x / window.innerWidth) * (width / gridSize)
            );
            const gridY = Math.floor(
                (point.y / window.innerHeight) * (height / gridSize)
            );
            const key = `${gridX},${gridY}`;
            grid[key] = (grid[key] || 0) + 1;
        });

        const maxCount = Math.max(...Object.values(grid));
        if (!maxCount) return;

        Object.entries(grid).forEach(([key, count]) => {
            const [gx, gy] = key.split(',').map(Number);
            const intensity = count / maxCount;

            const x = gx * gridSize;
            const y = gy * gridSize;

            const hue = (1 - intensity) * 240;
            const lightness = 50 + intensity * 30;

            ctx.fillStyle = `hsl(${hue}, 100%, ${lightness}%)`;
            ctx.fillRect(x, y, gridSize, gridSize);
        });
    }

    /**
     * Start collecting metrics
     */
    startMetricsCollection() {
        if (this.metricsInterval) {
            clearInterval(this.metricsInterval);
        }

        this.metricsInterval = setInterval(() => {
            this.updateMetrics();
        }, 1000);
    }

    /**
     * Update metrics display
     */
    updateMetrics() {
        const now = Date.now();
        const elapsed = (now - this.sessionStartTime) / 1000;

        const timeEl = document.getElementById('timeToCompletion');
        if (timeEl) {
            if (this.completionTime) {
                const total =
                    (this.completionTime - this.sessionStartTime) / 1000;
                timeEl.textContent = `${total.toFixed(1)}s`;
            } else {
                timeEl.textContent = `${elapsed.toFixed(1)}s`;
            }
        }

        const confusionEl = document.getElementById('confusionEvents');
        if (confusionEl && typeof confusionDetector !== 'undefined') {
            confusionEl.textContent =
                confusionDetector.getConfusionEvents().length;
        }

        const interventionEl = document.getElementById('interventionsShown');
        if (interventionEl && typeof adaptiveUI !== 'undefined') {
            interventionEl.textContent =
                adaptiveUI.getInterventionCount();
        }

        const statusEl = document.getElementById('completionStatus');
        if (statusEl) {
            statusEl.textContent =
                this.completionTime ? 'Completed' : 'In Progress';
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
            this.metricsChart = null;
            this.initializeChart();
        }
    }
}

// Global analytics instance
const analytics = new Analytics();

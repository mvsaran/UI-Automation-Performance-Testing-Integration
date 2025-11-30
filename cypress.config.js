const { defineConfig } = require('cypress');

module.exports = defineConfig({
    e2e: {
        baseUrl: 'http://localhost:3000',
        viewportWidth: 1280,
        viewportHeight: 720,
        video: true,
        screenshotOnRunFailure: true,
        setupNodeEvents(on, config) {
            // Performance monitoring plugin
            const performanceData = [];

            on('task', {
                // Log performance metrics
                logPerformance(data) {
                    performanceData.push({
                        ...data,
                        timestamp: new Date().toISOString()
                    });
                    console.log('📊 Performance Metric:', data);
                    return null;
                },

                // Get all performance data
                getPerformanceData() {
                    return performanceData;
                },

                // Clear performance data
                clearPerformanceData() {
                    performanceData.length = 0;
                    return null;
                },

                // Generate performance report
                generatePerformanceReport() {
                    const report = {
                        totalMetrics: performanceData.length,
                        averagePageLoad: calculateAverage(performanceData, 'pageLoadTime'),
                        averageApiResponse: calculateAverage(performanceData, 'apiResponseTime'),
                        slowestOperation: findSlowest(performanceData),
                        fastestOperation: findFastest(performanceData),
                        metrics: performanceData
                    };

                    console.log('\n📈 Performance Report:');
                    console.log('━'.repeat(50));
                    console.log(`Total Metrics Collected: ${report.totalMetrics}`);
                    console.log(`Average Page Load: ${report.averagePageLoad}ms`);
                    console.log(`Average API Response: ${report.averageApiResponse}ms`);
                    console.log('━'.repeat(50));

                    return report;
                }
            });

            return config;
        },
        specPattern: 'cypress/e2e/**/*.cy.{js,jsx,ts,tsx}',
        supportFile: 'cypress/support/e2e.js'
    },

    reporter: 'spec',
    reporterOptions: {
        displayDuration: true
    }
});

function calculateAverage(data, field) {
    const values = data.filter(d => d[field]).map(d => d[field]);
    if (values.length === 0) return 0;
    return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

function findSlowest(data) {
    if (data.length === 0) return null;
    return data.reduce((slowest, current) => {
        const currentTime = current.duration || current.pageLoadTime || current.apiResponseTime || 0;
        const slowestTime = slowest.duration || slowest.pageLoadTime || slowest.apiResponseTime || 0;
        return currentTime > slowestTime ? current : slowest;
    });
}

function findFastest(data) {
    if (data.length === 0) return null;
    return data.reduce((fastest, current) => {
        const currentTime = current.duration || current.pageLoadTime || current.apiResponseTime || 0;
        const fastestTime = fastest.duration || fastest.pageLoadTime || fastest.apiResponseTime || 0;
        return currentTime < fastestTime ? current : fastest;
    });
}

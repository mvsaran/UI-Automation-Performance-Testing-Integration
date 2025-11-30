// Custom Cypress commands for performance monitoring

// Measure page load time
Cypress.Commands.add('measurePageLoad', (pageName) => {
    cy.window().then((win) => {
        // Wait a bit for timing to be available
        cy.wait(100);

        // Use performance.now() as fallback if timing API not available
        let pageLoadTime;
        if (win.performance.timing && win.performance.timing.loadEventEnd > 0) {
            pageLoadTime = win.performance.timing.loadEventEnd - win.performance.timing.navigationStart;
        } else {
            pageLoadTime = win.performance.now();
        }

        cy.task('logPerformance', {
            type: 'pageLoad',
            page: pageName,
            pageLoadTime,
            metric: 'Page Load Time'
        });

        // Assert reasonable page load time (< 5 seconds for safety)
        expect(pageLoadTime).to.be.lessThan(5000);
    });
});

// Measure API call performance
Cypress.Commands.add('measureApiCall', (alias, expectedMaxTime = 1000) => {
    cy.wait(alias).then((interception) => {
        const duration = interception.duration || 0;

        cy.task('logPerformance', {
            type: 'apiCall',
            endpoint: interception.request.url,
            method: interception.request.method,
            apiResponseTime: duration,
            statusCode: interception.response.statusCode,
            metric: 'API Response Time'
        });

        // Only assert if duration is available and reasonable
        if (duration > 0) {
            expect(duration).to.be.lessThan(expectedMaxTime);
        }
    });
});

// Capture all performance metrics from the page
Cypress.Commands.add('captureMetrics', (context) => {
    cy.window().then((win) => {
        if (win.performanceMetrics) {
            const metrics = win.performanceMetrics;

            cy.task('logPerformance', {
                type: 'pageMetrics',
                context,
                pageLoadTime: metrics.pageLoadTime,
                apiCallCount: metrics.apiCalls.length,
                userActionCount: metrics.userActions.length,
                averageApiTime: metrics.apiCalls.length > 0
                    ? metrics.apiCalls.reduce((sum, call) => sum + call.duration, 0) / metrics.apiCalls.length
                    : 0,
                metric: 'Page Metrics Summary'
            });
        }
    });
});

// Measure user interaction time
Cypress.Commands.add('measureInteraction', (actionName, callback) => {
    const startTime = Date.now();

    // Execute the callback
    if (typeof callback === 'function') {
        callback();
    }

    // Log after a short delay to ensure action completes
    cy.then(() => {
        const duration = Date.now() - startTime;

        cy.task('logPerformance', {
            type: 'userInteraction',
            action: actionName,
            duration,
            metric: 'User Interaction Time'
        });
    });
});

// Assert performance threshold
Cypress.Commands.add('assertPerformance', (metricType, maxValue) => {
    cy.task('getPerformanceData').then((data) => {
        const relevantMetrics = data.filter(d => d.type === metricType);

        if (relevantMetrics.length > 0) {
            relevantMetrics.forEach(metric => {
                const value = metric.duration || metric.pageLoadTime || metric.apiResponseTime;
                if (value && value > 0) {
                    expect(value, `${metric.metric} should be under ${maxValue}ms`).to.be.lessThan(maxValue);
                }
            });
        }
    });
});

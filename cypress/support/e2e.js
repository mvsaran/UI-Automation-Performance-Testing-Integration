// Import commands
import './commands';

// Global before hook
beforeEach(() => {
    // Clear performance data before each test
    cy.task('clearPerformanceData');
});

// Global after hook
afterEach(function () {
    // Log test completion
    const testName = this.currentTest.title;
    const testStatus = this.currentTest.state;

    cy.log(`Test "${testName}" ${testStatus}`);

    // Capture final metrics
    cy.captureMetrics(testName);
});

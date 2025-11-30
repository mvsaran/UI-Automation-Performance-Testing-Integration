const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

class TestOrchestrator {
    constructor() {
        this.results = {
            cypress: null,
            k6: null,
            startTime: null,
            endTime: null,
            duration: null
        };
    }

    async runCommand(command, args, label) {
        return new Promise((resolve, reject) => {
            console.log(`\n${'='.repeat(60)}`);
            console.log(`🚀 Starting: ${label}`);
            console.log(`${'='.repeat(60)}\n`);

            const process = spawn(command, args, {
                stdio: 'inherit',
                shell: true
            });

            process.on('close', (code) => {
                if (code === 0) {
                    console.log(`\n✅ ${label} completed successfully\n`);
                    resolve({ success: true, exitCode: code });
                } else {
                    console.log(`\n⚠️  ${label} completed with exit code ${code}\n`);
                    resolve({ success: code === 0, exitCode: code });
                }
            });

            process.on('error', (error) => {
                console.error(`\n❌ ${label} failed:`, error);
                reject(error);
            });
        });
    }

    async checkServerHealth() {
        try {
            const http = require('http');
            return new Promise((resolve) => {
                const req = http.get('http://localhost:3000/api/health', (res) => {
                    resolve(res.statusCode === 200);
                });
                req.on('error', () => resolve(false));
                req.setTimeout(2000, () => {
                    req.destroy();
                    resolve(false);
                });
            });
        } catch (error) {
            return false;
        }
    }

    async waitForServer(maxAttempts = 30) {
        console.log('⏳ Waiting for server to be ready...');

        for (let i = 0; i < maxAttempts; i++) {
            const isHealthy = await this.checkServerHealth();
            if (isHealthy) {
                console.log('✅ Server is ready!\n');
                return true;
            }
            await new Promise(resolve => setTimeout(resolve, 1000));
            process.stdout.write('.');
        }

        console.log('\n❌ Server did not become ready in time');
        return false;
    }

    async runCypressTests() {
        console.log('\n📊 Running Cypress UI Tests with Performance Monitoring...\n');

        try {
            const result = await this.runCommand(
                'npx',
                ['cypress', 'run', '--headless'],
                'Cypress UI Tests'
            );
            this.results.cypress = result;
            return result;
        } catch (error) {
            console.error('Cypress tests failed:', error);
            this.results.cypress = { success: false, error: error.message };
            return { success: false };
        }
    }

    async runK6LoadTest() {
        console.log('\n⚡ Running K6 Load Tests...\n');

        try {
            const result = await this.runCommand(
                'k6',
                ['run', 'k6/load-test.js'],
                'K6 Load Test'
            );
            this.results.k6 = { ...this.results.k6, load: result };
            return result;
        } catch (error) {
            console.error('K6 load test failed:', error);
            this.results.k6 = { ...this.results.k6, load: { success: false, error: error.message } };
            return { success: false };
        }
    }

    async runK6StressTest() {
        console.log('\n🔥 Running K6 Stress Tests...\n');

        try {
            const result = await this.runCommand(
                'k6',
                ['run', 'k6/stress-test.js'],
                'K6 Stress Test'
            );
            this.results.k6 = { ...this.results.k6, stress: result };
            return result;
        } catch (error) {
            console.error('K6 stress test failed:', error);
            this.results.k6 = { ...this.results.k6, stress: { success: false, error: error.message } };
            return { success: false };
        }
    }

    printSummary() {
        console.log('\n' + '='.repeat(60));
        console.log('📋 TEST EXECUTION SUMMARY');
        console.log('='.repeat(60));

        console.log('\n⏱️  Duration:', this.results.duration, 'seconds');

        console.log('\n🎯 Cypress UI Tests:');
        if (this.results.cypress) {
            console.log(`   Status: ${this.results.cypress.success ? '✅ PASSED' : '❌ FAILED'}`);
            console.log(`   Exit Code: ${this.results.cypress.exitCode}`);
        } else {
            console.log('   Status: ⏭️  SKIPPED');
        }

        console.log('\n⚡ K6 Performance Tests:');
        if (this.results.k6?.load) {
            console.log(`   Load Test: ${this.results.k6.load.success ? '✅ PASSED' : '❌ FAILED'}`);
        }
        if (this.results.k6?.stress) {
            console.log(`   Stress Test: ${this.results.k6.stress.success ? '✅ PASSED' : '❌ FAILED'}`);
        }

        console.log('\n' + '='.repeat(60));
        console.log('\n💡 Next Steps:');
        console.log('   1. Run "npm run report" to generate unified HTML report');
        console.log('   2. Review Cypress videos in cypress/videos/');
        console.log('   3. Check performance metrics in the report\n');
    }

    async run() {
        this.results.startTime = Date.now();

        console.log('\n' + '█'.repeat(60));
        console.log('🎭 UI AUTOMATION & PERFORMANCE TESTING ORCHESTRATOR');
        console.log('█'.repeat(60));

        // Check if server is running
        const serverReady = await this.checkServerHealth();

        if (!serverReady) {
            console.log('\n⚠️  Server is not running!');
            console.log('Please start the server first:');
            console.log('   npm run start:app\n');
            process.exit(1);
        }

        console.log('✅ Server is running and healthy\n');

        // Run tests in sequence
        await this.runCypressTests();

        // Small delay between test suites
        await new Promise(resolve => setTimeout(resolve, 2000));

        await this.runK6LoadTest();

        // Optional: Uncomment to run stress test (takes longer)
        // await new Promise(resolve => setTimeout(resolve, 2000));
        // await this.runK6StressTest();

        this.results.endTime = Date.now();
        this.results.duration = Math.round((this.results.endTime - this.results.startTime) / 1000);

        // Save results
        const resultsPath = path.join(__dirname, 'test-results.json');
        fs.writeFileSync(resultsPath, JSON.stringify(this.results, null, 2));
        console.log(`\n💾 Results saved to: ${resultsPath}`);

        this.printSummary();
    }
}

// Run orchestrator
const orchestrator = new TestOrchestrator();
orchestrator.run().catch(error => {
    console.error('\n❌ Orchestrator failed:', error);
    process.exit(1);
});

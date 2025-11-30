import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const apiResponseTime = new Trend('api_response_time');
const successfulRequests = new Counter('successful_requests');
const failedRequests = new Counter('failed_requests');

// Test configuration
export const options = {
    stages: [
        { duration: '30s', target: 10 },  // Ramp up to 10 users
        { duration: '1m', target: 10 },   // Stay at 10 users
        { duration: '30s', target: 20 },  // Ramp up to 20 users
        { duration: '1m', target: 20 },   // Stay at 20 users
        { duration: '30s', target: 0 },   // Ramp down to 0 users
    ],
    thresholds: {
        http_req_duration: ['p(95)<500', 'p(99)<1000'], // 95% of requests under 500ms, 99% under 1s
        http_req_failed: ['rate<0.1'],                   // Error rate under 10%
        errors: ['rate<0.1'],                            // Custom error rate under 10%
        api_response_time: ['p(95)<400'],                // 95% of API calls under 400ms
    },
};

const BASE_URL = 'http://localhost:3000';

// Generate unique session ID for each VU
function getSessionId() {
    return `session_${__VU}_${Date.now()}`;
}

export default function () {
    const sessionId = getSessionId();

    // Scenario: Complete shopping journey

    // 1. Load products
    let response = http.get(`${BASE_URL}/api/products`);
    check(response, {
        'products loaded': (r) => r.status === 200,
        'products response time OK': (r) => r.timings.duration < 500,
        'products data exists': (r) => JSON.parse(r.body).data.length > 0,
    }) || errorRate.add(1);

    apiResponseTime.add(response.timings.duration);

    if (response.status === 200) {
        successfulRequests.add(1);
        const products = JSON.parse(response.body).data;

        // 2. Add random products to cart
        const randomProduct = products[Math.floor(Math.random() * products.length)];

        response = http.post(
            `${BASE_URL}/api/cart/${sessionId}`,
            JSON.stringify({
                productId: randomProduct.id,
                quantity: Math.floor(Math.random() * 3) + 1,
            }),
            { headers: { 'Content-Type': 'application/json' } }
        );

        check(response, {
            'product added to cart': (r) => r.status === 200,
            'cart response time OK': (r) => r.timings.duration < 400,
        }) || errorRate.add(1);

        apiResponseTime.add(response.timings.duration);

        if (response.status === 200) {
            successfulRequests.add(1);
        } else {
            failedRequests.add(1);
        }

        sleep(1); // User thinks about adding more items

        // 3. Get cart
        response = http.get(`${BASE_URL}/api/cart/${sessionId}`);
        check(response, {
            'cart retrieved': (r) => r.status === 200,
            'cart has items': (r) => JSON.parse(r.body).data.length > 0,
        }) || errorRate.add(1);

        apiResponseTime.add(response.timings.duration);

        if (response.status === 200) {
            successfulRequests.add(1);
        } else {
            failedRequests.add(1);
        }

        sleep(2); // User reviews cart

        // 4. Checkout
        response = http.post(
            `${BASE_URL}/api/checkout/${sessionId}`,
            JSON.stringify({
                customerInfo: {
                    name: `User ${__VU}`,
                    email: `user${__VU}@example.com`,
                    phone: `123456${__VU}`,
                    address: `${__VU} Test Street`,
                },
            }),
            { headers: { 'Content-Type': 'application/json' } }
        );

        check(response, {
            'checkout successful': (r) => r.status === 200,
            'checkout response time OK': (r) => r.timings.duration < 1000,
            'order created': (r) => JSON.parse(r.body).data.id !== undefined,
        }) || errorRate.add(1);

        apiResponseTime.add(response.timings.duration);

        if (response.status === 200) {
            successfulRequests.add(1);
        } else {
            failedRequests.add(1);
        }

    } else {
        failedRequests.add(1);
    }

    sleep(1); // Think time between iterations
}

export function handleSummary(data) {
    console.log('\n' + '='.repeat(60));
    console.log('📊 K6 LOAD TEST SUMMARY');
    console.log('='.repeat(60));

    const metrics = data.metrics;

    console.log('\n🎯 Request Metrics:');
    console.log(`   Total Requests: ${metrics.http_reqs.values.count}`);
    console.log(`   Successful: ${metrics.successful_requests?.values.count || 0}`);
    console.log(`   Failed: ${metrics.failed_requests?.values.count || 0}`);
    console.log(`   Request Rate: ${metrics.http_reqs.values.rate.toFixed(2)} req/s`);

    console.log('\n⚡ Response Time:');
    console.log(`   Average: ${metrics.http_req_duration.values.avg.toFixed(2)}ms`);
    console.log(`   Min: ${metrics.http_req_duration.values.min.toFixed(2)}ms`);
    console.log(`   Max: ${metrics.http_req_duration.values.max.toFixed(2)}ms`);
    console.log(`   p(95): ${metrics.http_req_duration.values['p(95)'].toFixed(2)}ms`);
    console.log(`   p(99): ${metrics.http_req_duration.values['p(99)'].toFixed(2)}ms`);

    console.log('\n📈 Custom Metrics:');
    console.log(`   Error Rate: ${(metrics.errors.values.rate * 100).toFixed(2)}%`);
    console.log(`   API Avg Response: ${metrics.api_response_time.values.avg.toFixed(2)}ms`);

    console.log('\n' + '='.repeat(60) + '\n');

    return {
        'stdout': JSON.stringify(data, null, 2),
    };
}

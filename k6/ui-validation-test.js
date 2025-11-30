import { browser } from 'k6/experimental/browser';
import { check, sleep } from 'k6';
import http from 'k6/http';

// This test combines K6 performance testing with browser-based UI validation
// It demonstrates how to validate UI functionality while under load

export const options = {
    scenarios: {
        // HTTP load testing scenario
        api_load: {
            executor: 'ramping-vus',
            exec: 'apiLoad',
            startVUs: 0,
            stages: [
                { duration: '30s', target: 10 },
                { duration: '1m', target: 10 },
                { duration: '30s', target: 0 },
            ],
        },
        // Browser UI validation scenario (runs in parallel)
        ui_validation: {
            executor: 'constant-vus',
            exec: 'uiValidation',
            vus: 1,
            duration: '2m',
            options: {
                browser: {
                    type: 'chromium',
                },
            },
        },
    },
    thresholds: {
        'http_req_duration{scenario:api_load}': ['p(95)<500'],
        'browser_web_vital_fcp{scenario:ui_validation}': ['p(95)<2000'], // First Contentful Paint
        'browser_web_vital_lcp{scenario:ui_validation}': ['p(95)<3000'], // Largest Contentful Paint
    },
};

const BASE_URL = 'http://localhost:3000';

// API Load Testing Function
export function apiLoad() {
    const sessionId = `k6_session_${__VU}_${Date.now()}`;

    // Load products
    let response = http.get(`${BASE_URL}/api/products`);
    check(response, {
        'API: products loaded': (r) => r.status === 200,
    });

    if (response.status === 200) {
        const products = JSON.parse(response.body).data;
        const randomProduct = products[Math.floor(Math.random() * products.length)];

        // Add to cart
        response = http.post(
            `${BASE_URL}/api/cart/${sessionId}`,
            JSON.stringify({ productId: randomProduct.id, quantity: 1 }),
            { headers: { 'Content-Type': 'application/json' } }
        );

        check(response, {
            'API: cart updated': (r) => r.status === 200,
        });
    }

    sleep(1);
}

// UI Validation Function (runs in browser)
export async function uiValidation() {
    const page = browser.newPage();

    try {
        // Navigate to homepage
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });

        // Validate page loaded
        const title = await page.title();
        check(title, {
            'UI: page title correct': (t) => t.includes('TechStore'),
        });

        // Wait for products to load
        await page.waitForSelector('[data-testid="products-grid"]', { timeout: 5000 });

        // Validate products are visible
        const productsVisible = await page.isVisible('[data-testid="products-grid"]');
        check(productsVisible, {
            'UI: products grid visible': (v) => v === true,
        });

        // Count products
        const productCards = await page.$$('[data-testid^="product-"]');
        check(productCards.length, {
            'UI: products loaded': (count) => count > 0,
        });

        console.log(`✅ UI Validation: ${productCards.length} products displayed`);

        // Test add to cart functionality
        const addToCartBtn = await page.$('[data-testid="add-to-cart-1"]');
        if (addToCartBtn) {
            await addToCartBtn.click();

            // Wait a bit for the cart to update
            await page.waitForTimeout(500);

            // Check cart count updated
            const cartCount = await page.$eval('[data-testid="cart-icon"] .cart-count',
                el => el.textContent);

            check(cartCount, {
                'UI: cart count updated': (count) => parseInt(count) > 0,
            });

            console.log(`✅ UI Validation: Cart count = ${cartCount}`);
        }

        // Open cart modal
        const cartIcon = await page.$('[data-testid="cart-icon"]');
        if (cartIcon) {
            await cartIcon.click();
            await page.waitForTimeout(300);

            // Validate modal opened
            const modalVisible = await page.isVisible('[data-testid="cart-modal"]');
            check(modalVisible, {
                'UI: cart modal opens': (v) => v === true,
            });

            console.log('✅ UI Validation: Cart modal opened successfully');

            // Validate cart items visible
            const cartItemsVisible = await page.isVisible('[data-testid="cart-items"]');
            check(cartItemsVisible, {
                'UI: cart items visible': (v) => v === true,
            });

            // Close modal
            const closeBtn = await page.$('[data-testid="close-cart"]');
            if (closeBtn) {
                await closeBtn.click();
                await page.waitForTimeout(300);
            }
        }

        // Measure page performance
        const performanceMetrics = await page.evaluate(() => {
            return window.performanceMetrics || {};
        });

        if (performanceMetrics.pageLoadTime) {
            console.log(`📊 UI Performance: Page load = ${performanceMetrics.pageLoadTime.toFixed(2)}ms`);
        }

        sleep(2);

    } catch (error) {
        console.error('UI Validation Error:', error);
        check(false, {
            'UI: validation completed without errors': () => false,
        });
    } finally {
        page.close();
    }
}

export function handleSummary(data) {
    console.log('\n' + '='.repeat(60));
    console.log('🎭 K6 UI VALIDATION + LOAD TEST SUMMARY');
    console.log('='.repeat(60));

    const metrics = data.metrics;

    console.log('\n🌐 API Load Test Results:');
    if (metrics['http_reqs{scenario:api_load}']) {
        console.log(`   Total API Requests: ${metrics['http_reqs{scenario:api_load}'].values.count}`);
        console.log(`   Request Rate: ${metrics['http_reqs{scenario:api_load}'].values.rate.toFixed(2)} req/s`);
    }

    if (metrics['http_req_duration{scenario:api_load}']) {
        console.log(`   Avg Response Time: ${metrics['http_req_duration{scenario:api_load}'].values.avg.toFixed(2)}ms`);
        console.log(`   p(95): ${metrics['http_req_duration{scenario:api_load}'].values['p(95)'].toFixed(2)}ms`);
    }

    console.log('\n🎨 UI Validation Results:');
    if (metrics.browser_web_vital_fcp) {
        console.log(`   First Contentful Paint: ${metrics.browser_web_vital_fcp.values.avg.toFixed(2)}ms`);
    }
    if (metrics.browser_web_vital_lcp) {
        console.log(`   Largest Contentful Paint: ${metrics.browser_web_vital_lcp.values.avg.toFixed(2)}ms`);
    }

    console.log('\n✅ Checks Passed:');
    if (metrics.checks) {
        const passRate = (metrics.checks.values.passes / metrics.checks.values.count * 100).toFixed(2);
        console.log(`   ${metrics.checks.values.passes}/${metrics.checks.values.count} (${passRate}%)`);
    }

    console.log('\n💡 Key Insight:');
    console.log('   This test validates that the UI remains functional');
    console.log('   while the API is under load, ensuring a good user');
    console.log('   experience even during peak traffic.');

    console.log('\n' + '='.repeat(60) + '\n');

    return {
        'stdout': JSON.stringify(data, null, 2),
    };
}

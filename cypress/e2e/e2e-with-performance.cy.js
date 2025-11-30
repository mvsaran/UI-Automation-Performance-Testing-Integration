describe('E2E User Journey with Performance Monitoring', () => {

    before(() => {
        cy.log('🚀 Starting E2E test with performance monitoring');
    });

    after(() => {
        // Generate performance report at the end
        cy.task('generatePerformanceReport').then((report) => {
            cy.log('📊 Performance Report Generated');
            cy.log(`Total Metrics: ${report.totalMetrics}`);
            cy.log(`Avg Page Load: ${report.averagePageLoad}ms`);
            cy.log(`Avg API Response: ${report.averageApiResponse}ms`);
        });
    });

    it('should complete full shopping journey with performance tracking', () => {
        // Step 1: Visit homepage and measure page load
        cy.log('📍 Step 1: Loading homepage');
        cy.intercept('GET', '/api/products').as('getProducts');
        cy.intercept('GET', '/api/cart/*').as('getCart');

        cy.visit('/');
        cy.measurePageLoad('Homepage');

        // Wait for products to load and measure API performance
        cy.measureApiCall('@getProducts', 500);
        cy.measureApiCall('@getCart', 300);

        // Verify products are displayed
        cy.get('[data-testid="products-grid"]').should('be.visible');
        cy.get('[data-testid^="product-"]').should('have.length.greaterThan', 0);

        cy.captureMetrics('Homepage Loaded');

        // Step 2: Add products to cart
        cy.log('📍 Step 2: Adding products to cart');
        cy.intercept('POST', '/api/cart/*').as('addToCart');

        cy.measureInteraction('Add First Product', () => {
            cy.get('[data-testid="add-to-cart-1"]').click();
        });
        cy.measureApiCall('@addToCart', 400);

        // Verify cart count updated
        cy.get('[data-testid="cart-icon"]').within(() => {
            cy.get('.cart-count').should('contain', '1');
        });

        // Add another product
        cy.measureInteraction('Add Second Product', () => {
            cy.get('[data-testid="add-to-cart-2"]').click();
        });
        cy.measureApiCall('@addToCart', 400);

        cy.get('[data-testid="cart-icon"]').within(() => {
            cy.get('.cart-count').should('contain', '2');
        });

        cy.captureMetrics('Products Added to Cart');

        // Step 3: Open cart
        cy.log('📍 Step 3: Opening cart');
        cy.measureInteraction('Open Cart', () => {
            cy.get('[data-testid="cart-icon"]').click();
        });

        cy.get('[data-testid="cart-modal"]').should('have.class', 'active');
        cy.get('[data-testid="cart-items"]').should('be.visible');

        // Verify cart items
        cy.get('[data-testid^="cart-item-"]').should('have.length', 2);

        // Verify total is calculated
        cy.get('[data-testid="cart-total"]').should('be.visible');
        cy.get('#totalAmount').should('not.contain', '$0.00');

        cy.captureMetrics('Cart Opened');

        // Step 4: Update quantity
        cy.log('📍 Step 4: Updating product quantity');
        cy.intercept('PUT', '/api/cart/*/*').as('updateQuantity');

        cy.measureInteraction('Increase Quantity', () => {
            cy.get('[data-testid="increase-1"]').click();
        });
        cy.measureApiCall('@updateQuantity', 300);

        // Verify quantity updated
        cy.get('[data-testid="quantity-1"]').should('contain', '2');

        cy.captureMetrics('Quantity Updated');

        // Step 5: Proceed to checkout
        cy.log('📍 Step 5: Proceeding to checkout');
        cy.measureInteraction('Open Checkout', () => {
            cy.get('[data-testid="checkout-btn"]').click();
        });

        cy.get('[data-testid="checkout-form"]').should('have.class', 'active');

        cy.captureMetrics('Checkout Form Opened');

        // Step 6: Fill checkout form
        cy.log('📍 Step 6: Filling checkout form');
        const customerData = {
            name: 'John Doe',
            email: 'john.doe@example.com',
            phone: '1234567890',
            address: '123 Main St, City, State 12345'
        };

        cy.measureInteraction('Fill Checkout Form', () => {
            cy.get('[data-testid="customer-name"]').type(customerData.name);
            cy.get('[data-testid="customer-email"]').type(customerData.email);
            cy.get('[data-testid="customer-phone"]').type(customerData.phone);
            cy.get('[data-testid="customer-address"]').type(customerData.address);
        });

        cy.captureMetrics('Checkout Form Filled');

        // Step 7: Place order
        cy.log('📍 Step 7: Placing order');
        cy.intercept('POST', '/api/checkout/*').as('placeOrder');

        cy.measureInteraction('Place Order', () => {
            cy.get('[data-testid="place-order-btn"]').click();
        });

        // Checkout API might take longer
        cy.measureApiCall('@placeOrder', 1000);

        // Verify success message
        cy.get('[data-testid="success-message"]').should('have.class', 'active');
        cy.get('#orderId').should('not.be.empty');

        cy.captureMetrics('Order Placed Successfully');

        // Step 8: Continue shopping
        cy.log('📍 Step 8: Continuing shopping');
        cy.measureInteraction('Continue Shopping', () => {
            cy.get('[data-testid="continue-shopping"]').click();
        });

        // Verify modal closed and cart is empty
        cy.get('[data-testid="cart-modal"]').should('not.have.class', 'active');
        cy.get('[data-testid="cart-icon"]').within(() => {
            cy.get('.cart-count').should('contain', '0');
        });

        cy.captureMetrics('Journey Completed');

        // Final performance assertions
        cy.log('📊 Validating performance thresholds');
        cy.assertPerformance('pageLoad', 3000);
        cy.assertPerformance('apiCall', 1000);
    });

    it('should handle cart operations efficiently', () => {
        cy.log('🛒 Testing cart operations performance');

        cy.intercept('GET', '/api/products').as('getProducts');
        cy.intercept('POST', '/api/cart/*').as('addToCart');
        cy.intercept('DELETE', '/api/cart/*/*').as('removeFromCart');

        cy.visit('/');
        cy.wait('@getProducts');

        // Add multiple items quickly
        cy.log('Adding multiple items');
        for (let i = 1; i <= 3; i++) {
            cy.get(`[data-testid="add-to-cart-${i}"]`).click();
            cy.wait('@addToCart');
        }

        // Open cart
        cy.get('[data-testid="cart-icon"]').click();
        cy.get('[data-testid="cart-modal"]').should('have.class', 'active');

        // Remove items
        cy.log('Removing items');
        cy.get('[data-testid="remove-1"]').click();
        cy.measureApiCall('@removeFromCart', 300);

        cy.captureMetrics('Cart Operations Test');

        // Verify performance
        cy.assertPerformance('apiCall', 500);
    });

    it('should load products page within performance budget', () => {
        cy.log('⚡ Testing page load performance');

        cy.intercept('GET', '/api/products').as('getProducts');

        const startTime = Date.now();
        cy.visit('/');

        cy.wait('@getProducts').then(() => {
            const loadTime = Date.now() - startTime;

            cy.task('logPerformance', {
                type: 'fullPageLoad',
                duration: loadTime,
                metric: 'Complete Page Load'
            });

            // Assert page loads within 2 seconds
            expect(loadTime).to.be.lessThan(2000);
        });

        // Verify all products rendered
        cy.get('[data-testid^="product-"]').should('have.length.greaterThan', 5);

        cy.captureMetrics('Products Page Performance');
    });
});

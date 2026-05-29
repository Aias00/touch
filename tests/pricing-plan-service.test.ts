import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildDefaultPricingPlanSeeds,
} from '../src/shared/models/pricing-plan';
import {
  getStaticPricingItem,
  mergePricingItemWithPlan,
} from '../src/shared/services/pricing-content';

test('default pricing seeds cover all public pricing product ids', () => {
  const seeds = buildDefaultPricingPlanSeeds();
  const productIds = seeds.map((item) => item.productId);

  assert.ok(productIds.includes('starter'));
  assert.ok(productIds.includes('standard-monthly'));
  assert.ok(productIds.includes('premium-yearly'));
  assert.equal(new Set(productIds).size, productIds.length);
});

test('yearly plans are seeded hidden by default', () => {
  const seeds = buildDefaultPricingPlanSeeds().filter(
    (item) => item.groupName === 'yearly'
  );

  assert.ok(seeds.length > 0);
  for (const item of seeds) {
    assert.equal(item.enabled, false);
  }
});

test('merged pricing item uses db-backed operational fields', () => {
  const staticItem = getStaticPricingItem('zh', 'standard-monthly');
  assert.ok(staticItem);

  const merged = mergePricingItemWithPlan({
    item: staticItem!,
    locale: 'zh',
    plan: {
      id: 'plan-1',
      productId: 'standard-monthly',
      groupName: 'monthly',
      interval: 'month',
      currency: 'CNY',
      amount: 1600,
      originalAmount: 2000,
      creditsAmount: 200,
      creditsValidDays: 30,
      paymentProductId: '',
      paymentLink: '',
      paymentProviders: '["stripe"]',
      isFeatured: true,
      enabled: true,
      archived: false,
      sort: 4,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  assert.equal(merged.price, '¥16');
  assert.equal(merged.original_price, '¥20');
  assert.equal(merged.credits, 200);
  assert.deepEqual(merged.payment_providers, ['stripe']);
});

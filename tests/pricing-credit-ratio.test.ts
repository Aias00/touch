import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type PricingItem = {
  product_id: string;
  currency: string;
  amount: number;
  credits?: number;
  interval: 'one-time' | 'month' | 'year' | 'day' | 'week';
  unit?: string;
};

function loadPricing(locale: 'zh' | 'en') {
  const file = join(process.cwd(), `src/config/locale/messages/${locale}/pages/pricing.json`);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  return json.page.sections.pricing.items as PricingItem[];
}

for (const locale of ['zh', 'en'] as const) {
  test(`${locale} one-time and yearly pricing packages follow CNY 1 = 10 credits`, () => {
    const items = loadPricing(locale);

    for (const item of items.filter((item) => item.interval !== 'month')) {
      assert.equal(item.currency, 'CNY', `${locale}:${item.product_id} should default to CNY`);
      assert.ok(typeof item.credits === 'number' && item.credits > 0, `${locale}:${item.product_id} should define credits`);
      assert.equal(item.amount, item.credits! * 10, `${locale}:${item.product_id} amount should equal credits * 10 cents`);
    }
  });

  test(`${locale} monthly pricing packages are discounted to 80% of one-time credits ratio`, () => {
    const items = loadPricing(locale).filter((item) => item.interval === 'month');

    for (const item of items) {
      assert.equal(item.currency, 'CNY', `${locale}:${item.product_id} should default to CNY`);
      assert.ok(typeof item.credits === 'number' && item.credits > 0, `${locale}:${item.product_id} should define credits`);
      assert.equal(item.amount, item.credits! * 8, `${locale}:${item.product_id} monthly amount should equal credits * 8 cents`);
    }
  });

  test(`${locale} yearly packages use yearly units`, () => {
    const items = loadPricing(locale).filter((item) => item.interval === 'year');
    const expectedUnit = locale === 'zh' ? '/ 年' : '/ year';
    for (const item of items) {
      assert.equal(item.unit, expectedUnit, `${locale}:${item.product_id} should use yearly unit`);
    }
  });
}

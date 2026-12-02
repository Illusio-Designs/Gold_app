const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../config/db');
const { getProductPage } = require('../controllers/productController');

test('paged storefront returns images and a next-page marker', async (t) => {
  t.mock.method(db, 'query', (sql, params, callback) => {
    assert.match(sql, /status = 'active'/);
    assert.match(sql, /category_id = \?/);
    assert.match(sql, /LIMIT \? OFFSET \?/);
    assert.deepEqual(params, [123, 3, 0]);
    callback(null, [
      { id: 1, image: '["first.webp","second.webp"]' },
      { id: 2, image: 'third.webp' },
      { id: 3, image: 'fourth.webp' },
    ]);
  });
  const response = await new Promise((resolve) => {
    getProductPage({ query: { categoryId: '123', limit: '2', offset: '0' } }, {
      json: resolve,
      status() { throw new Error('Unexpected error'); },
    });
  });
  assert.deepEqual(response.data.map((product) => product.id), [1, 2]);
  assert.deepEqual(response.data[0].images, ['first.webp', 'second.webp']);
  assert.deepEqual(response.pagination, { limit: 2, offset: 0, hasMore: true });
});

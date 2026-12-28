const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
const pantryRoutes = require('../src/pantryRoutes');
const shoppingRoutes = require('../src/shoppingRoutes');
const planRoutes = require('../src/planRoutes');
const { optionalAuth } = require('../src/auth');
const { ensureDefaultHousehold } = require('../src/householdContext');
const apiErrorHandler = require('../src/errorHandler');
const FoodItem = require('../src/FoodItem');

const databaseName = `pantrypal_test_${process.pid}_${Date.now()}`;
const app = express();
app.use(express.json());
app.use(optionalAuth);
app.use('/api/pantry', pantryRoutes);
app.use('/api/shopping', shoppingRoutes);
app.use('/api/plans', planRoutes);
app.get('/__test/error', () => { throw new Error('private test stack'); });
app.use(apiErrorHandler);

let server;
let baseUrl;
let household;

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Household-Id': String(household._id),
      ...options.headers,
    },
  });
  const body = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : await response.text();
  return { response, body };
}

async function createPantryItem(name, quantity, unit, price) {
  const { response, body } = await request('/api/pantry', {
    method: 'POST',
    body: JSON.stringify({
      name,
      category: 'Pantry',
      amount: `${quantity} ${unit}`,
      quantity,
      unit,
      price,
      expiresAt: '2027-01-30',
    }),
  });
  assert.equal(response.status, 201);
  return body.data;
}

async function createShoppingItem(name, amount, estimatedPrice) {
  const { response, body } = await request('/api/shopping', {
    method: 'POST',
    body: JSON.stringify({ name, amount, estimatedPrice }),
  });
  assert.equal(response.status, 201);
  return body.data;
}

before(async () => {
  await mongoose.connect(`mongodb://127.0.0.1:27017/${databaseName}`);
  household = await ensureDefaultHousehold();
  await new Promise(resolve => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

test('malformed pantry and plan IDs return JSON 400 without stack traces', async () => {
  const pantry = await request('/api/pantry/not-an-object-id', { method: 'PATCH', body: '{}' });
  assert.equal(pantry.response.status, 400);
  assert.equal(typeof pantry.body.error, 'string');

  const plan = await request('/api/plans/not-an-object-id', { method: 'DELETE' });
  assert.equal(plan.response.status, 400);
  assert.equal(typeof plan.body.error, 'string');

  const internal = await request('/__test/error');
  assert.equal(internal.response.status, 500);
  assert.deepEqual(internal.body, { error: 'Internal server error.' });
  assert.equal(JSON.stringify(internal.body).includes('private test stack'), false);
});

test('valid but missing pantry and plan IDs return JSON 404', async () => {
  const missingId = new mongoose.Types.ObjectId().toString();
  const pantry = await request(`/api/pantry/${missingId}`, { method: 'PATCH', body: '{}' });
  assert.equal(pantry.response.status, 404);
  assert.match(pantry.body.error, /Pantry item not found/);

  const plan = await request(`/api/plans/${missingId}`, { method: 'DELETE' });
  assert.equal(plan.response.status, 404);
  assert.match(plan.body.error, /Planned meal not found/);
});

test('pantry quantity updates regenerate amount when amount is omitted', async () => {
  const item = await createPantryItem('Quantity Sync Rice', 2, 'kg', 5);
  const { response, body } = await request(`/api/pantry/${item._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ quantity: 3.5 }),
  });
  assert.equal(response.status, 200);
  assert.equal(body.data.quantity, 3.5);
  assert.equal(body.data.amount, '3.5 kg');

  const withChangedUnit = await request(`/api/pantry/${item._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ quantity: 4, unit: 'bags' }),
  });
  assert.equal(withChangedUnit.response.status, 200);
  assert.equal(withChangedUnit.body.data.amount, '4 bags');
});

test('shopping purchase stores exact delta and undo restores existing pantry values', async () => {
  const pantry = await createPantryItem('Rollback Rice', 10, 'kg', 20);
  const shopping = await createShoppingItem('Rollback Rice', '2 kg', 4);

  const purchased = await request(`/api/shopping/${shopping._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ done: true }),
  });
  assert.equal(purchased.response.status, 200);
  assert.equal(purchased.body.data.purchaseDelta.quantity, 2);
  assert.equal(purchased.body.data.purchaseDelta.price, 4);

  const repeatedPurchase = await request(`/api/shopping/${shopping._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ done: true }),
  });
  assert.equal(repeatedPurchase.response.status, 200);
  let savedPantry = await FoodItem.findById(pantry._id).lean();
  assert.equal(savedPantry.quantity, 12);
  assert.equal(savedPantry.price, 24);

  const undone = await request(`/api/shopping/${shopping._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ done: false }),
  });
  assert.equal(undone.response.status, 200);
  assert.equal(undone.body.data.done, false);
  savedPantry = await FoodItem.findById(pantry._id).lean();
  assert.equal(savedPantry.quantity, 10);
  assert.equal(savedPantry.price, 20);
  assert.equal(savedPantry.amount, '10 kg');
});

test('undo removes a pantry item created by purchase when it has not changed', async () => {
  const shopping = await createShoppingItem('New Purchase Apples', '3 pieces', 6);
  const purchased = await request(`/api/shopping/${shopping._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ done: true }),
  });
  assert.equal(purchased.response.status, 200);
  const pantryId = purchased.body.data.pantryItemId;
  assert.ok(await FoodItem.exists({ _id: pantryId }));

  const undone = await request(`/api/shopping/${shopping._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ done: false }),
  });
  assert.equal(undone.response.status, 200);
  assert.equal(await FoodItem.exists({ _id: pantryId }), null);
});

test('undo refuses to overwrite pantry changes made after purchase', async () => {
  const pantry = await createPantryItem('Protected Purchase Oats', 4, 'bags', 8);
  const shopping = await createShoppingItem('Protected Purchase Oats', '2 bags', 5);
  const purchased = await request(`/api/shopping/${shopping._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ done: true }),
  });
  assert.equal(purchased.response.status, 200);

  const edited = await request(`/api/pantry/${pantry._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ quantity: 9 }),
  });
  assert.equal(edited.response.status, 200);

  const undo = await request(`/api/shopping/${shopping._id}`, {
    method: 'PATCH',
    body: JSON.stringify({ done: false }),
  });
  assert.equal(undo.response.status, 409);
  assert.match(undo.body.error, /Pantry stock changed/);
  assert.equal(undo.body.data, undefined);

  const shoppingAfterConflict = await request('/api/shopping');
  assert.equal(shoppingAfterConflict.body.data.find(row => row._id === shopping._id).done, true);
  const pantryAfterConflict = await FoodItem.findById(pantry._id).lean();
  assert.equal(pantryAfterConflict.quantity, 9);
});

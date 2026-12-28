const express = require('express');
const mongoose = require('mongoose');
const ShoppingItem = require('./ShoppingItem');
const FoodItem = require('./FoodItem');
const InventoryActivity = require('./InventoryActivity');
const { getHousehold } = require('./householdContext');
const router = express.Router();

class RouteError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function revisionFilter(revision) {
  return revision === 0
    ? { $or: [{ inventoryRevision: 0 }, { inventoryRevision: { $exists: false } }] }
    : { inventoryRevision: revision };
}

function supportsTransactions() {
  const topology = mongoose.connection.client?.topology?.description?.type;
  return topology === 'ReplicaSetWithPrimary' || topology === 'Sharded';
}

async function updateShoppingItem(req, household, session) {
  const query = ShoppingItem.findOne({ _id: req.params.id, householdId: household._id });
  if (session) query.session(session);
  const item = await query;
  if (!item) throw new RouteError(404, 'Shopping item not found.');

  const update = {};
  if (typeof req.body?.done === 'boolean') update.done = req.body.done;
  if (typeof req.body?.amount === 'string') update.amount = req.body.amount.slice(0, 40);
  if (Number.isFinite(Number(req.body?.estimatedPrice))) update.estimatedPrice = Math.max(0, Number(req.body.estimatedPrice));
  if (typeof req.body?.assignedTo === 'string') update.assignedTo = req.body.assignedTo.slice(0, 60);

  if (req.body?.done === true && !item.done) {
    const match = String(item.amount || '1 item').trim().match(/^([0-9]+(?:[.,][0-9]+)?|½|¼|¾)?\s*(.*)$/);
    const fraction = { '½': 0.5, '¼': 0.25, '¾': 0.75 };
    const quantity = fraction[match?.[1]] ?? (Number(String(match?.[1] || '1').replace(',', '.')) || 1);
    const unit = match?.[2]?.trim() || 'item';
    const price = Number(item.estimatedPrice || 0);
    const expiresAt = new Date(Date.now() + 7 * 86400000);
    let pantryItem = await FoodItem.findOne({
      householdId: household._id,
      name: { $regex: '^' + item.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', $options: 'i' },
      used: false,
      wasted: false,
    }).session(session);
    let purchaseDelta;

    if (pantryItem) {
      const previousQuantity = Number(pantryItem.quantity || 0);
      const previousPrice = Number(pantryItem.price || 0);
      const previousAmount = pantryItem.amount;
      const revision = Number(pantryItem.inventoryRevision || 0);
      const effectiveUnit = pantryItem.unit || unit;
      const updated = await FoodItem.findOneAndUpdate({
        _id: pantryItem._id,
        householdId: household._id,
        used: false,
        wasted: false,
        ...revisionFilter(revision),
      }, {
        $set: {
          quantity: previousQuantity + quantity,
          amount: `${previousQuantity + quantity} ${effectiveUnit}`,
          price: previousPrice + price,
          inventoryRevision: revision + 1,
        },
      }, { returnDocument: 'after', runValidators: true, session });
      if (!updated) throw new RouteError(409, 'Pantry item changed while applying this purchase. Refresh and try again.');
      pantryItem = updated;
      purchaseDelta = {
        quantity, price, createdPantryItem: false, expectedRevision: revision + 1,
        previousQuantity, previousPrice, previousAmount,
      };
    } else {
      const [created] = await FoodItem.create([{
        householdId: household._id,
        name: item.name,
        category: item.category,
        amount: item.amount,
        quantity,
        unit,
        expiresAt,
        price,
        dateLabel: 'Best before',
        storageLocation: item.category === 'Produce' || item.category === 'Dairy' ? 'Refrigerator' : 'Pantry',
        purchaseDate: new Date(),
        expiryConfidence: 'Estimated',
      }], { session });
      pantryItem = created;
      purchaseDelta = {
        quantity, price, createdPantryItem: true, expectedRevision: Number(pantryItem.inventoryRevision || 0),
      };
    }

    await InventoryActivity.create([{
      householdId: household._id,
      itemId: pantryItem._id,
      itemName: pantryItem.name,
      memberName: req.householdMember?.name || req.get('X-Member-Name') || '',
      action: 'added',
      amount: item.amount,
      quantity,
      price,
    }], { session });
    item.done = true;
    item.purchasedAt = new Date();
    item.pantryItemId = pantryItem._id;
    item.purchaseDelta = purchaseDelta;
  } else if (req.body?.done === false && item.done) {
    const delta = item.purchaseDelta;
    if (!delta || !item.pantryItemId || !Number.isFinite(delta.expectedRevision)) {
      throw new RouteError(409, 'This purchase has no rollback record. Pantry stock was left unchanged.');
    }
    const filter = {
      _id: item.pantryItemId,
      householdId: household._id,
      used: false,
      wasted: false,
      ...revisionFilter(delta.expectedRevision),
    };
    if (delta.createdPantryItem) {
      const removed = await FoodItem.deleteOne(filter, { session });
      if (!removed.deletedCount) throw new RouteError(409, 'Pantry stock changed after purchase. The purchase was not undone.');
    } else {
      const restored = await FoodItem.findOneAndUpdate(filter, {
        $set: {
          quantity: delta.previousQuantity,
          price: delta.previousPrice,
          amount: delta.previousAmount,
          inventoryRevision: delta.expectedRevision + 1,
        },
      }, { returnDocument: 'after', runValidators: true, session });
      if (!restored) throw new RouteError(409, 'Pantry stock changed after purchase. The purchase was not undone.');
    }
    item.done = false;
    item.purchasedAt = null;
    item.pantryItemId = null;
    item.purchaseDelta = undefined;
  }

  Object.assign(item, update);
  await item.save({ session });
  return item;
}

router.get('/', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const data = await ShoppingItem.find({ householdId: household._id }).sort({ done: 1, createdAt: -1 }).lean();
    res.json({ data });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const name = String(req.body?.name || '').trim();
    if (name.length < 1 || name.length > 80) return res.status(400).json({ error: 'Enter an item name up to 80 characters.' });
    const item = await ShoppingItem.create({
      householdId: household._id,
      name,
      amount: String(req.body?.amount || '1 item').slice(0, 40),
      category: ['Produce', 'Dairy', 'Bakery', 'Pantry', 'Other'].includes(req.body?.category) ? req.body.category : 'Other',
      estimatedPrice: Math.max(0, Number(req.body?.estimatedPrice) || 0),
      sourceRecipe: String(req.body?.sourceRecipe || '').slice(0, 100),
      sourceType: ['manual', 'recipe', 'low-stock', 'household'].includes(req.body?.sourceType) ? req.body.sourceType : 'manual',
      assignedTo: String(req.body?.assignedTo || '').slice(0, 60),
    });
    res.status(201).json({ data: item });
  } catch (error) { next(error); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    let item;
    if (supportsTransactions()) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          item = await updateShoppingItem(req, household, session);
        });
      } finally {
        await session.endSession();
      }
    } else {
      item = await updateShoppingItem(req, household, null);
    }
    res.json({ data: item });
  } catch (error) {
    if (error instanceof RouteError) return res.status(error.status).json({ error: error.message });
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const item = await ShoppingItem.findOneAndDelete({ _id: req.params.id, householdId: household._id });
    if (!item) return res.status(404).json({ error: 'Shopping item not found.' });
    res.json({ data: item });
  } catch (error) { next(error); }
});

module.exports = router;

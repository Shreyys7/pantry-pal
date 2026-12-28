const express = require('express');
const ShoppingItem = require('./ShoppingItem');
const FoodItem = require('./FoodItem');
const InventoryActivity = require('./InventoryActivity');
const { getHousehold } = require('./householdContext');
const router = express.Router();
router.get('/', async (req, res, next) => { try { const h = await getHousehold(req); if (!h) return res.status(404).json({ error: 'Household not found.' }); const data = await ShoppingItem.find({ householdId: h._id }).sort({ done: 1, createdAt: -1 }).lean(); res.json({ data }); } catch (error) { next(error); } });
router.post('/', async (req, res, next) => { try { const h = await getHousehold(req); if (!h) return res.status(404).json({ error: 'Household not found.' }); const name = String(req.body?.name || '').trim(); if (name.length < 1 || name.length > 80) return res.status(400).json({ error: 'Enter an item name up to 80 characters.' }); const item = await ShoppingItem.create({ householdId: h._id, name, amount: String(req.body?.amount || '1 item').slice(0, 40), category: ['Produce','Dairy','Bakery','Pantry','Other'].includes(req.body?.category) ? req.body.category : 'Other', estimatedPrice: Math.max(0, Number(req.body?.estimatedPrice) || 0), sourceRecipe: String(req.body?.sourceRecipe || '').slice(0, 100), sourceType: ['manual','recipe','low-stock','household'].includes(req.body?.sourceType) ? req.body.sourceType : 'manual', assignedTo: String(req.body?.assignedTo || '').slice(0, 60) }); res.status(201).json({ data: item }); } catch (error) { next(error); } });
router.patch('/:id', async (req, res, next) => { try { const h = await getHousehold(req); if (!h) return res.status(404).json({ error: 'Household not found.' }); const update = {}; if (typeof req.body?.done === 'boolean') update.done = req.body.done; if (typeof req.body?.amount === 'string') update.amount = req.body.amount.slice(0, 40); if (Number.isFinite(Number(req.body?.estimatedPrice))) update.estimatedPrice = Math.max(0, Number(req.body.estimatedPrice)); if (typeof req.body?.assignedTo === 'string') update.assignedTo = req.body.assignedTo.slice(0, 60);
    const item = await ShoppingItem.findOne({ _id: req.params.id, householdId: h._id });
    if (!item) return res.status(404).json({ error: 'Shopping item not found.' });
    if (req.body?.done === true) {
      update.purchasedAt = new Date();
      const match = String(item.amount || '1 item').trim().match(/^([0-9]+(?:[.,][0-9]+)?|½|¼|¾)?\s*(.*)$/);
      const fraction = { '½': 0.5, '¼': 0.25, '¾': 0.75 };
      const quantity = fraction[match?.[1]] ?? (Number(String(match?.[1] || '1').replace(',', '.')) || 1);
      const unit = match?.[2]?.trim() || 'item';
      const expiresAt = new Date(Date.now() + 7 * 86400000);
      let pantryItem = await FoodItem.findOne({ householdId: h._id, name: { $regex: '^' + item.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', $options: 'i' }, used: false, wasted: false });
      if (pantryItem) {
        pantryItem.quantity = Number(pantryItem.quantity || 0) + quantity;
        pantryItem.amount = `${pantryItem.quantity} ${pantryItem.unit || unit}`;
        pantryItem.price = Number(pantryItem.price || 0) + Number(item.estimatedPrice || 0);
        await pantryItem.save();
      } else {
        pantryItem = await FoodItem.create({ householdId: h._id, name: item.name, category: item.category, amount: item.amount, quantity, unit, expiresAt, price: Number(item.estimatedPrice || 0), dateLabel: 'Best before', storageLocation: item.category === 'Produce' || item.category === 'Dairy' ? 'Refrigerator' : 'Pantry', purchaseDate: new Date(), expiryConfidence: 'Estimated' });
      }
      update.pantryItemId = pantryItem._id;
      await InventoryActivity.create({ householdId: h._id, itemId: pantryItem._id, itemName: pantryItem.name, memberName: req.householdMember?.name || req.get('X-Member-Name') || '', action: 'added', amount: item.amount, quantity, price: Number(item.estimatedPrice || 0) });
    }
    if (req.body?.done === false) { update.purchasedAt = null; update.pantryItemId = null; }
    const saved = await ShoppingItem.findOneAndUpdate({ _id: req.params.id, householdId: h._id }, update, { returnDocument: 'after', runValidators: true });
    res.json({ data: saved }); } catch (error) { next(error); } });
router.delete('/:id', async (req, res, next) => { try { const h = await getHousehold(req); if (!h) return res.status(404).json({ error: 'Household not found.' }); const item = await ShoppingItem.findOneAndDelete({ _id: req.params.id, householdId: h._id }); if (!item) return res.status(404).json({ error: 'Shopping item not found.' }); res.json({ data: item }); } catch (error) { next(error); } });
module.exports = router;

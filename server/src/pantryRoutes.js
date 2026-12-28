const express = require('express');
const FoodItem = require('./FoodItem');
const InventoryActivity = require('./InventoryActivity');
const { getHousehold } = require('./householdContext');
const router = express.Router();
const categories = ['Produce', 'Dairy', 'Bakery', 'Pantry', 'Other'];

router.param('id', (req, res, next, id) => {
  if (!/^[a-f\d]{24}$/i.test(id)) return res.status(400).json({ error: 'Invalid pantry item ID.' });
  next();
});

router.get('/', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const data = await FoodItem.find({ householdId: household._id, used: false, wasted: false }).sort({ expiresAt: 1 }).lean();
    res.json({ data });
  } catch (error) { next(error); }
});
router.get('/history', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const data = await InventoryActivity.find({ householdId: household._id }).sort({ occurredAt: -1 }).limit(30).lean();
    res.json({ data });
  } catch (error) { next(error); }
});
router.post('/', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const { name, category = 'Other', amount = '1 item', quantity = 1, unit = 'item', expiresAt, barcode = '', price = 0, lowStock = false, dateLabel = 'Unknown', storageLocation = 'Pantry', purchaseDate = null, openedDate = null, frozen = false, expiryConfidence = 'Unknown' } = req.body ?? {};
    const fields = {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) fields.name = 'Enter a name between 2 and 80 characters.';
    if (!categories.includes(category)) fields.category = 'Choose a valid category.';
    if (typeof amount !== 'string' || amount.trim().length > 40) fields.amount = 'Keep the quantity under 40 characters.';
    if (!expiresAt || Number.isNaN(Date.parse(expiresAt))) fields.expiresAt = 'Choose a valid use-by date.';
    if (!Number.isFinite(Number(price)) || Number(price) < 0) fields.price = 'Enter a non-negative price.';
    if (!Number.isFinite(Number(quantity)) || Number(quantity) <= 0 || Number(quantity) > 1000000) fields.quantity = 'Enter a quantity greater than zero.';
    if (typeof unit !== 'string' || unit.trim().length > 20) fields.unit = 'Enter a unit under 20 characters.';
    if (Object.keys(fields).length) return res.status(400).json({ error: 'Please check the item details.', fields });
    if (!['Use by','Best before','Sell by','Expires on','Unknown'].includes(dateLabel)) fields.dateLabel = 'Choose a valid date label.';
    if (!['Pantry','Refrigerator','Freezer','Other'].includes(storageLocation)) fields.storageLocation = 'Choose a valid storage location.';
    if (!['Known','Estimated','Unknown'].includes(expiryConfidence)) fields.expiryConfidence = 'Choose a valid expiry confidence.';
    if (Object.keys(fields).length) return res.status(400).json({ error: 'Please check the item details.', fields });
    const item = await FoodItem.create({ householdId: household._id, name: name.trim(), category, amount: amount.trim() || '1 item', quantity: Number(quantity), unit: unit.trim() || 'item', expiresAt, barcode, price: Number(price) || 0, lowStock: Boolean(lowStock), dateLabel, storageLocation, purchaseDate: purchaseDate || null, openedDate: openedDate || null, frozen: Boolean(frozen), expiryConfidence });
    await InventoryActivity.create({ householdId: household._id, itemId: item._id, itemName: item.name, memberName: req.householdMember?.name || req.get('X-Member-Name') || '', action: 'added', amount: item.amount, quantity: item.quantity, price: item.price });
    res.status(201).json({ data: item });
  } catch (error) { next(error); }
});
router.patch('/:id', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const update = {};
    if (typeof req.body?.name === 'string') update.name = req.body.name.trim();
    if (typeof req.body?.amount === 'string') update.amount = req.body.amount.trim();
    if (Number.isFinite(Number(req.body?.quantity)) && Number(req.body.quantity) > 0) update.quantity = Number(req.body.quantity);
    if (typeof req.body?.unit === 'string' && req.body.unit.trim().length <= 20) update.unit = req.body.unit.trim();
    if (categories.includes(req.body?.category)) update.category = req.body.category;
    if (req.body?.expiresAt && !Number.isNaN(Date.parse(req.body.expiresAt))) update.expiresAt = req.body.expiresAt;
    if (Number.isFinite(Number(req.body?.price)) && Number(req.body.price) >= 0) update.price = Number(req.body.price);
    if (typeof req.body?.lowStock === 'boolean') update.lowStock = req.body.lowStock;
    if (['Use by','Best before','Sell by','Expires on','Unknown'].includes(req.body?.dateLabel)) update.dateLabel = req.body.dateLabel;
    if (['Pantry','Refrigerator','Freezer','Other'].includes(req.body?.storageLocation)) update.storageLocation = req.body.storageLocation;
    if (!req.body?.purchaseDate || !Number.isNaN(Date.parse(req.body.purchaseDate))) update.purchaseDate = req.body.purchaseDate || null;
    if (!req.body?.openedDate || !Number.isNaN(Date.parse(req.body.openedDate))) update.openedDate = req.body.openedDate || null;
    if (typeof req.body?.frozen === 'boolean') update.frozen = req.body.frozen;
    if (['Known','Estimated','Unknown'].includes(req.body?.expiryConfidence)) update.expiryConfidence = req.body.expiryConfidence;
    if (update.quantity !== undefined && update.amount === undefined) {
      const current = await FoodItem.findOne({ _id: req.params.id, householdId: household._id, used: false, wasted: false });
      if (!current) return res.status(404).json({ error: 'Pantry item not found.' });
      const quantity = update.quantity;
      const unit = update.unit ?? current.unit ?? 'item';
      update.amount = `${quantity} ${unit}`;
    }
    const item = await FoodItem.findOneAndUpdate({ _id: req.params.id, householdId: household._id, used: false, wasted: false }, {
      $set: update,
      $inc: { inventoryRevision: 1 },
    }, { returnDocument: 'after', runValidators: true });
    if (!item) return res.status(404).json({ error: 'Pantry item not found.' });
    await InventoryActivity.create({ householdId: household._id, itemId: item._id, itemName: item.name, memberName: req.householdMember?.name || req.get('X-Member-Name') || '', action: 'updated', amount: item.amount, quantity: item.quantity, price: item.price });
    res.json({ data: item });
  } catch (error) { next(error); }
});
async function archiveItem(req, res, next, action) {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const item = await FoodItem.findOne({ _id: req.params.id, householdId: household._id, used: false, wasted: false });
    if (!item) return res.status(404).json({ error: 'Pantry item not found.' });
    const currentQuantity = Number(item.quantity) || 1;
    const requested = req.body?.quantity === undefined ? currentQuantity : Number(req.body.quantity);
    if (!Number.isFinite(requested) || requested <= 0 || requested > currentQuantity + 0.000001) return res.status(400).json({ error: `Enter an amount from 0.001 to ${currentQuantity} ${item.unit || 'item'}.` });
    const consumed = Math.min(currentQuantity, requested);
    const consumedPrice = item.price * (consumed / currentQuantity);
    const remaining = Math.max(0, currentQuantity - consumed);
    const memberName = req.householdMember?.name || req.get('X-Member-Name') || '';
    await InventoryActivity.create({ householdId: household._id, itemId: item._id, itemName: item.name, memberName, action, amount: `${consumed} ${item.unit || 'item'}`, quantity: consumed, price: consumedPrice });
    if (remaining <= 0.000001) {
      item[action === 'used' ? 'used' : 'wasted'] = true;
      item.inventoryRevision = Number(item.inventoryRevision || 0) + 1;
      await item.save();
      return res.json({ data: item, removed: true });
    }
    item.quantity = remaining;
    item.price = Math.max(0, item.price - consumedPrice);
    item.amount = `${remaining} ${item.unit || 'item'}`;
    item.inventoryRevision = Number(item.inventoryRevision || 0) + 1;
    await item.save();
    res.json({ data: item, removed: false });
  } catch (error) { next(error); }
}
router.patch('/:id/use', (req, res, next) => archiveItem(req, res, next, 'used'));
router.patch('/:id/waste', (req, res, next) => archiveItem(req, res, next, 'wasted'));
router.patch('/:id/snooze', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const days = Math.max(1, Math.min(14, Number(req.body?.days) || 1));
    const snoozedUntil = new Date(Date.now() + days * 86400000);
    const item = await FoodItem.findOneAndUpdate({ _id: req.params.id, householdId: household._id, used: false, wasted: false }, { $set: { snoozedUntil }, $inc: { inventoryRevision: 1 } }, { returnDocument: 'after', runValidators: true });
    if (!item) return res.status(404).json({ error: 'Pantry item not found.' });
    res.json({ data: item });
  } catch (error) { next(error); }
});
router.patch('/:id/restore', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const item = await FoodItem.findOneAndUpdate({ _id: req.params.id, householdId: household._id, $or: [{ used: true }, { wasted: true }] }, { $set: { used: false, wasted: false }, $inc: { inventoryRevision: 1 } }, { returnDocument: 'after' });
    if (!item) return res.status(404).json({ error: 'Archived item not found.' });
    await InventoryActivity.create({ householdId: household._id, itemId: item._id, itemName: item.name, memberName: req.householdMember?.name || req.get('X-Member-Name') || '', action: 'updated', amount: item.amount, quantity: item.quantity, price: item.price });
    res.json({ data: item });
  } catch (error) { next(error); }
});
router.get('/lookup/:barcode', async (req, res) => {
  const raw = String(req.params.barcode || '').trim();
  const barcode = raw.replace(/\D/g, '');
  if (barcode.length < 8 || barcode.length > 14) return res.status(400).json({ error: 'Enter a valid product barcode.' });
  try {
    const response = await fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(barcode) + '.json?fields=code,product_name,product_name_en,brands,categories_tags,quantity');
    if (!response.ok) return res.status(502).json({ error: 'Product lookup is temporarily unavailable.' });
    const result = await response.json();
    if (result.status !== 1 || !result.product) return res.status(404).json({ error: 'We could not find this barcode. You can still enter the item manually.' });
    const product = result.product;
    const categoryText = (product.categories_tags || []).join(' ').toLowerCase();
    const category = /dairy|milk|cheese|yogurt/.test(categoryText) ? 'Dairy' : /bread|bakery/.test(categoryText) ? 'Bakery' : /fruit|vegetable|produce/.test(categoryText) ? 'Produce' : 'Pantry';
    res.json({ data: { barcode, name: product.product_name_en || product.product_name || '', brand: product.brands || '', category, amount: product.quantity || '' } });
  } catch (error) {
    console.error('Product lookup failed:', error.message);
    res.status(502).json({ error: 'Could not reach the product catalogue. Please try again or enter the item manually.' });
  }
});
module.exports = router;

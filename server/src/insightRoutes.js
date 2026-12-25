const express = require('express');
const FoodItem = require('./FoodItem');
const InventoryActivity = require('./InventoryActivity');
const { getHousehold } = require('./householdContext');
const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const now = new Date();
    const since30 = new Date(now.getTime() - 30 * 86400000);
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const [active, activities, added30, used30, wasted30, spend30, monthActivities, usedQuantity30, wastedQuantity30] = await Promise.all([
      FoodItem.find({ householdId: household._id, used: false, wasted: false }).lean(),
      InventoryActivity.find({ householdId: household._id, occurredAt: { $gte: since30 } }).sort({ occurredAt: -1 }).limit(20).lean(),
      InventoryActivity.countDocuments({ householdId: household._id, action: 'added', occurredAt: { $gte: since30 } }),
      InventoryActivity.countDocuments({ householdId: household._id, action: 'used', occurredAt: { $gte: since30 } }),
      InventoryActivity.countDocuments({ householdId: household._id, action: 'wasted', occurredAt: { $gte: since30 } }),
      InventoryActivity.aggregate([{ $match: { householdId: household._id, action: 'added', occurredAt: { $gte: since30 } } }, { $group: { _id: null, total: { $sum: '$price' } } }]),
      InventoryActivity.find({ householdId: household._id, occurredAt: { $gte: monthStart }, action: { $in: ['added', 'used', 'wasted'] } }).select('action price quantity occurredAt').lean(),
      InventoryActivity.aggregate([{ $match: { householdId: household._id, action: 'used', occurredAt: { $gte: since30 } } }, { $group: { _id: null, total: { $sum: '$quantity' } } }]),
      InventoryActivity.aggregate([{ $match: { householdId: household._id, action: 'wasted', occurredAt: { $gte: since30 } } }, { $group: { _id: null, total: { $sum: '$quantity' } } }]),
    ]);
    const monthly = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
      const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
      return { month, label: date.toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }), spend: 0, saved: 0, wasted: 0, usedQuantity: 0, wastedQuantity: 0 };
    });
    const byMonth = new Map(monthly.map(row => [row.month, row]));
    for (const activity of monthActivities) {
      const date = new Date(activity.occurredAt);
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
      const bucket = byMonth.get(key);
      if (!bucket) continue;
      if (activity.action === 'added') bucket.spend += activity.price || 0;
      if (activity.action === 'used') { bucket.saved += activity.price || 0; bucket.usedQuantity += activity.quantity || 0; }
      if (activity.action === 'wasted') { bucket.wasted += activity.price || 0; bucket.wastedQuantity += activity.quantity || 0; }
    }
    const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const expiringSoon = active.filter(item => {
      const expiry = new Date(item.expiresAt);
      const expiryUTC = Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth(), expiry.getUTCDate());
      const days = Math.round((expiryUTC - todayUTC) / 86400000);
      return Number.isFinite(days) && days >= 0 && days <= (household.preferences?.expiryReminderDays || 3);
    }).length;
    res.json({ data: {
      activeItems: active.length,
      lowStock: active.filter(item => item.lowStock).length,
      expiringSoon,
      added30,
      used30,
      wasted30,
      usedQuantity30: usedQuantity30[0]?.total || 0,
      wastedQuantity30: wastedQuantity30[0]?.total || 0,
      spend30: spend30[0]?.total || 0,
      inventoryValue: active.reduce((sum, item) => sum + (item.price || 0), 0),
      savedValue: monthly.reduce((sum, row) => sum + row.saved, 0),
      wastedValue: monthly.reduce((sum, row) => sum + row.wasted, 0),
      monthly,
      activities,
    } });
  } catch (error) { next(error); }
});

module.exports = router;

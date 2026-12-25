const express = require('express');
const FoodItem = require('./FoodItem');
const ShoppingItem = require('./ShoppingItem');
const MealPlan = require('./MealPlan');
const InventoryActivity = require('./InventoryActivity');
const { getHousehold } = require('./householdContext');
const router = express.Router();

const csvCell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
router.get('/csv', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const [food, shopping, plans, activities] = await Promise.all([
      FoodItem.find({ householdId: household._id }).lean(),
      ShoppingItem.find({ householdId: household._id }).lean(),
      MealPlan.find({ householdId: household._id }).lean(),
      InventoryActivity.find({ householdId: household._id }).sort({ occurredAt: -1 }).lean(),
    ]);
    const rows = [['Type', 'Name', 'Category', 'Amount', 'Date', 'Status', 'Price', 'Details']];
    for (const item of food) rows.push(['Pantry', item.name, item.category, item.amount, new Date(item.expiresAt).toISOString().slice(0, 10), item.used ? 'Used' : item.wasted ? 'Wasted' : item.lowStock ? 'Low stock' : 'Active', item.price || 0, item.barcode || '']);
    for (const item of shopping) rows.push(['Shopping', item.name, item.category, item.amount, item.createdAt ? new Date(item.createdAt).toISOString().slice(0, 10) : '', item.done ? 'Bought' : 'Needed', item.estimatedPrice || 0, item.sourceRecipe || '']);
    for (const plan of plans) rows.push(['Meal plan', plan.meal?.name || '', plan.mealType || 'Dinner', `${plan.servings} servings`, new Date(plan.date).toISOString().slice(0, 10), 'Planned', '', plan.meal?.description || '']);
    for (const activity of activities) rows.push(['Activity', activity.itemName, '', activity.amount, new Date(activity.occurredAt).toISOString().slice(0, 10), activity.action, activity.price || 0, activity.memberName || '']);
    const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pantry-pal-export.csv"');
    res.send(csv);
  } catch (error) { next(error); }
});

module.exports = router;

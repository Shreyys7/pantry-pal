const express = require('express');
const MealPlan = require('./MealPlan');
const { getHousehold } = require('./householdContext');
const router = express.Router();
router.param('id', (req, res, next, id) => {
  if (!/^[a-f\d]{24}$/i.test(id)) return res.status(400).json({ error: 'Invalid planned meal ID.' });
  next();
});
router.get('/', async (req, res, next) => { try { const h = await getHousehold(req); if (!h) return res.status(404).json({ error: 'Household not found.' }); const data = await MealPlan.find({ householdId: h._id }).sort({ date: 1 }).lean(); res.json({ data }); } catch (error) { next(error); } });
router.post('/', async (req, res, next) => { try { const h = await getHousehold(req); if (!h) return res.status(404).json({ error: 'Household not found.' }); const { date, meal, mealType = 'Dinner', servings = 2, note = '' } = req.body || {}; if (!date || Number.isNaN(Date.parse(date)) || !meal || typeof meal.name !== 'string') return res.status(400).json({ error: 'Choose a date and a recipe to plan.' }); if (!['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(mealType)) return res.status(400).json({ error: 'Choose a valid meal type.' }); const item = await MealPlan.create({ householdId: h._id, date, meal, mealType, servings: Math.max(1, Math.min(12, Number(servings) || 2)), note: String(note).slice(0, 160) }); res.status(201).json({ data: item }); } catch (error) { next(error); } });
router.delete('/:id', async (req, res, next) => { try { const h = await getHousehold(req); if (!h) return res.status(404).json({ error: 'Household not found.' }); const item = await MealPlan.findOneAndDelete({ _id: req.params.id, householdId: h._id }); if (!item) return res.status(404).json({ error: 'Planned meal not found.' }); res.json({ data: item }); } catch (error) { next(error); } });
module.exports = router;

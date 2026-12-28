const express = require('express');
const crypto = require('crypto');
const Household = require('./Household');
const { ensureDefaultHousehold, getHousehold, publicHousehold } = require('./householdContext');
const router = express.Router();

router.get('/default', async (_req, res, next) => {
  try {
    if (_req.user) {
      const HouseholdMember = require('./HouseholdMember');
      const member = await HouseholdMember.findOne({ userId: _req.user._id }).sort({ createdAt: 1 });
      if (member) { const household = await Household.findById(member.householdId); if (household) return res.json({ data: publicHousehold(household) }); }
      return res.status(404).json({ error: 'No household is connected to this account.' });
    }
    res.json({ data: publicHousehold(await ensureDefaultHousehold()) });
  } catch (error) { next(error); }
});
router.get('/current', async (req, res, next) => {
  try { const household = await getHousehold(req); if (!household) return res.status(404).json({ error: 'Household not found.' }); res.json({ data: publicHousehold(household) }); } catch (error) { next(error); }
});
router.post('/', async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Sign in before creating a shared kitchen.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (name.length < 2 || name.length > 60) return res.status(400).json({ error: 'Give your household a name between 2 and 60 characters.' });
    const household = await Household.create({ name, inviteCode: crypto.randomBytes(5).toString('hex').toUpperCase() });
    const HouseholdMember = require('./HouseholdMember');
    await HouseholdMember.create({ householdId: household._id, userId: req.user._id, name: req.user.name, role: 'Admin' });
    res.status(201).json({ data: publicHousehold(household) });
  } catch (error) { next(error); }
});
router.post('/join', async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Sign in before joining a shared kitchen.' });
    const inviteCode = String(req.body?.inviteCode || '').trim().toUpperCase();
    if (!/^[A-F\d]{10}$/.test(inviteCode)) return res.status(400).json({ error: 'Enter a valid 10-character household invite code.' });
    const household = await Household.findOne({ inviteCode });
    if (!household) return res.status(404).json({ error: 'That invite code was not found.' });
    const HouseholdMember = require('./HouseholdMember');
    let member = await HouseholdMember.findOne({ householdId: household._id, userId: req.user._id });
    if (!member) {
      let memberName = req.user.name;
      if (await HouseholdMember.exists({ householdId: household._id, name: memberName })) memberName = `${memberName.slice(0, 42)} (${req.user.email.split('@')[0].slice(0, 12)})`;
      if (await HouseholdMember.exists({ householdId: household._id, name: memberName })) memberName = `${memberName.slice(0, 54)} ${crypto.randomBytes(2).toString('hex')}`;
      member = await HouseholdMember.create({ householdId: household._id, userId: req.user._id, name: memberName.slice(0, 60), role: 'Member' });
    }
    res.json({ data: publicHousehold(household) });
  } catch (error) { next(error); }
});
router.patch('/current', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    if (req.user && req.householdMember?.role !== 'Admin') return res.status(403).json({ error: 'Only a household admin can change household settings.' });
    const { name, preferences = {} } = req.body || {};
    if (typeof name === 'string') { if (name.trim().length < 2 || name.trim().length > 60) return res.status(400).json({ error: 'Household name must be 2 to 60 characters.' }); household.name = name.trim(); }
    if (typeof preferences.dietaryNotes === 'string') household.preferences.dietaryNotes = preferences.dietaryNotes.trim().slice(0, 160);
    if (Number.isFinite(Number(preferences.defaultServings))) household.preferences.defaultServings = Math.max(1, Math.min(12, Number(preferences.defaultServings)));
    if (Number.isFinite(Number(preferences.weeklyBudget))) household.preferences.weeklyBudget = Math.max(0, Number(preferences.weeklyBudget));
    if (['USD','CAD','EUR','GBP','INR','AUD'].includes(preferences.currency)) household.preferences.currency = preferences.currency;
    if (Number.isFinite(Number(preferences.expiryReminderDays))) household.preferences.expiryReminderDays = Math.max(1, Math.min(14, Number(preferences.expiryReminderDays)));
    if (preferences.notifications && typeof preferences.notifications === 'object') {
      if (typeof preferences.notifications.enabled === 'boolean') household.preferences.notifications.enabled = preferences.notifications.enabled;
      if (['none','daily','weekly'].includes(preferences.notifications.digest)) household.preferences.notifications.digest = preferences.notifications.digest;
      if (typeof preferences.notifications.quietFrom === 'string') household.preferences.notifications.quietFrom = preferences.notifications.quietFrom.slice(0, 5);
      if (typeof preferences.notifications.quietUntil === 'string') household.preferences.notifications.quietUntil = preferences.notifications.quietUntil.slice(0, 5);
    }
    if (preferences.goals && typeof preferences.goals === 'object') {
      if (Number.isFinite(Number(preferences.goals.monthlyWasteLimit))) household.preferences.goals.monthlyWasteLimit = Math.max(0, Number(preferences.goals.monthlyWasteLimit));
      if (Number.isFinite(Number(preferences.goals.monthlyGroceryBudget))) household.preferences.goals.monthlyGroceryBudget = Math.max(0, Number(preferences.goals.monthlyGroceryBudget));
      if (Number.isFinite(Number(preferences.goals.mealsPerWeek))) household.preferences.goals.mealsPerWeek = Math.max(0, Math.min(21, Number(preferences.goals.mealsPerWeek)));
    }
    if (typeof preferences.onboardingComplete === 'boolean') household.preferences.onboardingComplete = preferences.onboardingComplete;
    await household.save(); res.json({ data: publicHousehold(household) });
  } catch (error) { next(error); }
});
module.exports = router;

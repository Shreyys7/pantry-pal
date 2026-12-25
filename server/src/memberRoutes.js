const express = require('express');
const HouseholdMember = require('./HouseholdMember');
const { getHousehold } = require('./householdContext');
const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    let members = await HouseholdMember.find({ householdId: household._id }).sort({ createdAt: 1 }).lean();
    if (!members.length && !req.user) {
      await HouseholdMember.create({ householdId: household._id, name: 'Shreyas', role: 'Admin' });
      members = await HouseholdMember.find({ householdId: household._id }).sort({ createdAt: 1 }).lean();
    }
    res.json({ data: members });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    return res.status(400).json({ error: 'Profiles belong to signed-in accounts. Ask the person to create an account and join with your household invite code.' });
  } catch (error) { next(error); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    if (!req.user || req.householdMember?.role !== 'Admin') return res.status(403).json({ error: 'Only a household admin can manage member access.' });
    const update = {};
    if (typeof req.body?.name === 'string') update.name = req.body.name.trim().slice(0, 60);
    if (['Admin', 'Member'].includes(req.body?.role)) update.role = req.body.role;
    if (update.role === 'Member') {
      const target = await HouseholdMember.findOne({ _id: req.params.id, householdId: household._id });
      if (target?.role === 'Admin' && await HouseholdMember.countDocuments({ householdId: household._id, role: 'Admin' }) <= 1) return res.status(400).json({ error: 'Keep at least one household admin.' });
    }
    const member = await HouseholdMember.findOneAndUpdate({ _id: req.params.id, householdId: household._id }, update, { returnDocument: 'after', runValidators: true });
    if (!member) return res.status(404).json({ error: 'Household member not found.' });
    res.json({ data: member });
  } catch (error) { next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    if (!req.user || req.householdMember?.role !== 'Admin') return res.status(403).json({ error: 'Only a household admin can manage member access.' });
    if (await HouseholdMember.countDocuments({ householdId: household._id }) <= 1) return res.status(400).json({ error: 'Keep at least one household member.' });
    const member = await HouseholdMember.findOne({ _id: req.params.id, householdId: household._id });
    if (!member) return res.status(404).json({ error: 'Household member not found.' });
    if (String(member.userId || '') === String(req.user._id)) return res.status(400).json({ error: 'You cannot remove your own household access.' });
    if (member.role === 'Admin' && await HouseholdMember.countDocuments({ householdId: household._id, role: 'Admin' }) <= 1) return res.status(400).json({ error: 'Keep at least one household admin.' });
    await member.deleteOne();
    res.json({ data: member });
  } catch (error) { next(error); }
});

module.exports = router;

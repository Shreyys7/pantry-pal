const crypto = require('crypto');
const Household = require('./Household');
const FoodItem = require('./FoodItem');
const HouseholdMember = require('./HouseholdMember');

async function ensureDefaultHousehold() {
  const household = await Household.findOneAndUpdate(
    { slug: 'default' },
    { $setOnInsert: { slug: 'default', name: 'My kitchen', inviteCode: crypto.randomBytes(5).toString('hex').toUpperCase() } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
  );
  await FoodItem.updateMany({ householdId: { $exists: false } }, { $set: { householdId: household._id } });
  await FoodItem.updateMany({ householdId: null }, { $set: { householdId: household._id } });
  return household;
}
async function getHousehold(req) {
  const id = req.get('X-Household-Id');
  if (req.user) {
    if (id && !/^[a-f\d]{24}$/i.test(id)) return null;
    const membership = await HouseholdMember.findOne({ userId: req.user._id, ...(id ? { householdId: id } : {}) });
    if (!membership) return null;
    req.householdMember = membership;
    return Household.findById(membership.householdId);
  }
  if (!id) return ensureDefaultHousehold();
  if (!/^[a-f\d]{24}$/i.test(id)) return null;
  const defaultHouse = await Household.findOne({ slug: 'default' }).select('_id');
  if (!defaultHouse || String(defaultHouse._id) !== id) return null;
  return Household.findById(id);
}
function publicHousehold(household) {
  return { _id: household._id, name: household.name, inviteCode: household.inviteCode, preferences: household.preferences, slug: household.slug };
}
module.exports = { ensureDefaultHousehold, getHousehold, publicHousehold };

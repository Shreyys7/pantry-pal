const express = require('express');
const Household = require('./Household');
const HouseholdMember = require('./HouseholdMember');
const User = require('./User');
const { hashPassword, verifyPassword, setSession, clearSession } = require('./auth');
const router = express.Router();
const attempts = new Map();

function limited(req) {
  const key = `${req.ip}:${String(req.body?.email || '').toLowerCase()}`;
  const now = Date.now();
  const record = attempts.get(key);
  if (!record || now - record.start > 10 * 60 * 1000) { attempts.set(key, { start: now, count: 1 }); return false; }
  record.count += 1;
  return record.count > 8;
}
function publicUser(user) { return { id: String(user._id), name: user.name, email: user.email }; }

router.get('/me', (req, res) => res.json({ data: req.user ? publicUser(req.user) : null }));
router.post('/register', async (req, res, next) => {
  try {
    if (limited(req)) return res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' });
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (name.length < 2 || name.length > 60) return res.status(400).json({ error: 'Enter a name between 2 and 60 characters.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (password.length < 10 || password.length > 128) return res.status(400).json({ error: 'Use a password between 10 and 128 characters.' });
    if (await User.exists({ email })) return res.status(409).json({ error: 'An account already uses that email.' });
    const user = await User.create({ name, email, passwordHash: await hashPassword(password) });
    const household = await Household.create({ name: `${name}'s kitchen`, inviteCode: require('crypto').randomBytes(5).toString('hex').toUpperCase() });
    await HouseholdMember.create({ householdId: household._id, userId: user._id, name, role: 'Admin' });
    setSession(res, user);
    res.status(201).json({ data: { user: publicUser(user), householdId: String(household._id) } });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ error: 'An account already uses that email.' }); next(error); }
});
router.post('/login', async (req, res, next) => {
  try {
    if (limited(req)) return res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' });
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await verifyPassword(password, user.passwordHash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
    setSession(res, user);
    const member = await HouseholdMember.findOne({ userId: user._id }).sort({ createdAt: 1 });
    res.json({ data: { user: publicUser(user), householdId: member ? String(member.householdId) : null } });
  } catch (error) { next(error); }
});
router.post('/logout', async (req, res, next) => {
  try {
    const endpoint = String(req.body?.endpoint || '');
    if (req.user && endpoint) await User.updateOne({ _id: req.user._id }, { $pull: { pushSubscriptions: { endpoint } } });
    clearSession(res); res.json({ data: { ok: true } });
  } catch (error) { next(error); }
});
module.exports = router;

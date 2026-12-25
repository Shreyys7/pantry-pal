const express = require('express');
const User = require('./User');
const router = express.Router();

router.get('/key', (_req, res) => {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return res.status(503).json({ error: 'Background alerts are not configured on this server.' });
  res.json({ data: { publicKey: process.env.VAPID_PUBLIC_KEY } });
});
router.post('/subscriptions', async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Sign in to save browser alerts to your account.' });
    const subscription = req.body;
    if (typeof subscription?.endpoint !== 'string' || !/^https:\/\//.test(subscription.endpoint) || typeof subscription?.keys?.p256dh !== 'string' || typeof subscription?.keys?.auth !== 'string') return res.status(400).json({ error: 'This browser did not provide a valid push subscription.' });
    await User.updateMany({ _id: { $ne: req.user._id } }, { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } });
    await User.updateOne({ _id: req.user._id }, { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } });
    await User.updateOne({ _id: req.user._id }, { $push: { pushSubscriptions: { endpoint: subscription.endpoint, expirationTime: subscription.expirationTime || null, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } } } });
    res.status(201).json({ data: { enabled: true } });
  } catch (error) { next(error); }
});
router.delete('/subscriptions', async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Sign in to update browser alerts.' });
    const endpoint = String(req.body?.endpoint || '');
    await User.updateOne({ _id: req.user._id }, { $pull: { pushSubscriptions: { endpoint } } });
    res.json({ data: { enabled: false } });
  } catch (error) { next(error); }
});
module.exports = router;

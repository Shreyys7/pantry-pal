require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const FoodItem = require('./FoodItem');
const pantryRoutes = require('./pantryRoutes');
const mealRoutes = require('./mealRoutes');
const householdRoutes = require('./householdRoutes');
const shoppingRoutes = require('./shoppingRoutes');
const planRoutes = require('./planRoutes');
const insightRoutes = require('./insightRoutes');
const exportRoutes = require('./exportRoutes');
const memberRoutes = require('./memberRoutes');
const authRoutes = require('./authRoutes');
const notificationRoutes = require('./notificationRoutes');
const { optionalAuth } = require('./auth');
const apiErrorHandler = require('./errorHandler');
const ShoppingItem = require('./ShoppingItem');
const { ensureDefaultHousehold } = require('./householdContext');
const Household = require('./Household');
const HouseholdMember = require('./HouseholdMember');
const User = require('./User');
const ReminderDelivery = require('./ReminderDelivery');
const webpush = require('web-push');

const app = express();

app.use(cors());
app.use(express.json());
app.use(optionalAuth);
app.use('/api/auth', authRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/pantry', pantryRoutes);
app.use('/api/meals', mealRoutes);
app.use('/api/households', householdRoutes);
app.use('/api/shopping', shoppingRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/insights', insightRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/households/members', memberRoutes);
app.use(apiErrorHandler);

mongoose
  .connect('mongodb://127.0.0.1:27017/pantrypal')
  .then(async () => {
    console.log('Connected to MongoDB');
    const defaultHousehold = await ensureDefaultHousehold();
    const legacyItems = await FoodItem.find({}).select('_id amount quantity unit').lean();
    const inventoryUpdates = legacyItems.flatMap(item => {
      const match = String(item.amount || '').trim().match(/^([0-9]+(?:[.,][0-9]+)?|½|¼|¾)?\s*(.*)$/);
      const fraction = { '½': 0.5, '¼': 0.25, '¾': 0.75 };
      const parsed = fraction[match?.[1]] ?? (Number(String(match?.[1] || '1').replace(',', '.')) || 1);
      const unit = match?.[2]?.trim() || 'item';
      const update = {};
      if (!Number.isFinite(Number(item.quantity)) || (Number(item.quantity) === 1 && parsed !== 1)) update.quantity = parsed;
      if (!item.unit || item.unit === 'item') update.unit = unit;
      return Object.keys(update).length ? [{ updateOne: { filter: { _id: item._id }, update: { $set: update } } }] : [];
    });
    if (inventoryUpdates.length) await FoodItem.bulkWrite(inventoryUpdates);
    if (await ShoppingItem.countDocuments({ householdId: defaultHousehold._id }) === 0) {
      await ShoppingItem.insertMany([
        { householdId: defaultHousehold._id, name: 'Oat milk', category: 'Dairy' },
        { householdId: defaultHousehold._id, name: 'Lemons', category: 'Produce' },
        { householdId: defaultHousehold._id, name: 'Olive oil', category: 'Pantry' },
      ]);
    }
    const count = await FoodItem.countDocuments();
    if (count === 0) {
      const day = 24 * 60 * 60 * 1000;
      const today = new Date();
      const sample = [
        ['Baby spinach', 'Produce', '1 bag', 0], ['Whole milk', 'Dairy', '1 carton', 1],
        ['Avocado', 'Produce', '2 pieces', 2], ['Sourdough loaf', 'Bakery', '½ loaf', 3],
        ['Free range eggs', 'Dairy', '6 eggs', 8], ['Cherry tomatoes', 'Produce', '250 g', 10],
      ];
      await FoodItem.insertMany(sample.map(([name, category, amount, offset]) => ({ name, category, amount, expiresAt: new Date(today.getTime() + offset * day) })));
      console.log('Added a few sample pantry items');
    }
  })
  .catch((error) => console.error('MongoDB connection error:', error));

app.get('/', (req, res) => {
  res.send('Pantry Pal API is running');
});

const PORT = 4000;
let reminderJobRunning = false;
async function sendExpiryReminders() {
  if (reminderJobRunning || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return;
  reminderJobRunning = true;
  try {
    const start = new Date(); start.setUTCHours(0, 0, 0, 0);
    const households = await Household.find({}).select('_id preferences.expiryReminderDays preferences.notifications').lean();
    for (const household of households) {
      const days = Math.max(1, Math.min(14, Number(household.preferences?.expiryReminderDays) || 3));
      const notificationPreferences = household.preferences?.notifications || {};
      if (notificationPreferences.enabled === false) continue;
      const digest = notificationPreferences.digest || 'daily';
      if (digest === 'none') continue;
      const now = new Date();
      if (digest === 'weekly' && now.getUTCDay() !== 1) continue;
      const quietFrom = /^([01]\d|2[0-3]):[0-5]\d$/.test(notificationPreferences.quietFrom) ? notificationPreferences.quietFrom : '22:00';
      const quietUntil = /^([01]\d|2[0-3]):[0-5]\d$/.test(notificationPreferences.quietUntil) ? notificationPreferences.quietUntil : '07:00';
      const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
      const [fromHour, fromMinute] = quietFrom.split(':').map(Number);
      const [untilHour, untilMinute] = quietUntil.split(':').map(Number);
      const from = fromHour * 60 + fromMinute;
      const until = untilHour * 60 + untilMinute;
      const isQuiet = from <= until ? minutes >= from && minutes < until : minutes >= from || minutes < until;
      if (isQuiet) continue;
      const end = new Date(start.getTime() + (days + 1) * 86400000);
      const items = await FoodItem.find({ householdId: household._id, used: false, wasted: false, expiresAt: { $gte: start, $lt: end } }).select('_id name expiresAt').lean();
      if (!items.length) continue;
      const members = await HouseholdMember.find({ householdId: household._id, userId: { $ne: null } }).select('userId').lean();
      const users = await User.find({ _id: { $in: members.map(member => member.userId) }, 'pushSubscriptions.0': { $exists: true } }).select('_id name pushSubscriptions').lean();
      for (const user of users) {
        const unsent = [];
        for (const item of items) {
          if (!await ReminderDelivery.exists({ itemId: item._id, userId: user._id, expiresAt: item.expiresAt })) unsent.push(item);
        }
        if (!unsent.length) continue;
        const title = unsent.length === 1 ? `Use ${unsent[0].name} soon` : `${unsent.length} pantry items need attention`;
        const body = unsent.length === 1
          ? `It reaches its use-by date on ${new Date(unsent[0].expiresAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}.`
          : unsent.slice(0, 3).map(item => item.name).join(', ') + (unsent.length > 3 ? ` and ${unsent.length - 3} more` : '');
        const payload = JSON.stringify({ title, body, url: '/#pantry', tag: `expiry-digest-${household._id}-${start.toISOString().slice(0,10)}` });
        let delivered = false;
        for (const subscription of user.pushSubscriptions) {
          try { await webpush.sendNotification(subscription, payload); delivered = true; }
          catch (error) {
            if (error.statusCode === 404 || error.statusCode === 410) await User.updateOne({ _id: user._id }, { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } });
          }
        }
        if (delivered) await Promise.all(unsent.map(item => ReminderDelivery.updateOne({ itemId: item._id, userId: user._id, expiresAt: item.expiresAt }, { $setOnInsert: { householdId: household._id } }, { upsert: true })));
      }
    }
  } finally { reminderJobRunning = false; }
}
mongoose.connection.once('connected', () => {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:notifications@pantrypal.app', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  sendExpiryReminders().catch(error => console.error('Expiry reminder run failed:', error.message));
  setInterval(() => sendExpiryReminders().catch(error => console.error('Expiry reminder run failed:', error.message)), 15 * 60 * 1000);
});

const mongoose = require('mongoose');
const reminderDeliverySchema = new mongoose.Schema({
  householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', required: true },
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodItem', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
reminderDeliverySchema.index({ itemId: 1, userId: 1, expiresAt: 1 }, { unique: true });
module.exports = mongoose.model('ReminderDelivery', reminderDeliverySchema);

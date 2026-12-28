const mongoose = require('mongoose');
const householdSchema = new mongoose.Schema({
  slug: { type: String, unique: true, sparse: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  inviteCode: { type: String, required: true, unique: true, index: true },
  preferences: {
    dietaryNotes: { type: String, trim: true, maxlength: 160, default: '' },
    defaultServings: { type: Number, min: 1, max: 12, default: 2 },
    weeklyBudget: { type: Number, min: 0, default: 0 },
    currency: { type: String, enum: ['USD','CAD','EUR','GBP','INR','AUD'], default: 'USD' },
    expiryReminderDays: { type: Number, min: 1, max: 14, default: 3 },
    notifications: {
      enabled: { type: Boolean, default: true },
      digest: { type: String, enum: ['none', 'daily', 'weekly'], default: 'daily' },
      quietFrom: { type: String, default: '22:00' },
      quietUntil: { type: String, default: '07:00' },
    },
    goals: {
      monthlyWasteLimit: { type: Number, min: 0, default: 0 },
      monthlyGroceryBudget: { type: Number, min: 0, default: 0 },
      mealsPerWeek: { type: Number, min: 0, max: 21, default: 0 },
    },
    onboardingComplete: { type: Boolean, default: false },
  },
}, { timestamps: true });
module.exports = mongoose.model('Household', householdSchema);

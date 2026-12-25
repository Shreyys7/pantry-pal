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
  },
}, { timestamps: true });
module.exports = mongoose.model('Household', householdSchema);

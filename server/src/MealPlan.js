const mongoose = require('mongoose');
const mealPlanSchema = new mongoose.Schema({
  householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', required: true, index: true },
  date: { type: Date, required: true, index: true },
  meal: { type: mongoose.Schema.Types.Mixed, required: true },
  mealType: { type: String, enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'], default: 'Dinner' },
  servings: { type: Number, min: 1, max: 12, default: 2 },
  note: { type: String, trim: true, maxlength: 160, default: '' },
}, { timestamps: true });
module.exports = mongoose.model('MealPlan', mealPlanSchema);

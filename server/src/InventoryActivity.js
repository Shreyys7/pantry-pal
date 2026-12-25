const mongoose = require('mongoose');
const activitySchema = new mongoose.Schema({
  householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', required: true, index: true },
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodItem' },
  itemName: { type: String, required: true, trim: true },
  memberName: { type: String, trim: true, maxlength: 60, default: '' },
  action: { type: String, enum: ['added', 'used', 'wasted', 'updated'], required: true },
  amount: { type: String, default: '' },
  quantity: { type: Number, min: 0, default: 0 },
  price: { type: Number, min: 0, default: 0 },
  occurredAt: { type: Date, default: Date.now, index: true },
}, { timestamps: true });
module.exports = mongoose.model('InventoryActivity', activitySchema);

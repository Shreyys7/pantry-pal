const mongoose = require('mongoose');

const foodItemSchema = new mongoose.Schema({
  householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', default: null, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  category: { type: String, enum: ['Produce', 'Dairy', 'Bakery', 'Pantry', 'Other'], default: 'Other' },
  amount: { type: String, trim: true, maxlength: 40, default: '1 item' },
  quantity: { type: Number, min: 0.001, default: 1 },
  unit: { type: String, trim: true, maxlength: 20, default: 'item' },
  barcode: { type: String, trim: true, maxlength: 32, default: '' },
  price: { type: Number, min: 0, default: 0 },
  wasted: { type: Boolean, default: false },
  lowStock: { type: Boolean, default: false },
  expiresAt: { type: Date, required: true },
  used: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('FoodItem', foodItemSchema);

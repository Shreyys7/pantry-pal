const mongoose = require('mongoose');

const foodItemSchema = new mongoose.Schema({
  householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', default: null, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  category: { type: String, enum: ['Produce', 'Dairy', 'Bakery', 'Pantry', 'Other'], default: 'Other' },
  amount: { type: String, trim: true, maxlength: 40, default: '1 item' },
  quantity: { type: Number, min: 0.001, default: 1 },
  unit: { type: String, trim: true, maxlength: 20, default: 'item' },
  inventoryRevision: { type: Number, min: 0, default: 0 },
  barcode: { type: String, trim: true, maxlength: 32, default: '' },
  price: { type: Number, min: 0, default: 0 },
  dateLabel: { type: String, enum: ['Use by', 'Best before', 'Sell by', 'Expires on', 'Unknown'], default: 'Unknown' },
  storageLocation: { type: String, enum: ['Pantry', 'Refrigerator', 'Freezer', 'Other'], default: 'Pantry' },
  purchaseDate: { type: Date, default: null },
  openedDate: { type: Date, default: null },
  frozen: { type: Boolean, default: false },
  expiryConfidence: { type: String, enum: ['Known', 'Estimated', 'Unknown'], default: 'Unknown' },
  snoozedUntil: { type: Date, default: null },
  wasted: { type: Boolean, default: false },
  lowStock: { type: Boolean, default: false },
  expiresAt: { type: Date, required: true },
  used: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('FoodItem', foodItemSchema);

const mongoose = require('mongoose');
const shoppingItemSchema = new mongoose.Schema({
  householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
  amount: { type: String, trim: true, maxlength: 40, default: '1 item' },
  category: { type: String, enum: ['Produce', 'Dairy', 'Bakery', 'Pantry', 'Other'], default: 'Other' },
  estimatedPrice: { type: Number, min: 0, default: 0 },
  done: { type: Boolean, default: false },
  sourceRecipe: { type: String, trim: true, maxlength: 100, default: '' },
}, { timestamps: true });
module.exports = mongoose.model('ShoppingItem', shoppingItemSchema);

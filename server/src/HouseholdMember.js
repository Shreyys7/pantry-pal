const mongoose = require('mongoose');
const householdMemberSchema = new mongoose.Schema({
  householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  role: { type: String, enum: ['Admin', 'Member'], default: 'Member' },
}, { timestamps: true });
householdMemberSchema.index({ householdId: 1, name: 1 }, { unique: true });
module.exports = mongoose.model('HouseholdMember', householdMemberSchema);

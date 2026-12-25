const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  passwordHash: { type: String, required: true, select: false },
  pushSubscriptions: [{
    endpoint: { type: String, required: true },
    expirationTime: { type: Number, default: null },
    keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
  }],
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);

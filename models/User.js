const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: String,
  points: { type: Number, default: 0 },
  qrCode: String,
  deviceToken: String,
  googleObjectId: String
});

module.exports = mongoose.model("User", userSchema);
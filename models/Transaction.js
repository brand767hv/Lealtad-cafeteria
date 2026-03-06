const mongoose = require("mongoose");

const TransactionSchema = new mongoose.Schema({
  userId: String,
  points: Number,
  type: String,
  date: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model("Transaction", TransactionSchema);
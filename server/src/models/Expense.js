import { SPLIT_TYPES, TOTAL_BASIS_POINTS } from '@fairshare/shared/splits';
import { Schema, model } from 'mongoose';
import { apiJson, wholeNumber } from './schemaHelpers.js';

const splitSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sharePaise: { type: Number, required: true, min: 0, validate: wholeNumber },
    basisPoints: { type: Number, min: 0, max: TOTAL_BASIS_POINTS, validate: wholeNumber },
  },
  { _id: false },
);

const expenseSchema = new Schema(
  {
    group: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    description: { type: String, required: true, trim: true, minlength: 1, maxlength: 140 },
    amountPaise: { type: Number, required: true, min: 1, validate: wholeNumber },
    paidBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    splitType: { type: String, required: true, enum: SPLIT_TYPES },
    splits: {
      type: [splitSchema],
      validate: [
        {
          validator: (splits) => splits.length > 0,
          message: 'An expense needs at least one split.',
        },
        {
          validator: sharesAddUpToAmount,
          message: 'Split shares must add up to the expense amount.',
        },
      ],
    },
    spentAt: { type: Date, default: Date.now },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // Deleting an expense only stamps this date, so the record of what was once owed survives;
    // every read and the balance pipeline filter on deletedAt: null.
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

expenseSchema.index({ group: 1, deletedAt: 1, spentAt: -1 });
expenseSchema.plugin(apiJson);

// computeShares already guarantees this; checking it again at the storage boundary means no
// code path can persist an expense whose shares disagree with its total.
function sharesAddUpToAmount(splits) {
  const total = splits.reduce((sum, split) => sum + split.sharePaise, 0);
  return total === this.amountPaise;
}

export const Expense = model('Expense', expenseSchema);

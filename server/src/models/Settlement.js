import { Schema, model } from 'mongoose';
import { apiJson, wholeNumber } from './schemaHelpers.js';

const settlementSchema = new Schema(
  {
    group: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amountPaise: { type: Number, required: true, min: 1, validate: wholeNumber },
    settledAt: { type: Date, default: Date.now },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    idempotencyKey: { type: String, required: true, maxlength: 128 },
  },
  { timestamps: true },
);

// The client sends one key per intended payment. A replay of that key in the same group
// violates this index and fails with E11000, which is how a duplicate submission is refused
// without a read-before-write that two concurrent requests could both pass.
settlementSchema.index({ group: 1, idempotencyKey: 1 }, { unique: true });
settlementSchema.plugin(apiJson);

export const Settlement = model('Settlement', settlementSchema);

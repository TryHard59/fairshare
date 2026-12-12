import { Schema, model } from 'mongoose';
import { apiJson } from './schemaHelpers.js';

const groupSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      validate: {
        validator: (members) => members.length > 0,
        message: 'A group needs at least one member.',
      },
    },
  },
  { timestamps: true },
);

groupSchema.index({ members: 1 });
groupSchema.plugin(apiJson);

groupSchema.methods.hasMember = function hasMember(userId) {
  return this.members.some((memberId) => memberId.equals(userId));
};

export const Group = model('Group', groupSchema);

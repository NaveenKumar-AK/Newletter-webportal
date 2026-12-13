import mongoose from 'mongoose';

const submissionVersionSchema = new mongoose.Schema(
  {
    submissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Submission',
      required: true,
      immutable: true,
      index: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    actorRole: {
      type: String,
      enum: ['USER', 'SECTOR_ADMIN', 'ADMIN'],
      required: true,
      immutable: true,
    },
    changeType: {
      type: String,
      enum: ['INITIAL_SUBMISSION', 'USER_RESUBMISSION', 'SECTOR_EDIT'],
      required: true,
      immutable: true,
    },
    previousSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    snapshot: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      immutable: true,
    },
    comment: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
      immutable: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

submissionVersionSchema.index({ submissionId: 1, createdAt: -1 });

export const SubmissionVersion = mongoose.model('SubmissionVersion', submissionVersionSchema);
export default SubmissionVersion;

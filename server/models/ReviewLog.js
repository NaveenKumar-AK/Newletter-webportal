import mongoose from 'mongoose';
import { SUBMISSION_STATUSES, SUBMISSION_STATUS_LIST } from '../constants/submissionStatus.js';

const reviewLogSchema = new mongoose.Schema(
  {
    submissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Submission',
      required: [true, 'Submission ID is required'],
      immutable: true,
      index: true,
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Admin ID is required'],
      immutable: true,
      index: true,
    },
    previousStatus: {
      type: String,
      enum: SUBMISSION_STATUS_LIST,
      required: [true, 'Previous status is required'],
      immutable: true,
    },
    newStatus: {
      type: String,
      enum: SUBMISSION_STATUS_LIST,
      required: [true, 'New status is required'],
      immutable: true,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
      immutable: true,
      maxlength: [2000, 'Remarks cannot exceed 2000 characters'],
      validate: {
        validator(value) {
          if (
            this.newStatus === SUBMISSION_STATUSES.CHANGES_REQUESTED ||
            this.newStatus === SUBMISSION_STATUSES.REJECTED
          ) {
            return typeof value === 'string' && value.trim().length > 0;
          }
          return true;
        },
        message: 'Remarks are required when requesting changes or rejecting a submission',
      },
    },
    timestamp: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  {
    versionKey: false,
  },
);

reviewLogSchema.index({ submissionId: 1, timestamp: -1 });

function rejectMutation(next) {
  next(new Error('ReviewLog entries are immutable and cannot be modified or deleted'));
}

reviewLogSchema.pre('updateOne', rejectMutation);
reviewLogSchema.pre('updateMany', rejectMutation);
reviewLogSchema.pre('findOneAndUpdate', rejectMutation);
reviewLogSchema.pre('deleteOne', rejectMutation);
reviewLogSchema.pre('deleteMany', rejectMutation);
reviewLogSchema.pre('findOneAndDelete', rejectMutation);

export const ReviewLog = mongoose.model('ReviewLog', reviewLogSchema);
export default ReviewLog;

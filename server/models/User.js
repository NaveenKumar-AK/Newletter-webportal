import mongoose from 'mongoose';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { ACCOUNT_STATUSES, ROLES } from '../constants/submissionStatus.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    departmentUnitName: {
      type: String,
      required: [true, 'Department / Unit Name is required'],
      trim: true,
      minlength: [2, 'Department / Unit Name must be at least 2 characters'],
      maxlength: [150, 'Department / Unit Name cannot exceed 150 characters'],
    },
    designatedCategory: {
      type: String,
      required: [true, 'Designated category is required'],
      enum: {
        values: DESIGNATED_PERSONS,
        message: 'Invalid designated person category',
      },
      index: true,
    },
    inChargeName: {
      type: String,
      required: [true, 'In-charge name is required'],
      trim: true,
      minlength: [2, 'In-charge name must be at least 2 characters'],
      maxlength: [120, 'In-charge name cannot exceed 120 characters'],
    },
    designation: {
      type: String,
      required: [true, 'Designation is required'],
      trim: true,
      minlength: [2, 'Designation must be at least 2 characters'],
      maxlength: [120, 'Designation cannot exceed 120 characters'],
    },
    officialEmail: {
      type: String,
      required: [true, 'Official email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, 'Please provide a valid official email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.USER,
      immutable: true,
      index: true,
    },
    accountStatus: {
      type: String,
      enum: Object.values(ACCOUNT_STATUSES),
      default: ACCOUNT_STATUSES.ACTIVE,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

userSchema.index({ designatedCategory: 1, role: 1 });
userSchema.index(
  { designatedCategory: 1 },
  {
    unique: true,
    partialFilterExpression: { role: ROLES.SECTOR_ADMIN },
    name: 'one_sector_admin_per_category',
  },
);

export const User = mongoose.model('User', userSchema);
export default User;

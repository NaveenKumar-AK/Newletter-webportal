import mongoose from 'mongoose';

export const achievementSchema = new mongoose.Schema(
  {
    achievementTitle: {
      type: String,
      required: [true, 'Achievement title is required'],
      trim: true,
      maxlength: [200, 'Achievement title cannot exceed 200 characters'],
    },
    date: {
      type: Date,
      required: [true, 'Achievement date is required'],
    },
    recipientName: {
      type: String,
      required: [true, 'Recipient name is required'],
      trim: true,
      maxlength: [150, 'Recipient name cannot exceed 150 characters'],
    },
    designation: {
      type: String,
      required: [true, 'Recipient designation is required'],
      trim: true,
      maxlength: [150, 'Designation cannot exceed 150 characters'],
    },
    awardingInstitution: {
      type: String,
      required: [true, 'Awarding institution is required'],
      trim: true,
      maxlength: [200, 'Awarding institution cannot exceed 200 characters'],
    },
    rankPrize: {
      type: String,
      required: [true, 'Rank / Prize is required'],
      trim: true,
      maxlength: [150, 'Rank / Prize cannot exceed 150 characters'],
    },
    place: {
      type: String,
      required: [true, 'Place is required'],
      trim: true,
      maxlength: [150, 'Place cannot exceed 150 characters'],
    },
    description: {
      type: String,
      required: [true, 'Achievement description is required'],
      trim: true,
      maxlength: [1500, 'Description cannot exceed 1500 characters'],
    },
  },
  {
    timestamps: true,
  },
);

export const Achievement = mongoose.model('Achievement', achievementSchema);
export default Achievement;

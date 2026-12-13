import mongoose from 'mongoose';
import { eventPhotographSchema } from './Photograph.js';
import { chartEntrySchema, relatedDocumentSchema } from './NestedContent.js';

export const eventSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: [true, 'Event date is required'],
    },
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      maxlength: [200, 'Event title cannot exceed 200 characters'],
    },
    venue: {
      type: String,
      required: [true, 'Event venue is required'],
      trim: true,
      maxlength: [200, 'Event venue cannot exceed 200 characters'],
    },
    organisingInstitution: {
      type: String,
      required: [true, 'Organising institution is required'],
      trim: true,
      maxlength: [200, 'Organising institution cannot exceed 200 characters'],
    },
    keyPersons: {
      type: String,
      required: [true, 'Key persons are required'],
      trim: true,
      maxlength: [500, 'Key persons cannot exceed 500 characters'],
    },
    designations: {
      type: String,
      required: [true, 'Designations of key persons are required'],
      trim: true,
      maxlength: [500, 'Designations cannot exceed 500 characters'],
    },
    participantsBeneficiaries: {
      type: String,
      required: [true, 'Participants / beneficiaries information is required'],
      trim: true,
      maxlength: [200, 'Participants / beneficiaries cannot exceed 200 characters'],
    },
    outcome: {
      type: String,
      required: [true, 'Event outcome is required'],
      trim: true,
      maxlength: [1000, 'Event outcome cannot exceed 1000 characters'],
    },
    photographs: {
      type: [eventPhotographSchema],
      default: [],
    },
    documents: {
      type: [relatedDocumentSchema],
      default: [],
    },
    charts: {
      type: [chartEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

export const Event = mongoose.model('Event', eventSchema);
export default Event;

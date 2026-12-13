import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Card } from '../common/Card.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { AlertBanner } from '../common/AlertBanner.jsx';
import { SecondaryButton } from '../ui/SecondaryButton.jsx';
import {
  CAPTION_MAX_WORDS,
  CAPTION_MIN_WORDS,
  YEAR_AT_A_GLANCE_MAX_WORDS,
  YEAR_AT_A_GLANCE_MIN_WORDS,
  countWords,
  isWithinWordRange,
} from '../../utils/wordCount.js';

export const VERIFICATION_STATEMENT =
  'I confirm the information is verified and approved by the concerned Head / In-charge.';

const MIN_IMAGE_BYTES = 1 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function isValidPrintResolution(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  return (w >= 2000 && h >= 1500) || (w >= 1500 && h >= 2000);
}

/**
 * Computes client-side validation statuses for all six submission sections,
 * mirroring the backend's submitSubmissionForReview checks.
 */
export function evaluateSubmissionSections({
  unitValues = {},
  events = [],
  achievements = [],
  photographs = [],
  wordDocument = null,
  verificationConfirmed = false,
}) {
  const yearWords = countWords(unitValues.yearAtAGlance || '');
  const unitValid =
    Boolean(unitValues.title?.trim()?.length >= 2) &&
    Boolean(unitValues.description?.trim()?.length >= 2) &&
    Boolean(unitValues.departmentUnit?.trim()?.length >= 2) &&
    Boolean(unitValues.inChargeName?.trim()?.length >= 2) &&
    Boolean(unitValues.designation?.trim()?.length >= 2) &&
    Boolean(unitValues.designatedCategory) &&
    isWithinWordRange(
      unitValues.yearAtAGlance || '',
      YEAR_AT_A_GLANCE_MIN_WORDS,
      YEAR_AT_A_GLANCE_MAX_WORDS,
    );

  const unitIssues = [];
  if (!unitValues.title?.trim()) unitIssues.push('Newsletter title is required.');
  if (!unitValues.description?.trim()) unitIssues.push('Description is required.');
  if (!unitValues.departmentUnit?.trim()) unitIssues.push('Department / Unit Name is required.');
  if (!unitValues.designatedCategory) unitIssues.push('Designated Category is required.');
  if (!unitValues.inChargeName?.trim()) unitIssues.push('In-charge Name is required.');
  if (!unitValues.designation?.trim()) unitIssues.push('Designation is required.');
  if (
    yearWords < YEAR_AT_A_GLANCE_MIN_WORDS ||
    yearWords > YEAR_AT_A_GLANCE_MAX_WORDS
  ) {
    unitIssues.push(
      `Year at a Glance must be 50–70 words (currently ${yearWords} word${yearWords === 1 ? '' : 's'}).`,
    );
  }

  const eventIssues = [];
  events.forEach((ev, idx) => {
    const missing = [];
    if (!ev.date) missing.push('Date');
    if (!ev.title?.trim()) missing.push('Title');
    if (!ev.venue?.trim()) missing.push('Venue');
    if (!ev.organisingInstitution?.trim()) missing.push('Organising Institution');
    if (!ev.keyPersons?.trim()) missing.push('Key Persons');
    if (!ev.designations?.trim()) missing.push('Designations');
    if (!ev.participantsBeneficiaries?.trim()) missing.push('Participants / Beneficiaries');
    if (!ev.outcome?.trim()) missing.push('Outcome');
    if (missing.length > 0) {
      eventIssues.push(`Event #${idx + 1} is missing: ${missing.join(', ')}.`);
    }
  });

  const achievementIssues = [];
  achievements.forEach((ach, idx) => {
    const missing = [];
    if (!ach.achievementTitle?.trim()) missing.push('Title');
    if (!ach.date) missing.push('Date');
    if (!ach.recipientName?.trim()) missing.push('Recipient Name');
    if (!ach.designation?.trim()) missing.push('Designation');
    if (!ach.awardingInstitution?.trim()) missing.push('Awarding Institution');
    if (!ach.rankPrize?.trim()) missing.push('Rank / Prize');
    if (!ach.place?.trim()) missing.push('Place');
    if (!ach.description?.trim()) missing.push('Description');
    if (missing.length > 0) {
      achievementIssues.push(`Achievement #${idx + 1} is missing: ${missing.join(', ')}.`);
    }
  });

  const photoIssues = [];
  let hasPhotoWarnings = false;
  photographs.forEach((photo, idx) => {
    const label = `Photograph #${idx + 1}`;
    if (!photo.originalFileUrl || !photo.publicId) {
      photoIssues.push(`${label} must include at least one uploaded original photograph.`);
    }
    if ((photo.additionalOriginalFiles?.length || 0) > 1) {
      photoIssues.push(`${label} exceeds the maximum of two original photographs.`);
    }
    if (!isWithinWordRange(photo.caption, CAPTION_MIN_WORDS, CAPTION_MAX_WORDS)) {
      photoIssues.push(`${label}: Caption must contain 20–40 words.`);
    }
    if (!isValidPrintResolution(photo.width, photo.height)) {
      photoIssues.push(`${label}: Resolution must be at least 2000 × 1500 pixels.`);
    }
    if (
      typeof photo.fileSize !== 'number' ||
      photo.fileSize < MIN_IMAGE_BYTES ||
      photo.fileSize > MAX_IMAGE_BYTES
    ) {
      photoIssues.push(`${label}: File size must be between 1 MB and 10 MB.`);
    }
    if (photo.qualityReport?.requiresAdminReview || photo.isScreenshotWarning) {
      hasPhotoWarnings = true;
    }
  });

  const documentValid = Boolean(
    wordDocument?.fileUrl && wordDocument?.publicId && wordDocument?.originalFileName,
  );
  const documentIssues = documentValid
    ? []
    : ['One A4-page Word document (.docx) must be uploaded before final submission.'];

  const verificationValid = Boolean(verificationConfirmed);
  const verificationIssues = verificationValid
    ? []
    : ['Please check the mandatory Head / In-charge verification statement below.'];

  const sections = [
    {
      key: 'unitDetails',
      label: 'Unit Details',
      stepIndex: 0,
      valid: unitValid && unitIssues.length === 0,
      detail: unitValid
        ? `${unitValues.departmentUnit} • Year at a Glance (${yearWords} words)`
        : unitIssues[0],
      issues: unitIssues,
    },
    {
      key: 'events',
      label: 'Events',
      stepIndex: 1,
      valid: eventIssues.length === 0,
      detail:
        eventIssues.length === 0
          ? events.length > 0
            ? `${events.length} event${events.length === 1 ? '' : 's'} ready`
            : 'No events reported (optional if not applicable)'
          : eventIssues[0],
      issues: eventIssues,
    },
    {
      key: 'achievements',
      label: 'Achievements',
      stepIndex: 2,
      valid: achievementIssues.length === 0,
      detail:
        achievementIssues.length === 0
          ? achievements.length > 0
            ? `${achievements.length} achievement${achievements.length === 1 ? '' : 's'} ready`
            : 'No achievements reported (optional if not applicable)'
          : achievementIssues[0],
      issues: achievementIssues,
    },
    {
      key: 'photographs',
      label: 'Photographs',
      stepIndex: 3,
      valid: photoIssues.length === 0,
      hasWarning: hasPhotoWarnings,
      detail:
        photoIssues.length === 0
          ? photographs.length > 0
            ? `${photographs.length} photograph entr${photographs.length === 1 ? 'y' : 'ies'} verified`
            : 'No photographs uploaded (optional if not applicable)'
          : photoIssues[0],
      issues: photoIssues,
    },
    {
      key: 'document',
      label: 'Document',
      stepIndex: 4,
      valid: documentValid,
      hasWarning: Boolean(wordDocument?.pageWarning),
      detail: documentValid
        ? `${wordDocument.originalFileName}${wordDocument.pageCount ? ` (${wordDocument.pageCount} page${wordDocument.pageCount === 1 ? '' : 's'})` : ''}`
        : documentIssues[0],
      issues: documentIssues,
    },
    {
      key: 'verification',
      label: 'Verification',
      stepIndex: 4,
      valid: verificationValid,
      detail: verificationValid
        ? 'Approved by Head / In-charge confirmed'
        : verificationIssues[0],
      issues: verificationIssues,
    },
  ];

  const allValid = sections.every((s) => s.valid);

  return {
    sections,
    allValid,
    incompleteCount: sections.filter((s) => !s.valid).length,
    hasPhotoWarnings,
  };
}

export function FinalValidationSummary({
  unitValues,
  events,
  achievements,
  photographs,
  wordDocument,
  verificationConfirmed,
  onVerificationChange,
  onJumpToStep,
  verificationInputRef,
  serverValidationErrors = [],
  disabled = false,
}) {
  const evaluation = useMemo(
    () =>
      evaluateSubmissionSections({
        unitValues,
        events,
        achievements,
        photographs,
        wordDocument,
        verificationConfirmed,
      }),
    [unitValues, events, achievements, photographs, wordDocument, verificationConfirmed],
  );

  return (
    <div className="space-y-6">
      <Card
        title="Validation Summary"
        subtitle="Review completion across every section before final submission. Incomplete sections are highlighted with direct links to fix them."
        action={
          <StatusBadge variant={evaluation.allValid ? 'success' : 'warning'}>
            {evaluation.allValid
              ? 'All Sections Complete'
              : `${evaluation.incompleteCount} Section${evaluation.incompleteCount === 1 ? '' : 's'} Incomplete`}
          </StatusBadge>
        }
      >
        <div className="space-y-3">
          {serverValidationErrors.length > 0 && (
            <AlertBanner variant="error" title="Server Validation Failed">
              <ul className="mt-1 list-disc space-y-1 pl-4 text-xs">
                {serverValidationErrors.map((err, index) => (
                  <li key={`${err.section || 'err'}-${index}`}>{err.message || String(err)}</li>
                ))}
              </ul>
            </AlertBanner>
          )}

          {evaluation.hasPhotoWarnings && (
            <AlertBanner variant="warning" title="Quality Flagged for Editorial Review">
              One or more uploaded photographs triggered a sharpness/lighting or possible
              screenshot advisory warning. Submission is allowed, and administrators will review
              the original files.
            </AlertBanner>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {evaluation.sections.map((section) => {
              const Icon = section.valid ? CheckCircle2 : XCircle;
              return (
                <div
                  key={section.key}
                  data-testid={`validation-section-${section.key}`}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                    section.valid
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-rose-300 bg-rose-50/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <Icon
                        className={`mt-0.5 h-5 w-5 shrink-0 ${
                          section.valid ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-tce-text">{section.label}</p>
                        <p
                          className={`mt-0.5 text-xs ${
                            section.valid ? 'text-slate-600' : 'text-rose-700'
                          }`}
                        >
                          {section.detail}
                        </p>
                      </div>
                    </div>

                    <StatusBadge variant={section.valid ? 'success' : 'error'}>
                      {section.valid ? 'Complete' : 'Incomplete'}
                    </StatusBadge>
                  </div>

                  {section.hasWarning && section.valid && (
                    <p className="flex items-center gap-1.5 text-xs text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Includes advisory quality check note for editorial review.</span>
                    </p>
                  )}

                  {!section.valid && (
                    <div className="flex justify-end">
                      {section.key === 'verification' ? (
                        <SecondaryButton
                          type="button"
                          variant="outline"
                          onClick={() => {
                            verificationInputRef?.current?.focus?.();
                          }}
                        >
                          Confirm Verification Below
                        </SecondaryButton>
                      ) : (
                        <SecondaryButton
                          type="button"
                          variant="outline"
                          rightIcon={ArrowRight}
                          onClick={() => onJumpToStep?.(section.stepIndex)}
                        >
                          Fix {section.label}
                        </SecondaryButton>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <Card
        title="Section 5: Head / In-charge Verification Statement"
        subtitle="Mandatory approval declaration prior to official newsletter submission."
      >
        <div
          className={`rounded-xl border p-4 transition-colors ${
            verificationConfirmed
              ? 'border-emerald-300 bg-emerald-50/50'
              : 'border-amber-300 bg-amber-50/40'
          }`}
        >
          <label
            htmlFor="verification-statement-checkbox"
            className="flex cursor-pointer items-start gap-3 text-sm text-tce-text"
          >
            <input
              ref={verificationInputRef}
              id="verification-statement-checkbox"
              type="checkbox"
              checked={Boolean(verificationConfirmed)}
              disabled={disabled}
              onChange={(e) => onVerificationChange?.(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-tce-primary focus:ring-2 focus:ring-tce-primary"
            />
            <span className="flex-1 font-medium leading-relaxed">
              <span className="inline-flex items-center gap-1.5 text-tce-primary">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{VERIFICATION_STATEMENT}</span>
              </span>
              <span className="mt-1 block text-xs font-normal text-slate-600">
                Checking this declaration confirms all departmental details, photographs, Word
                narrative, and supporting data are ready for Editorial Review.
              </span>
            </span>
          </label>
        </div>
      </Card>
    </div>
  );
}

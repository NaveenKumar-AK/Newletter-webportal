import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MinusCircle,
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

function validatePhotoAsset(photo, label, requireCaption = false) {
  const issues = [];
  if (!photo.originalFileUrl || !photo.publicId) {
    issues.push(`${label} must include at least one uploaded original photograph.`);
  }
  if ((photo.additionalOriginalFiles?.length || 0) > 1) {
    issues.push(`${label} exceeds the maximum of two original photographs.`);
  }
  if (requireCaption && !isWithinWordRange(photo.caption, CAPTION_MIN_WORDS, CAPTION_MAX_WORDS)) {
    issues.push(`${label}: Caption must contain 20–40 words.`);
  }
  if (!isValidPrintResolution(photo.width, photo.height)) {
    issues.push(`${label}: Resolution must be at least 2000 × 1500 pixels.`);
  }
  if (
    typeof photo.fileSize !== 'number' ||
    photo.fileSize < MIN_IMAGE_BYTES ||
    photo.fileSize > MAX_IMAGE_BYTES
  ) {
    issues.push(`${label}: File size must be between 1 MB and 10 MB.`);
  }
  return issues;
}

/**
 * Computes client-side validation statuses for the 10 submission sections
 * and the Head / In-charge verification statement.
 */
export function evaluateSubmissionSections({
  unitValues = {},
  events = [],
  achievements = [],
  photographs = [],
  verificationConfirmed = false,
}) {
  // 1. Unit Details
  const unitIssues = [];
  if (!unitValues.departmentUnit?.trim() || unitValues.departmentUnit.trim().length < 2) {
    unitIssues.push('Department / Unit Name is required.');
  }
  if (!unitValues.inChargeName?.trim() || unitValues.inChargeName.trim().length < 2) {
    unitIssues.push('In-charge Name is required.');
  }
  if (!unitValues.designation?.trim() || unitValues.designation.trim().length < 2) {
    unitIssues.push('Designation is required.');
  }
  if (!unitValues.designatedCategory) {
    unitIssues.push('Verification Routing (Sector Administrator) is required.');
  }
  const unitValid = unitIssues.length === 0;

  // 2. Year Highlights - JAN 2026 - DEC 2026
  const yearWords = countWords(unitValues.yearAtAGlance || '');
  const yearValid = isWithinWordRange(
    unitValues.yearAtAGlance || '',
    YEAR_AT_A_GLANCE_MIN_WORDS,
    YEAR_AT_A_GLANCE_MAX_WORDS,
  );
  const yearIssues = yearValid
    ? []
    : [
        `Year Highlights - JAN 2026 - DEC 2026 must be 50–70 words (currently ${yearWords} word${yearWords === 1 ? '' : 's'}).`,
      ];

  // 3. Events & 4-6. Event Attachments
  const eventIssues = [];
  const eventPhotoIssues = [];
  let eventPhotoCount = 0;
  let eventPhotoWarnings = false;

  const eventDocIssues = [];
  let eventDocCount = 0;
  let eventDocWarnings = false;
  let eventChartCount = 0;

  events.forEach((ev, idx) => {
    const missing = [];
    if (!ev.date) missing.push('Event Date');
    if (!ev.title?.trim()) missing.push('Event Title');
    if (!ev.venue?.trim()) missing.push('Venue');
    if (!ev.organisingInstitution?.trim()) missing.push('Organising Institution');
    if (!ev.keyPersons?.trim()) missing.push('Key Persons');
    if (!ev.designations?.trim()) missing.push('Designations');
    if (!ev.participantsBeneficiaries?.trim()) missing.push('Participants / Beneficiaries');
    if (!ev.outcome?.trim()) missing.push('Outcome');
    if (missing.length > 0) {
      eventIssues.push(`Event #${idx + 1} is missing: ${missing.join(', ')}.`);
    }

    (ev.photographs || []).forEach((photo, phIdx) => {
      eventPhotoCount += 1;
      const label = `Event #${idx + 1} Photo #${phIdx + 1}`;
      if (!photo.title?.trim()) {
        eventPhotoIssues.push(`${label}: Photograph Title is required.`);
      }
      eventPhotoIssues.push(...validatePhotoAsset(photo, label, false));
      if (photo.qualityReport?.requiresAdminReview || photo.isScreenshotWarning) {
        eventPhotoWarnings = true;
      }
    });

    (ev.documents || []).forEach((doc, docIdx) => {
      eventDocCount += 1;
      if (!doc.fileUrl || !doc.publicId || !doc.originalFileName) {
        eventDocIssues.push(`Event #${idx + 1} Document #${docIdx + 1} is incomplete.`);
      }
      if (doc.warnings?.length > 0) {
        eventDocWarnings = true;
      }
    });

    eventChartCount += (ev.charts || []).length;
  });

  // 7. Achievements & 8-10. Achievement Attachments
  const achievementIssues = [];
  const achievementPhotoIssues = [];
  let achievementPhotoCount = 0;
  let achievementPhotoWarnings = false;

  const achievementDocIssues = [];
  let achievementDocCount = 0;
  let achievementDocWarnings = false;
  let achievementChartCount = 0;

  achievements.forEach((ach, idx) => {
    const missing = [];
    if (!ach.achievementTitle?.trim()) missing.push('Achievement / Activity Title');
    if (!ach.date && !ach.reportingPeriod?.trim()) missing.push('Date or Reporting Period');
    if (!ach.description?.trim()) missing.push('Description / Details');
    if (missing.length > 0) {
      achievementIssues.push(`Achievement #${idx + 1} is missing: ${missing.join(', ')}.`);
    }

    (ach.photographs || []).forEach((photo, phIdx) => {
      achievementPhotoCount += 1;
      const label = `Achievement #${idx + 1} Photo #${phIdx + 1}`;
      achievementPhotoIssues.push(...validatePhotoAsset(photo, label, true));
      if (photo.qualityReport?.requiresAdminReview || photo.isScreenshotWarning) {
        achievementPhotoWarnings = true;
      }
    });

    (ach.documents || []).forEach((doc, docIdx) => {
      achievementDocCount += 1;
      if (!doc.fileUrl || !doc.publicId || !doc.originalFileName) {
        achievementDocIssues.push(`Achievement #${idx + 1} Document #${docIdx + 1} is incomplete.`);
      }
      if (doc.warnings?.length > 0) {
        achievementDocWarnings = true;
      }
    });

    achievementChartCount += (ach.charts || []).length;
  });

  // Backward compatibility for legacy top-level photographs if present
  (photographs || []).forEach((photo, idx) => {
    achievementPhotoCount += 1;
    const label = `Photograph #${idx + 1}`;
    achievementPhotoIssues.push(...validatePhotoAsset(photo, label, true));
    if (photo.qualityReport?.requiresAdminReview || photo.isScreenshotWarning) {
      achievementPhotoWarnings = true;
    }
  });

  const sections = [
    {
      key: 'unitDetails',
      label: 'Unit Details',
      stepIndex: 0,
      valid: unitValid,
      status: unitValid ? 'Complete' : 'Incomplete',
      detail: unitValid
        ? `${unitValues.departmentUnit} • ${unitValues.inChargeName}`
        : unitIssues[0],
      issues: unitIssues,
    },
    {
      key: 'yearHighlights',
      label: 'Year Highlights',
      stepIndex: 0,
      valid: yearValid,
      status: yearValid ? 'Complete' : 'Incomplete',
      detail: yearValid
        ? `Year Highlights - JAN 2026 - DEC 2026 (${yearWords} words)`
        : yearIssues[0],
      issues: yearIssues,
    },
    {
      key: 'events',
      label: 'Events',
      stepIndex: 1,
      valid: eventIssues.length === 0,
      status:
        eventIssues.length > 0
          ? 'Incomplete'
          : events.length > 0
            ? 'Complete'
            : 'Not Applicable',
      detail:
        eventIssues.length > 0
          ? eventIssues[0]
          : events.length > 0
            ? `${events.length} event${events.length === 1 ? '' : 's'} ready`
            : 'No events added (optional)',
      issues: eventIssues,
    },
    {
      key: 'eventPhotographs',
      label: 'Event Photographs',
      stepIndex: 1,
      valid: eventPhotoIssues.length === 0,
      hasWarning: eventPhotoWarnings,
      status:
        eventPhotoIssues.length > 0
          ? 'Incomplete'
          : eventPhotoCount === 0
            ? 'Not Applicable'
            : eventPhotoWarnings
              ? 'Warning'
              : 'Complete',
      detail:
        eventPhotoIssues.length > 0
          ? eventPhotoIssues[0]
          : eventPhotoCount > 0
            ? `${eventPhotoCount} event photograph${eventPhotoCount === 1 ? '' : 's'} attached`
            : 'No event photographs uploaded (optional)',
      issues: eventPhotoIssues,
    },
    {
      key: 'eventDocuments',
      label: 'Event Documents',
      stepIndex: 1,
      valid: eventDocIssues.length === 0,
      hasWarning: eventDocWarnings,
      status:
        eventDocIssues.length > 0
          ? 'Incomplete'
          : eventDocCount === 0
            ? 'Not Applicable'
            : eventDocWarnings
              ? 'Warning'
              : 'Complete',
      detail:
        eventDocIssues.length > 0
          ? eventDocIssues[0]
          : eventDocCount > 0
            ? `${eventDocCount} event document${eventDocCount === 1 ? '' : 's'} attached`
            : 'No event documents uploaded (optional)',
      issues: eventDocIssues,
    },
    {
      key: 'eventCharts',
      label: 'Event Charts and Graphs',
      stepIndex: 1,
      valid: true,
      status: eventChartCount > 0 ? 'Complete' : 'Not Applicable',
      detail:
        eventChartCount > 0
          ? `${eventChartCount} optional event chart${eventChartCount === 1 ? '' : 's'} added`
          : 'No event charts added (optional)',
      issues: [],
    },
    {
      key: 'achievements',
      label: 'Achievements',
      stepIndex: 2,
      valid: achievementIssues.length === 0,
      status:
        achievementIssues.length > 0
          ? 'Incomplete'
          : achievements.length > 0
            ? 'Complete'
            : 'Not Applicable',
      detail:
        achievementIssues.length > 0
          ? achievementIssues[0]
          : achievements.length > 0
            ? `${achievements.length} achievement${achievements.length === 1 ? '' : 's'} ready`
            : 'No achievements added (optional)',
      issues: achievementIssues,
    },
    {
      key: 'achievementPhotographs',
      label: 'Achievement Photographs',
      stepIndex: 2,
      valid: achievementPhotoIssues.length === 0,
      hasWarning: achievementPhotoWarnings,
      status:
        achievementPhotoIssues.length > 0
          ? 'Incomplete'
          : achievementPhotoCount === 0
            ? 'Not Applicable'
            : achievementPhotoWarnings
              ? 'Warning'
              : 'Complete',
      detail:
        achievementPhotoIssues.length > 0
          ? achievementPhotoIssues[0]
          : achievementPhotoCount > 0
            ? `${achievementPhotoCount} achievement photograph${achievementPhotoCount === 1 ? '' : 's'} attached`
            : 'No achievement photographs uploaded (optional)',
      issues: achievementPhotoIssues,
    },
    {
      key: 'achievementDocuments',
      label: 'Achievement Documents',
      stepIndex: 2,
      valid: achievementDocIssues.length === 0,
      hasWarning: achievementDocWarnings,
      status:
        achievementDocIssues.length > 0
          ? 'Incomplete'
          : achievementDocCount === 0
            ? 'Not Applicable'
            : achievementDocWarnings
              ? 'Warning'
              : 'Complete',
      detail:
        achievementDocIssues.length > 0
          ? achievementDocIssues[0]
          : achievementDocCount > 0
            ? `${achievementDocCount} achievement document${achievementDocCount === 1 ? '' : 's'} attached`
            : 'No achievement documents uploaded (optional)',
      issues: achievementDocIssues,
    },
    {
      key: 'achievementCharts',
      label: 'Achievement Charts and Graphs',
      stepIndex: 2,
      valid: true,
      status: achievementChartCount > 0 ? 'Complete' : 'Not Applicable',
      detail:
        achievementChartCount > 0
          ? `${achievementChartCount} optional achievement chart${achievementChartCount === 1 ? '' : 's'} added`
          : 'No achievement charts added (optional)',
      issues: [],
    },
  ];

  const hasPhotoWarnings = eventPhotoWarnings || achievementPhotoWarnings;
  const incompleteSectionsCount = sections.filter((s) => !s.valid).length;
  const verificationValid = Boolean(verificationConfirmed);
  const allSectionsValid = incompleteSectionsCount === 0;
  const allValid = allSectionsValid && verificationValid;

  return {
    sections,
    verificationValid,
    allSectionsValid,
    allValid,
    incompleteCount: incompleteSectionsCount + (verificationValid ? 0 : 1),
    hasPhotoWarnings,
  };
}

function getSectionStyle(status) {
  if (status === 'Complete') {
    return {
      container: 'border-emerald-200 bg-emerald-50/40',
      icon: CheckCircle2,
      iconClass: 'text-emerald-600',
      badgeVariant: 'success',
      textClass: 'text-slate-600',
    };
  }
  if (status === 'Warning') {
    return {
      container: 'border-amber-200 bg-amber-50/50',
      icon: AlertTriangle,
      iconClass: 'text-amber-600',
      badgeVariant: 'warning',
      textClass: 'text-amber-800',
    };
  }
  if (status === 'Not Applicable') {
    return {
      container: 'border-slate-200 bg-slate-50/70',
      icon: MinusCircle,
      iconClass: 'text-slate-400',
      badgeVariant: 'neutral',
      textClass: 'text-slate-500',
    };
  }
  return {
    container: 'border-rose-300 bg-rose-50/70',
    icon: XCircle,
    iconClass: 'text-rose-600',
    badgeVariant: 'error',
    textClass: 'text-rose-700',
  };
}

export function FinalValidationSummary({
  unitValues,
  events,
  achievements,
  photographs = [],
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
        verificationConfirmed,
      }),
    [unitValues, events, achievements, photographs, verificationConfirmed],
  );

  return (
    <div className="space-y-6">
      {/* A. Verification Statement */}
      <Card
        title="A. Verification Statement"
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
                Checking this declaration confirms all departmental details, events, achievements,
                photographs, and supporting attachments are ready for verification and review.
              </span>
            </span>
          </label>
        </div>
      </Card>

      {/* B. Validation Summary (Placed immediately AFTER Verification Statement) */}
      <Card
        title="B. Validation Summary"
        subtitle="Review completion across every submission section. Optional items never block submission."
        action={
          <StatusBadge variant={evaluation.allValid ? 'success' : 'warning'}>
            {evaluation.allValid
              ? 'Ready to Submit'
              : `${evaluation.incompleteCount} Item${evaluation.incompleteCount === 1 ? '' : 's'} Pending`}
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
              One or more uploaded photographs triggered a sharpness/lighting, DPI metadata, or
              possible screenshot advisory warning. Submission is allowed, and administrators will
              review the original files.
            </AlertBanner>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {evaluation.sections.map((section) => {
              const style = getSectionStyle(section.status);
              const Icon = style.icon;
              return (
                <div
                  key={section.key}
                  data-testid={`validation-section-${section.key}`}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${style.container}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <Icon
                        className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-tce-text">{section.label}</p>
                        <p className={`mt-0.5 text-xs ${style.textClass}`}>{section.detail}</p>
                      </div>
                    </div>

                    <StatusBadge variant={style.badgeVariant}>{section.status}</StatusBadge>
                  </div>

                  {!section.valid && (
                    <div className="flex justify-end">
                      <SecondaryButton
                        type="button"
                        variant="outline"
                        rightIcon={ArrowRight}
                        onClick={() => onJumpToStep?.(section.stepIndex)}
                      >
                        Fix {section.label}
                      </SecondaryButton>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>
    </div>
  );
}

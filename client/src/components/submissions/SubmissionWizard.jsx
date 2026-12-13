import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  Save,
  Send,
  User,
} from 'lucide-react';
import { Card } from '../common/Card.jsx';
import { AlertBanner } from '../common/AlertBanner.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { FormInput } from '../forms/FormInput.jsx';
import { FormTextarea } from '../forms/FormTextarea.jsx';
import { SelectDropdown } from '../forms/SelectDropdown.jsx';
import { PrimaryButton } from '../ui/PrimaryButton.jsx';
import { SecondaryButton } from '../ui/SecondaryButton.jsx';
import { ProgressIndicator } from '../ui/ProgressIndicator.jsx';
import { LoadingSkeleton } from '../ui/LoadingSkeleton.jsx';
import { ConfirmationDialog } from '../ui/ConfirmationDialog.jsx';
import { EventsSection } from './EventsSection.jsx';
import { AchievementsSection } from './AchievementsSection.jsx';
import { PhotographsSection } from './PhotographsSection.jsx';
import { DocumentsAndStatsSection } from './DocumentsAndStatsSection.jsx';
import { DESIGNATED_PERSON_OPTIONS } from '../../constants/categories.js';
import { useAuth } from '../../hooks/useAuth.js';
import {
  createSubmissionDraft,
  fetchSubmissionById,
  submitFinalSubmission,
  updateSubmissionDraft,
} from '../../services/submission.service.js';
import {
  FinalValidationSummary,
  evaluateSubmissionSections,
} from './FinalValidationSummary.jsx';
import { SubmissionSuccessScreen } from './SubmissionSuccessScreen.jsx';
import { unitDetailsSchema } from '../../validations/submission.validation.js';
import {
  YEAR_AT_A_GLANCE_MAX_WORDS,
  YEAR_AT_A_GLANCE_MIN_WORDS,
  countWords,
} from '../../utils/wordCount.js';
import { notify } from '../../utils/toast.js';

const WIZARD_STEPS = [
  'Unit Details',
  'Events',
  'Achievements',
  'Photographs',
  'Documents & Review',
];

export function SubmissionWizard({ submissionId: initialSubmissionId = null, autoSaveDelayMs = 1500 }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [submissionId, setSubmissionId] = useState(initialSubmissionId);
  const [currentStep, setCurrentStep] = useState(0);
  const [loadingInitial, setLoadingInitial] = useState(Boolean(initialSubmissionId));
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [lastSavedAt, setLastSavedAt] = useState('');
  const [serverError, setServerError] = useState('');
  const [submissionStatus, setSubmissionStatus] = useState('DRAFT');
  const [events, setEvents] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [photographs, setPhotographs] = useState([]);
  const [wordDocument, setWordDocument] = useState(null);
  const [supportingDataOption, setSupportingDataOption] = useState('None');
  const [statisticalTables, setStatisticalTables] = useState([]);
  const [statisticalFile, setStatisticalFile] = useState(null);
  const [chartEntries, setChartEntries] = useState([]);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submittingFinal, setSubmittingFinal] = useState(false);
  const [hasUnsavedEvents, setHasUnsavedEvents] = useState(false);
  const [hasUnsavedAchievements, setHasUnsavedAchievements] = useState(false);
  const [hasUnsavedPhotographs, setHasUnsavedPhotographs] = useState(false);
  const [adminRemarks, setAdminRemarks] = useState('');
  const [verificationConfirmed, setVerificationConfirmed] = useState(false);
  const [submitValidationErrors, setSubmitValidationErrors] = useState([]);
  const [submittedResult, setSubmittedResult] = useState(null);
  const verificationInputRef = useRef(null);
  const idempotencyKeyRef = useRef(null);
  const submittingRef = useRef(false);

  const localDraftKey = `tce_nl_new_draft_${user?._id || 'user'}`;
  const isMountedRef = useRef(true);
  const lastSavedSnapshotRef = useRef('');

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const defaultFormValues = useMemo(
    () => ({
      title: '',
      description: '',
      departmentUnit: user?.departmentUnitName || '',
      inChargeName: user?.inChargeName || '',
      designation: user?.designation || '',
      designatedCategory: user?.designatedCategory || '',
      reportingYear: 2026,
      yearAtAGlance: '',
    }),
    [user],
  );

  const {
    register,
    getValues,
    reset,
    watch,
    trigger,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(unitDetailsSchema),
    mode: 'onChange',
    defaultValues: defaultFormValues,
  });

  // Restore saved draft from MongoDB (when editing) or localStorage (when starting new)
  useEffect(() => {
    let active = true;

    async function loadExisting() {
      if (initialSubmissionId) {
        setLoadingInitial(true);
        setError('');
        try {
          const response = await fetchSubmissionById(initialSubmissionId);
          const sub = response?.data?.submission;
          if (active && sub) {
            const restored = {
              title: sub.title || '',
              description: sub.description || sub.yearAtAGlance || '',
              departmentUnit: sub.departmentUnit || user?.departmentUnitName || '',
              inChargeName: sub.inChargeName || user?.inChargeName || '',
              designation: sub.designation || user?.designation || '',
              designatedCategory: sub.designatedCategory || user?.designatedCategory || '',
              reportingYear: sub.reportingYear || 2026,
              yearAtAGlance: sub.yearAtAGlance || '',
            };
            reset(restored);
            lastSavedSnapshotRef.current = JSON.stringify(restored);
            setSubmissionId(sub._id);
            setSubmissionStatus(sub.submissionStatus || 'DRAFT');
            setEvents(sub.events || []);
            setAchievements(sub.achievements || []);
            setPhotographs(sub.photographs || []);
            setWordDocument(sub.wordDocument || null);
            setSupportingDataOption(sub.supportingDataOption || 'None');
            setStatisticalTables(sub.statisticalTables || []);
            setStatisticalFile(sub.statisticalFile || null);
            setChartEntries(sub.chartEntries || []);
            setAdminRemarks(sub.adminRemarks || '');
            setVerificationConfirmed(
              ['CHANGES_REQUESTED', 'CHANGES_REQUESTED_FROM_USER'].includes(sub.submissionStatus)
                ? false
                : Boolean(sub.verificationConfirmed),
            );
            setSaveStatus('saved');
          }
        } catch (err) {
          if (active) {
            setServerError(err.normalizedMessage || 'Unable to load saved submission draft.');
          }
        } finally {
          if (active) setLoadingInitial(false);
        }
      } else {
        try {
          const raw = localStorage.getItem(localDraftKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              reset({ ...defaultFormValues, ...parsed });
            }
          }
        } catch {
          // Ignore malformed local draft cache
        }
      }
    }

    function setError(msg) {
      setServerError(msg);
    }

    loadExisting();
    return () => {
      active = false;
    };
  }, [initialSubmissionId, localDraftKey, reset, defaultFormValues, user]);

  const watchedValues = watch();
  const yearAtAGlanceText = watchedValues.yearAtAGlance || '';
  const wordCount = countWords(yearAtAGlanceText);
  const isWordCountValid =
    wordCount >= YEAR_AT_A_GLANCE_MIN_WORDS && wordCount <= YEAR_AT_A_GLANCE_MAX_WORDS;

  const isSection1Complete =
    Boolean(watchedValues.title?.trim().length >= 2) &&
    Boolean(watchedValues.description?.trim().length >= 2) &&
    Boolean(watchedValues.departmentUnit?.trim().length >= 2) &&
    Boolean(watchedValues.inChargeName?.trim().length >= 2) &&
    Boolean(watchedValues.designation?.trim().length >= 2) &&
    Boolean(watchedValues.designatedCategory) &&
    isWordCountValid;

  const persistDraft = useCallback(
    async ({ validateUnitDetails = false, showToast = false } = {}) => {
      const values = getValues();
      const payload = {
        title: values.title?.trim() || '',
        description: values.description?.trim() || '',
        departmentUnit: values.departmentUnit?.trim() || user?.departmentUnitName || '',
        inChargeName: values.inChargeName?.trim() || user?.inChargeName || '',
        designation: values.designation?.trim() || user?.designation || '',
        designatedCategory: values.designatedCategory || user?.designatedCategory,
        reportingYear: Number(values.reportingYear) || 2026,
        yearAtAGlance: values.yearAtAGlance ?? '',
        validateUnitDetails,
      };

      setSaveStatus('saving');
      setServerError('');

      try {
        let savedSubmission;
        if (submissionId) {
          const res = await updateSubmissionDraft(submissionId, payload);
          savedSubmission = res?.data?.submission;
        } else {
          const res = await createSubmissionDraft(payload);
          savedSubmission = res?.data?.submission;
          if (savedSubmission?._id) {
            setSubmissionId(savedSubmission._id);
            localStorage.removeItem(localDraftKey);
          }
        }

        if (isMountedRef.current) {
          lastSavedSnapshotRef.current = JSON.stringify(values);
          setSaveStatus('saved');
          setLastSavedAt(
            new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          );
          if (showToast) {
            notify.success('Draft saved successfully');
          }
        }
        return savedSubmission;
      } catch (err) {
        if (isMountedRef.current) {
          setSaveStatus('error');
          setServerError(err.normalizedMessage || 'Unable to save draft.');
          if (showToast) {
            notify.error(err.normalizedMessage || 'Failed to save draft');
          }
        }
        return null;
      }
    },
    [getValues, localDraftKey, submissionId, user],
  );

  // Cache unsaved local draft and trigger debounced backend auto-save
  useEffect(() => {
    if (
      loadingInitial ||
      currentStep !== 0 ||
      (submissionStatus !== 'DRAFT' &&
        !['CHANGES_REQUESTED', 'CHANGES_REQUESTED_FROM_USER'].includes(submissionStatus))
    ) {
      return undefined;
    }

    const currentSnapshot = JSON.stringify(watchedValues);
    if (!submissionId) {
      try {
        localStorage.setItem(localDraftKey, currentSnapshot);
      } catch {
        // Ignore storage quota errors
      }
    }

    if (!isDirty && !watchedValues.yearAtAGlance) return undefined;
    if (currentSnapshot === lastSavedSnapshotRef.current) return undefined;

    const timer = setTimeout(() => {
      persistDraft({ validateUnitDetails: false, showToast: false });
    }, autoSaveDelayMs);

    return () => clearTimeout(timer);
  }, [
    autoSaveDelayMs,
    currentStep,
    isDirty,
    loadingInitial,
    localDraftKey,
    persistDraft,
    submissionId,
    watchedValues,
  ]);

  const handleManualSaveDraft = async () => {
    await persistDraft({ validateUnitDetails: false, showToast: true });
  };

  const handleNext = async () => {
    setServerError('');
    if (currentStep === 0) {
      const valid = await trigger();
      if (!valid) {
        notify.error('Please resolve validation errors before proceeding to the next step.');
        return;
      }

      const saved = await persistDraft({ validateUnitDetails: true, showToast: false });
      if (!saved) {
        return;
      }

      setCurrentStep(1);
      return;
    }

    if (currentStep === 1) {
      if (hasUnsavedEvents) {
        notify.warning('Please save or remove open unsaved event entries before continuing.');
        return;
      }
      setCurrentStep(2);
      return;
    }

    if (currentStep === 2) {
      if (hasUnsavedAchievements) {
        notify.warning('Please save or remove open unsaved achievement entries before continuing.');
        return;
      }
      setCurrentStep(3);
      return;
    }

    if (currentStep === 3) {
      if (hasUnsavedPhotographs) {
        notify.warning('Please save or remove open unsaved photograph entries before continuing.');
        return;
      }
      setCurrentStep(4);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const finalEvaluation = useMemo(
    () =>
      evaluateSubmissionSections({
        unitValues: watchedValues,
        events,
        achievements,
        photographs,
        wordDocument,
        verificationConfirmed,
      }),
    [watchedValues, events, achievements, photographs, wordDocument, verificationConfirmed],
  );

  if (loadingInitial) {
    return <LoadingSkeleton variant="card" />;
  }

  const isEditableStatus =
    submissionStatus === 'DRAFT' ||
    ['CHANGES_REQUESTED', 'CHANGES_REQUESTED_FROM_USER'].includes(submissionStatus);
  const isReadOnlyLocked = Boolean(submissionId) && !isEditableStatus;

  const handleConfirmFinalSubmit = async () => {
    if (submittingRef.current) return;
    if (!verificationConfirmed || !finalEvaluation.allValid) {
      setConfirmSubmitOpen(false);
      setServerError(
        'Please resolve all incomplete sections and confirm the verification statement before submitting.',
      );
      return;
    }

    submittingRef.current = true;
    setSubmittingFinal(true);
    setServerError('');
    setSubmitValidationErrors([]);

    try {
      let activeSubmissionId = submissionId;
      if (!activeSubmissionId || isDirty) {
        const saved = await persistDraft({ validateUnitDetails: true, showToast: false });
        if (saved?._id) {
          activeSubmissionId = saved._id;
        }
      }

      if (!activeSubmissionId) {
        throw new Error('Please save Unit Details before submitting.');
      }

      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `sub-${activeSubmissionId}-${Date.now()}`;
      }

      const res = await submitFinalSubmission(activeSubmissionId, {
        verificationConfirmed: true,
        idempotencyKey: idempotencyKeyRef.current,
      });
      const submittedSub = res?.data?.submission || {
        _id: activeSubmissionId,
        departmentUnit: watchedValues.departmentUnit,
        submissionStatus: 'PENDING_SECTOR_VERIFICATION',
        submittedAt: new Date().toISOString(),
      };

      localStorage.removeItem(localDraftKey);
      setConfirmSubmitOpen(false);
      setSubmissionStatus(
        submittedSub.submissionStatus || 'PENDING_SECTOR_VERIFICATION',
      );
      setSubmittedResult(submittedSub);
      notify.success('Your Annual Newsletter 2026 submission has been successfully submitted.');
    } catch (err) {
      idempotencyKeyRef.current = null;
      setConfirmSubmitOpen(false);
      const apiErrors = err?.response?.data?.errors;
      if (Array.isArray(apiErrors) && apiErrors.length > 0) {
        setSubmitValidationErrors(apiErrors);
      }
      setServerError(err.normalizedMessage || err.message || 'Submission validation failed.');
    } finally {
      submittingRef.current = false;
      setSubmittingFinal(false);
    }
  };

  if (submittedResult) {
    return <SubmissionSuccessScreen submission={submittedResult} />;
  }

  if (isReadOnlyLocked) {
    return (
      <div className="mx-auto max-w-3xl space-y-6" data-testid="submission-locked-notice">
        <Card
          title="Submission Locked for Editorial Review"
          subtitle="Modifications are disabled after submission."
          action={<StatusBadge status={submissionStatus} />}
        >
          <div className="space-y-4">
            <AlertBanner variant="info" title="Editing Disabled">
              <div className="flex items-start gap-2">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  This submission is currently in{' '}
                  <strong>{submissionStatus.replace(/_/g, ' ')}</strong> status and cannot be
                  modified unless an administrator returns it with{' '}
                  <strong>Changes Requested</strong>.
                </span>
              </div>
            </AlertBanner>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={`/user/submissions/${submissionId}`}
                className="inline-flex items-center gap-2 rounded-lg bg-tce-primary px-4 py-2 text-sm font-medium text-white hover:bg-[#1b3e69]"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>View Submission</span>
              </Link>
              <Link
                to="/user/dashboard"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-tce-text hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Return to Dashboard</span>
              </Link>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Top Header & Progress Card */}
      <Card
        title="Newsletter 2026 Submission Form"
        subtitle="Complete each section carefully. Drafts are automatically saved so you can resume anytime."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={submissionStatus} />
            <Link
              to="/user/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-tce-primary hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
          </div>
        }
      >
        <div className="space-y-4">
          <ProgressIndicator steps={WIZARD_STEPS} currentStep={currentStep} />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
            <div className="flex items-center gap-2">
              {isSection1Complete ? (
                <StatusBadge variant="success">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Section 1: Complete</span>
                </StatusBadge>
              ) : (
                <StatusBadge variant="warning">Section 1: Incomplete</StatusBadge>
              )}

              <StatusBadge variant={events.length > 0 ? 'success' : 'neutral'}>
                Events: {events.length}
              </StatusBadge>

              <StatusBadge variant={achievements.length > 0 ? 'success' : 'neutral'}>
                Achievements: {achievements.length}
              </StatusBadge>

              <StatusBadge variant={photographs.length > 0 ? 'success' : 'neutral'}>
                Photos: {photographs.length}
              </StatusBadge>

              {submissionId && (
                <span className="font-mono text-slate-500">
                  Draft #{submissionId.slice(-6).toUpperCase()}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-slate-500" aria-live="polite">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {saveStatus === 'saving' && <span>Saving draft...</span>}
              {saveStatus === 'saved' && (
                <span className="text-tce-secondary">
                  Draft saved{lastSavedAt ? ` at ${lastSavedAt}` : ''}
                </span>
              )}
              {saveStatus === 'error' && (
                <span className="text-rose-600">Auto-save failed</span>
              )}
              {saveStatus === 'idle' && <span>Auto-save enabled</span>}
            </div>
          </div>
        </div>
      </Card>

      {['CHANGES_REQUESTED', 'CHANGES_REQUESTED_FROM_USER'].includes(submissionStatus) && (
        <AlertBanner variant="warning" title="Changes Requested by Administrator">
          <div className="space-y-1">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="font-medium">
                {adminRemarks ||
                  'Please review administrator remarks, update your submission, and re-submit for review.'}
              </p>
            </div>
          </div>
        </AlertBanner>
      )}

      {serverError && (
        <AlertBanner variant="error" title="Submission Validation or Save Error">
          {serverError}
        </AlertBanner>
      )}

      {/* Step 1: Section 1 — Unit Details */}
      {currentStep === 0 && (
        <Card
          title="Section 1: Unit Details"
          subtitle="Provide a title, description, department particulars, and a concise 50–70 word Year at a Glance summary."
        >
          <form onSubmit={(e) => e.preventDefault()} noValidate className="space-y-5">
            <FormInput
              label="Newsletter Title"
              required
              error={errors.title?.message}
              {...register('title')}
            />
            <FormTextarea
              label="Description"
              required
              rows={3}
              error={errors.description?.message}
              {...register('description')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput
                label="Department / Unit Name"
                required
                leftIcon={Building2}
                placeholder="e.g., Department of Computer Science and Engineering"
                error={errors.departmentUnit?.message}
                {...register('departmentUnit')}
              />
            </div>
            <p className="text-sm text-slate-600">
              Select the Sector Administrator for newsletter verification in the final review step.
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput
                label="In-charge Name"
                required
                leftIcon={User}
                placeholder="e.g., Dr. S. Karthikeyan"
                error={errors.inChargeName?.message}
                {...register('inChargeName')}
              />

              <FormInput
                label="Designation"
                required
                leftIcon={Briefcase}
                placeholder="e.g., Professor & Head"
                error={errors.designation?.message}
                {...register('designation')}
              />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Word count validation (whitespace normalized)
                </span>
                <StatusBadge
                  variant={
                    wordCount === 0
                      ? 'neutral'
                      : isWordCountValid
                        ? 'success'
                        : 'warning'
                  }
                >
                  {wordCount} / {YEAR_AT_A_GLANCE_MIN_WORDS}–{YEAR_AT_A_GLANCE_MAX_WORDS} words
                  {wordCount > 0 &&
                    (wordCount < YEAR_AT_A_GLANCE_MIN_WORDS
                      ? ` (${YEAR_AT_A_GLANCE_MIN_WORDS - wordCount} more needed)`
                      : wordCount > YEAR_AT_A_GLANCE_MAX_WORDS
                        ? ` (${wordCount - YEAR_AT_A_GLANCE_MAX_WORDS} over limit)`
                        : ' — Valid')}
                </StatusBadge>
              </div>

              <FormTextarea
                label="Year at a Glance"
                required
                rows={6}
                showWordCount
                minWords={YEAR_AT_A_GLANCE_MIN_WORDS}
                maxWords={YEAR_AT_A_GLANCE_MAX_WORDS}
                value={yearAtAGlanceText}
                placeholder="Summarize key highlights, initiatives, accreditations, and milestones achieved during 2026 in 50 to 70 words..."
                helperText="Strictly 50 to 70 words. Repeated spaces or line breaks are normalized and not counted as extra words."
                error={errors.yearAtAGlance?.message}
                {...register('yearAtAGlance')}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <SecondaryButton
                type="button"
                variant="outline"
                leftIcon={ArrowLeft}
                disabled={currentStep === 0}
                onClick={handlePrevious}
              >
                Previous
              </SecondaryButton>

              <div className="flex flex-wrap items-center gap-3">
                <SecondaryButton
                  type="button"
                  variant="teal"
                  leftIcon={Save}
                  isLoading={saveStatus === 'saving'}
                  onClick={handleManualSaveDraft}
                >
                  Save Draft
                </SecondaryButton>

                <PrimaryButton
                  type="button"
                  rightIcon={ArrowRight}
                  onClick={handleNext}
                  disabled={saveStatus === 'saving'}
                >
                  Next
                </PrimaryButton>
              </div>
            </div>
          </form>
        </Card>
      )}

      {/* Step 2: Section A — Events */}
      {currentStep === 1 && (
        <div className="space-y-6">
          <EventsSection
            submissionId={submissionId}
            events={events}
            onEventsChange={setEvents}
            onDraftDirtyChange={setHasUnsavedEvents}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-card">
            <SecondaryButton
              type="button"
              variant="outline"
              leftIcon={ArrowLeft}
              onClick={handlePrevious}
            >
              Previous
            </SecondaryButton>

            <div className="flex flex-wrap items-center gap-3">
              <SecondaryButton
                type="button"
                variant="teal"
                leftIcon={Save}
                isLoading={saveStatus === 'saving'}
                onClick={handleManualSaveDraft}
              >
                Save Draft
              </SecondaryButton>

              <PrimaryButton type="button" rightIcon={ArrowRight} onClick={handleNext}>
                Next
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Section B — Achievements */}
      {currentStep === 2 && (
        <div className="space-y-6">
          <AchievementsSection
            submissionId={submissionId}
            achievements={achievements}
            onAchievementsChange={setAchievements}
            onDraftDirtyChange={setHasUnsavedAchievements}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-card">
            <SecondaryButton
              type="button"
              variant="outline"
              leftIcon={ArrowLeft}
              onClick={handlePrevious}
            >
              Previous
            </SecondaryButton>

            <div className="flex flex-wrap items-center gap-3">
              <SecondaryButton
                type="button"
                variant="teal"
                leftIcon={Save}
                isLoading={saveStatus === 'saving'}
                onClick={handleManualSaveDraft}
              >
                Save Draft
              </SecondaryButton>

              <PrimaryButton type="button" rightIcon={ArrowRight} onClick={handleNext}>
                Next
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}

      {/* Step 4: Section 4 — Photographs & Quality Validation */}
      {currentStep === 3 && (
        <div className="space-y-6">
          <PhotographsSection
            submissionId={submissionId}
            photographs={photographs}
            onPhotographsChange={setPhotographs}
            onDraftDirtyChange={setHasUnsavedPhotographs}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-card">
            <SecondaryButton
              type="button"
              variant="outline"
              leftIcon={ArrowLeft}
              onClick={handlePrevious}
            >
              Previous
            </SecondaryButton>

            <div className="flex flex-wrap items-center gap-3">
              <SecondaryButton
                type="button"
                variant="teal"
                leftIcon={Save}
                isLoading={saveStatus === 'saving'}
                onClick={handleManualSaveDraft}
              >
                Save Draft
              </SecondaryButton>

              <PrimaryButton type="button" rightIcon={ArrowRight} onClick={handleNext}>
                Next
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}

      {/* Step 5: Documents, Statistical Data & Final Submission */}
      {currentStep === 4 && (
        <div className="space-y-6">
          <Card
            title="Verification Routing"
            subtitle="Choose which Sector Administrator should receive this newsletter for verification and validation."
          >
            <SelectDropdown
              label="Sector Administrator for Verification"
              required
              placeholder="Select one of the 18 Sector Administrator roles"
              options={DESIGNATED_PERSON_OPTIONS}
              error={errors.designatedCategory?.message}
              helperText="This selection determines which sector receives the submitted newsletter."
              {...register('designatedCategory')}
            />
          </Card>

          <DocumentsAndStatsSection
            submissionId={submissionId}
            wordDocument={wordDocument}
            onWordDocumentChange={(doc) => {
              setWordDocument(doc);
              setSubmitValidationErrors([]);
            }}
            supportingDataOption={supportingDataOption}
            onSupportingDataOptionChange={setSupportingDataOption}
            statisticalTables={statisticalTables}
            onStatisticalTablesChange={setStatisticalTables}
            statisticalFile={statisticalFile}
            onStatisticalFileChange={setStatisticalFile}
            chartEntries={chartEntries}
            onChartEntriesChange={setChartEntries}
          />

          <FinalValidationSummary
            unitValues={watchedValues}
            events={events}
            achievements={achievements}
            photographs={photographs}
            wordDocument={wordDocument}
            verificationConfirmed={verificationConfirmed}
            onVerificationChange={(checked) => {
              setVerificationConfirmed(checked);
              setSubmitValidationErrors([]);
            }}
            onJumpToStep={(stepIdx) => setCurrentStep(stepIdx)}
            verificationInputRef={verificationInputRef}
            serverValidationErrors={submitValidationErrors}
            disabled={submittingFinal}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-card">
            <SecondaryButton
              type="button"
              variant="outline"
              leftIcon={ArrowLeft}
              onClick={handlePrevious}
              disabled={submittingFinal}
            >
              Previous
            </SecondaryButton>

            <div className="flex flex-wrap items-center gap-3">
              <SecondaryButton
                type="button"
                variant="teal"
                leftIcon={Save}
                isLoading={saveStatus === 'saving'}
                disabled={submittingFinal}
                onClick={handleManualSaveDraft}
              >
                Save Draft
              </SecondaryButton>

              {submissionId && (
                <PrimaryButton
                  type="button"
                  leftIcon={Send}
                  isLoading={submittingFinal}
                  disabled={!verificationConfirmed || !finalEvaluation.allValid || submittingFinal}
                  onClick={() => setConfirmSubmitOpen(true)}
                >
                  Validate and Submit
                </PrimaryButton>
              )}
            </div>
          </div>

          <ConfirmationDialog
            isOpen={confirmSubmitOpen}
            onClose={() => {
              if (!submittingFinal) setConfirmSubmitOpen(false);
            }}
            isLoading={submittingFinal}
            title="Submit Newsletter Entry for Review?"
            message={`This newsletter will be sent to ${watchedValues.designatedCategory || 'the selected Sector Administrator'} for verification. Once submitted, it cannot be edited unless changes are requested.`}
            confirmLabel="Confirm & Submit"
            onConfirm={handleConfirmFinalSubmit}
          />
        </div>
      )}
    </div>
  );
}

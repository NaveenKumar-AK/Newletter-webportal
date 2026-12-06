import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, KeyRound, Mail } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { FormInput } from '../../components/forms/FormInput.jsx';
import { PrimaryButton } from '../../components/ui/PrimaryButton.jsx';
import { forgotPasswordFormSchema } from '../../validations/auth.validation.js';
import { requestPasswordReset } from '../../services/auth.service.js';

export function ForgotPasswordPage() {
  const [submittedMessage, setSubmittedMessage] = useState('');
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(forgotPasswordFormSchema),
    defaultValues: { officialEmail: '' },
  });

  const onSubmit = async ({ officialEmail }) => {
    setServerError('');
    setSubmittedMessage('');
    try {
      const response = await requestPasswordReset(officialEmail);
      setSubmittedMessage(
        response?.message ||
          'If an account with that official email exists, a password reset link has been sent.',
      );
    } catch (err) {
      setServerError(err.normalizedMessage || 'Unable to process reset request.');
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Card
        title="Forgot Password"
        subtitle="Request a single-use password reset link for your registered TCE portal account."
        action={
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-tce-primary/10 text-tce-primary">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
        }
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError && (
            <AlertBanner variant="error" title="Request Failed">
              {serverError}
            </AlertBanner>
          )}

          {submittedMessage && (
            <AlertBanner variant="success" title="Reset Request Received">
              {submittedMessage}
            </AlertBanner>
          )}

          <FormInput
            label="Official Email Address"
            type="email"
            required
            leftIcon={Mail}
            autoComplete="email"
            placeholder="name@tce.edu"
            error={errors.officialEmail?.message}
            {...register('officialEmail')}
          />

          <PrimaryButton type="submit" size="lg" isLoading={isSubmitting} className="w-full">
            Send Reset Link
          </PrimaryButton>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-tce-primary hover:text-tce-secondary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Role Selection</span>
          </Link>
          <Link to="/user/login" className="text-sm font-medium text-tce-secondary hover:underline">
            Return to Sign In
          </Link>
        </div>
      </Card>
    </div>
  );
}

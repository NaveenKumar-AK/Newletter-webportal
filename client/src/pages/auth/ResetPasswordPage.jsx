import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { PasswordField } from '../../components/forms/PasswordField.jsx';
import { PrimaryButton } from '../../components/ui/PrimaryButton.jsx';
import {
  PASSWORD_STRENGTH_MESSAGE,
  resetPasswordFormSchema,
} from '../../validations/auth.validation.js';
import { confirmPasswordReset } from '../../services/auth.service.js';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [successMessage, setSuccessMessage] = useState('');
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    setSuccessMessage('');
    try {
      const response = await confirmPasswordReset({
        token,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
      });
      setSuccessMessage(
        response?.message || 'Password reset successful. You may now sign in.',
      );
    } catch (err) {
      setServerError(err.normalizedMessage || 'Reset link is invalid or has expired.');
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Card
        title="Reset Password"
        subtitle="Set a strong new password using your single-use reset token."
        action={
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-tce-primary/10 text-tce-primary">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
        }
      >
        {!token ? (
          <AlertBanner variant="error" title="Missing Reset Token">
            No reset token was found in the URL. Please request a new password reset link.
          </AlertBanner>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            {serverError && (
              <AlertBanner variant="error" title="Reset Failed">
                {serverError}
              </AlertBanner>
            )}

            {successMessage && (
              <AlertBanner variant="success" title="Password Updated">
                {successMessage}
              </AlertBanner>
            )}

            <PasswordField
              label="New Password"
              required
              autoComplete="new-password"
              helperText={PASSWORD_STRENGTH_MESSAGE}
              error={errors.newPassword?.message}
              {...register('newPassword')}
            />

            <PasswordField
              label="Confirm New Password"
              required
              autoComplete="new-password"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />

            <PrimaryButton type="submit" size="lg" isLoading={isSubmitting} className="w-full">
              Update Password
            </PrimaryButton>
          </form>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-tce-primary hover:text-tce-secondary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Role Selection</span>
          </Link>
          <Link to="/user/login" className="text-sm font-medium text-tce-secondary hover:underline">
            Go to Sign In
          </Link>
        </div>
      </Card>
    </div>
  );
}

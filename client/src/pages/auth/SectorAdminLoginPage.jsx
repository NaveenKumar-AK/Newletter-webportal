import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ClipboardCheck, Mail } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { FormInput } from '../../components/forms/FormInput.jsx';
import { PasswordField } from '../../components/forms/PasswordField.jsx';
import { PrimaryButton } from '../../components/ui/PrimaryButton.jsx';
import { loginFormSchema } from '../../validations/auth.validation.js';
import { useAuth } from '../../hooks/useAuth.js';
import { notify } from '../../utils/toast.js';

export function SectorAdminLoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { officialEmail: '', password: '', rememberMe: false },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      await login({
        officialEmail: values.officialEmail,
        password: values.password,
        rememberMe: values.rememberMe,
        portalRole: 'SECTOR_ADMIN',
      });
      notify.success('Signed in to your Sector Administrator Portal');
      navigate('/sector/dashboard', { replace: true });
    } catch (error) {
      setServerError(error.normalizedMessage || 'Unable to sign in. Please check your credentials.');
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Card
        title="Sector Administrator Sign In"
        subtitle="Access submissions assigned to your designated sector."
        action={
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
            <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
          </div>
        }
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError && (
            <AlertBanner variant="error" title="Sign In Failed">{serverError}</AlertBanner>
          )}
          <FormInput
            label="Official Email"
            type="email"
            required
            leftIcon={Mail}
            autoComplete="email"
            error={errors.officialEmail?.message}
            {...register('officialEmail')}
          />
          <PasswordField
            label="Password"
            required
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <div className="flex items-center justify-between gap-3 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 text-tce-text">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" {...register('rememberMe')} />
              Remember Me
            </label>
            <Link to="/forgot-password" className="font-medium text-tce-secondary hover:underline">
              Forgot Password?
            </Link>
          </div>
          <PrimaryButton type="submit" size="lg" isLoading={isSubmitting} className="w-full">
            Sign In
          </PrimaryButton>
        </form>
        <div className="mt-6 border-t border-slate-100 pt-4">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-tce-primary hover:text-tce-secondary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Role Selection
          </Link>
        </div>
      </Card>
    </div>
  );
}

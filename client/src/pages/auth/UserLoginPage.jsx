import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, LogIn, Mail, UserPlus } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { FormInput } from '../../components/forms/FormInput.jsx';
import { PasswordField } from '../../components/forms/PasswordField.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { loginFormSchema } from '../../validations/auth.validation.js';
import { useAuth } from '../../hooks/useAuth.js';
import { notify } from '../../utils/toast.js';

export function UserLoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      officialEmail: '',
      password: '',
      rememberMe: false,
    },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      await login({
        officialEmail: values.officialEmail,
        password: values.password,
        rememberMe: values.rememberMe,
        portalRole: 'USER',
      });
      notify.success('Welcome back to the User Portal');
      navigate('/user/dashboard', { replace: true });
    } catch (err) {
      setServerError(err.normalizedMessage || 'Unable to sign in. Please verify your credentials.');
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Card
        title="User Sign In"
        subtitle="Department & Unit Representatives — Access your Annual Newsletter 2026 submissions."
        action={
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-tce-secondary text-white">
            <LogIn className="h-5 w-5" aria-hidden="true" />
          </div>
        }
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError && (
            <AlertBanner variant="error" title="Sign In Failed">
              {serverError}
            </AlertBanner>
          )}

          <FormInput
            label="Registered Email"
            type="email"
            required
            leftIcon={Mail}
            autoComplete="email"
            placeholder="department@tce.edu"
            error={errors.officialEmail?.message}
            {...register('officialEmail')}
          />

          <PasswordField
            label="Password"
            required
            autoComplete="current-password"
            placeholder="Enter your password"
            error={errors.password?.message}
            {...register('password')}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-tce-text">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-tce-secondary focus:ring-tce-secondary"
                {...register('rememberMe')}
              />
              <span>Remember Me (30 days)</span>
            </label>

            <Link
              to="/forgot-password"
              className="text-sm font-medium text-tce-secondary hover:underline"
            >
              Forgot Password?
            </Link>
          </div>

          <SecondaryButton
            type="submit"
            variant="teal"
            size="lg"
            isLoading={isSubmitting}
            className="w-full"
          >
            Sign In
          </SecondaryButton>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-tce-primary hover:text-tce-secondary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Role Selection</span>
          </Link>

          <Link
            to="/user/register"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-tce-secondary hover:underline"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>New Unit? Register</span>
          </Link>
        </div>
      </Card>
    </div>
  );
}

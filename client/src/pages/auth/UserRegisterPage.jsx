import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Briefcase, Building2, LogIn, Mail, User, UserPlus } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { FormInput } from '../../components/forms/FormInput.jsx';
import { SelectDropdown } from '../../components/forms/SelectDropdown.jsx';
import { PasswordField } from '../../components/forms/PasswordField.jsx';
import { PrimaryButton } from '../../components/ui/PrimaryButton.jsx';
import { DESIGNATED_PERSON_OPTIONS } from '../../constants/categories.js';
import {
  PASSWORD_STRENGTH_MESSAGE,
  registerFormSchema,
} from '../../validations/auth.validation.js';
import { useAuth } from '../../hooks/useAuth.js';
import { notify } from '../../utils/toast.js';

export function UserRegisterPage() {
  const navigate = useNavigate();
  const { register: registerAccount } = useAuth();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      departmentUnitName: '',
      designatedCategory: '',
      inChargeName: '',
      officialEmail: '',
      designation: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      await registerAccount({
        departmentUnitName: values.departmentUnitName,
        designatedCategory: values.designatedCategory,
        inChargeName: values.inChargeName,
        officialEmail: values.officialEmail,
        designation: values.designation,
        password: values.password,
        confirmPassword: values.confirmPassword,
      });
      notify.success('Account registered successfully');
      navigate('/user/dashboard', { replace: true });
    } catch (err) {
      setServerError(
        err.normalizedMessage || 'Registration failed. Please review your details and try again.',
      );
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card
        title="User Registration"
        subtitle="Register your department, centre, club, cell or unit for Annual Newsletter 2026."
        action={
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-tce-primary/10 text-tce-primary">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>
        }
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError && (
            <AlertBanner variant="error" title="Registration Error">
              {serverError}
            </AlertBanner>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="Department / Unit Name"
              required
              leftIcon={Building2}
              placeholder="e.g., Department of CSE"
              error={errors.departmentUnitName?.message}
              {...register('departmentUnitName')}
            />

            <SelectDropdown
              label="Designated Category"
              required
              placeholder="Select designated category"
              options={DESIGNATED_PERSON_OPTIONS}
              error={errors.designatedCategory?.message}
              {...register('designatedCategory')}
            />
          </div>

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
              placeholder="e.g., Associate Professor"
              error={errors.designation?.message}
              {...register('designation')}
            />
          </div>

          <FormInput
            label="Official Email Address"
            type="email"
            required
            leftIcon={Mail}
            autoComplete="email"
            placeholder="unit.coord@tce.edu"
            error={errors.officialEmail?.message}
            {...register('officialEmail')}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <PasswordField
              label="Password"
              required
              autoComplete="new-password"
              helperText={PASSWORD_STRENGTH_MESSAGE}
              error={errors.password?.message}
              {...register('password')}
            />

            <PasswordField
              label="Confirm Password"
              required
              autoComplete="new-password"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
          </div>

          <PrimaryButton type="submit" size="lg" isLoading={isSubmitting} className="w-full">
            Register Account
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

          <Link
            to="/user/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-tce-secondary hover:underline"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Already Registered? User Sign In</span>
          </Link>
        </div>
      </Card>
    </div>
  );
}

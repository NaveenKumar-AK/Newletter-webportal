import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, Save } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { FormInput } from '../../components/forms/FormInput.jsx';
import { SelectDropdown } from '../../components/forms/SelectDropdown.jsx';
import { PrimaryButton } from '../../components/ui/PrimaryButton.jsx';
import { DESIGNATED_PERSON_OPTIONS } from '../../constants/categories.js';
import { useAuth } from '../../hooks/useAuth.js';
import { updateUserProfile } from '../../services/user.service.js';
import { notify } from '../../utils/toast.js';

export function UserProfilePage() {
  const { user, refreshUser } = useAuth();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm({
    defaultValues: {
      departmentUnitName: user?.departmentUnitName || '',
      designatedCategory: user?.designatedCategory || '',
      inChargeName: user?.inChargeName || '',
      designation: user?.designation || '',
    },
  });

  useEffect(() => {
    if (user) {
      reset({
        departmentUnitName: user.departmentUnitName || '',
        designatedCategory: user.designatedCategory || '',
        inChargeName: user.inChargeName || '',
        designation: user.designation || '',
      });
    }
  }, [user, reset]);

  const onSubmit = async (values) => {
    setServerError('');
    try {
      await updateUserProfile(values);
      await refreshUser();
      notify.success('Profile updated successfully');
    } catch (err) {
      setServerError(err.normalizedMessage || 'Unable to update profile.');
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card
        title="Unit & Coordinator Profile"
        subtitle="Manage your department/unit contact and designated category details."
        action={
          <Link
            to="/user/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-tce-primary hover:text-tce-secondary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        }
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError && (
            <AlertBanner variant="error" title="Profile Update Failed">
              {serverError}
            </AlertBanner>
          )}

          <FormInput
            label="Official Email"
            value={user?.officialEmail || ''}
            disabled
            helperText="Official email cannot be changed."
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="Department / Unit Name"
              required
              {...register('departmentUnitName', { required: true })}
            />
            <SelectDropdown
              label="Designated Category"
              required
              options={DESIGNATED_PERSON_OPTIONS}
              {...register('designatedCategory', { required: true })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput
              label="In-charge Name"
              required
              {...register('inChargeName', { required: true })}
            />
            <FormInput
              label="Designation"
              required
              {...register('designation', { required: true })}
            />
          </div>

          <PrimaryButton type="submit" leftIcon={Save} isLoading={isSubmitting}>
            Save Profile
          </PrimaryButton>
        </form>
      </Card>
    </div>
  );
}

import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { PrimaryButton } from '../components/ui/PrimaryButton.jsx';
import { SecondaryButton } from '../components/ui/SecondaryButton.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { DESIGNATED_PERSONS } from '../constants/categories.js';

export function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="space-y-10">
      {/* Welcome Hero Section */}
      <section
        aria-labelledby="welcome-heading"
        className="relative overflow-hidden rounded-2xl border border-tce-primary/15 bg-white p-6 shadow-card sm:p-10"
      >
        <div
          className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-tce-primary via-tce-secondary to-tce-accent"
          aria-hidden="true"
        />

        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-4 flex justify-center">
            <StatusBadge variant="accent">Official Academic Edition 2026</StatusBadge>
          </div>

          <h1
            id="welcome-heading"
            className="text-2xl font-bold tracking-tight text-tce-primary sm:text-4xl"
          >
            Welcome to the Annual Newsletter 2026 Portal
          </h1>

          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            Submit, manage and review departmental achievements, events and highlights for the TCE
            Annual Newsletter 2026.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600 sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-tce-secondary" aria-hidden="true" />
              {DESIGNATED_PERSONS.length} Designated Categories
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-tce-secondary" aria-hidden="true" />
              Automated Quality Validation
            </span>
            <Link
              to="/guidelines"
              className="inline-flex items-center gap-1.5 text-tce-primary underline-offset-4 hover:text-tce-secondary hover:underline"
            >
              <BookOpenCheck className="h-4 w-4 text-tce-accent" aria-hidden="true" />
              View Submission Guidelines
            </Link>
          </div>
        </div>
      </section>

      {/* Role Selection Access Cards */}
      <section aria-labelledby="role-selection-heading" className="space-y-4">
        <div className="text-center">
          <h2 id="role-selection-heading" className="text-lg font-semibold text-tce-primary">
            Select Your Portal Access
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Choose the portal matching your institutional role to continue.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {/* Card 1: Admin Portal (Sign In only — never show Admin Registration) */}
          <article className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-tce-primary/30 hover:shadow-elevated sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-tce-primary text-tce-accent shadow-sm">
                  <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                </div>
                <StatusBadge variant="info">Editorial Administration</StatusBadge>
              </div>

              <h3 className="mt-5 text-xl font-bold text-tce-primary">Admin Portal</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Manage, review and approve department newsletter submissions.
              </p>
            </div>

            <div className="mt-7 border-t border-slate-100 pt-5">
              <PrimaryButton
                type="button"
                size="lg"
                rightIcon={ArrowRight}
                onClick={() => navigate('/admin/login')}
                className="w-full"
              >
                Admin Sign In
              </PrimaryButton>
            </div>
          </article>

          <article className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-tce-accent/50 hover:shadow-elevated sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-800 shadow-sm">
                  <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
                </div>
                <StatusBadge variant="accent">18 Designated Sectors</StatusBadge>
              </div>
              <h3 className="mt-5 text-xl font-bold text-tce-primary">Sector Administrator Portal</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Verify submissions assigned to your sector, edit content, and forward reviews to Admin.
              </p>
            </div>
            <div className="mt-7 border-t border-slate-100 pt-5">
              <PrimaryButton
                type="button"
                size="lg"
                rightIcon={ArrowRight}
                onClick={() => navigate('/sector/login')}
                className="w-full"
              >
                Sector Administrator Sign In
              </PrimaryButton>
            </div>
          </article>

          {/* Card 2: User Portal */}
          <article className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-tce-secondary/40 hover:shadow-elevated sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-tce-secondary text-white shadow-sm">
                  <Building2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <StatusBadge variant="success">Departments & Units</StatusBadge>
              </div>

              <h3 className="mt-5 text-xl font-bold text-tce-primary">User Portal</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Submit departmental events, achievements, photographs and newsletter content.
              </p>
            </div>

            <div className="mt-7 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <SecondaryButton
                type="button"
                variant="teal"
                size="lg"
                leftIcon={LogIn}
                onClick={() => navigate('/user/login')}
                className="w-full"
              >
                User Sign In
              </SecondaryButton>

              <SecondaryButton
                type="button"
                variant="outline"
                size="lg"
                leftIcon={UserPlus}
                onClick={() => navigate('/user/register')}
                className="w-full"
              >
                User Register
              </SecondaryButton>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}

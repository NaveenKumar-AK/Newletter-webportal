import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, BookOpenCheck, CheckCircle2, RefreshCw, Users } from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { AlertBanner } from '../components/common/AlertBanner.jsx';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { fetchApiHealth } from '../services/api.js';

export function HomePage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchApiHealth();
      setHealth(response?.data || null);
    } catch (err) {
      setError(err.normalizedMessage || 'Unable to reach backend API.');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  return (
    <div className="space-y-6">
      <Card
        title="Welcome to the TCE Annual Newsletter 2026 Portal"
        subtitle="Thiagarajar College of Engineering, Madurai — Centralized content collection, automated quality validation, and editorial review platform."
        action={
          <Link
            to="/guidelines"
            className="inline-flex items-center gap-2 rounded-lg bg-tce-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-tce-primary/90"
          >
            <BookOpenCheck className="h-4 w-4 text-tce-accent" aria-hidden="true" />
            <span>View Validation Standards</span>
          </Link>
        }
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-tce-background p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Designated Categories
            </p>
            <p className="mt-2 text-2xl font-bold text-tce-primary">{DESIGNATED_PERSONS.length}</p>
            <p className="mt-1 text-xs text-slate-600">
              Departments, centres, clubs, cells & units
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-tce-background p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Submission Policy
            </p>
            <p className="mt-2 text-2xl font-bold text-tce-secondary">Multiple</p>
            <p className="mt-1 text-xs text-slate-600">
              Units may submit multiple verified entries
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-tce-background p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Platform Status
            </p>
            <div className="mt-2 flex items-center gap-2">
              {loading ? (
                <StatusBadge variant="neutral">Checking API...</StatusBadge>
              ) : health ? (
                <StatusBadge variant="success">API Online</StatusBadge>
              ) : (
                <StatusBadge variant="warning">API Offline</StatusBadge>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              {health?.database?.connected
                ? 'Database connected'
                : health
                  ? `Database: ${health.database?.state || 'disconnected'}`
                  : 'Waiting for backend server'}
            </p>
          </div>
        </div>
      </Card>

      <Card
        title="Backend Service Diagnostics"
        subtitle="Live connectivity status between the React portal and Express API."
        action={
          <button
            type="button"
            onClick={loadHealth}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-tce-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{loading ? 'Checking...' : 'Refresh Status'}</span>
          </button>
        }
      >
        {loading && (
          <AlertBanner variant="info" title="Checking API connectivity">
            Querying <code>/api/health</code> for backend readiness...
          </AlertBanner>
        )}

        {!loading && error && (
          <AlertBanner variant="error" title="Backend connection unavailable">
            {error} Start the Express server and ensure MongoDB is configured in <code>server/.env</code>.
          </AlertBanner>
        )}

        {!loading && !error && health && (
          <AlertBanner variant="success" title="API service responded normally">
            <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                Service: <strong>{health.service}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Database: <strong>{health.database?.state}</strong>
              </span>
              <span>
                File Storage:{' '}
                <strong>
                  {(health.fileStorageReady ?? health.database?.connected)
                    ? 'MongoDB GridFS Ready'
                    : 'Pending DB'}
                </strong>
              </span>
            </div>
          </AlertBanner>
        )}
      </Card>

      <Card
        title="Designated Person Categories"
        subtitle="All submissions are categorized under one of the official TCE designated heads below."
        action={
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-tce-secondary">
            <Users className="h-4 w-4" aria-hidden="true" />
            {DESIGNATED_PERSONS.length} Categories
          </span>
        }
      >
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {DESIGNATED_PERSONS.map((person) => (
            <li
              key={person}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-tce-background/70 px-3.5 py-2.5 text-sm font-medium text-tce-text"
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-tce-accent" aria-hidden="true" />
              <span>{person}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

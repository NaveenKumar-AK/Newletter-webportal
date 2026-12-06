import React from 'react';
import { AlertCircle } from 'lucide-react';

export function FormFieldWrapper({
  id,
  label,
  required = false,
  helperText,
  error,
  footerRight,
  children,
  className = '',
}) {
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-tce-primary">
          <span>{label}</span>
          {required && (
            <span className="ml-1 text-rose-600" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      {children}

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {error ? (
            <p id={errorId} role="alert" className="flex items-center gap-1.5 text-xs text-rose-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          ) : helperText ? (
            <p id={helperId} className="text-xs text-slate-500">
              {helperText}
            </p>
          ) : null}
        </div>
        {footerRight && <div className="shrink-0">{footerRight}</div>}
      </div>
    </div>
  );
}

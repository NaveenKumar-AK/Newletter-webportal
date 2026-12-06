import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal.jsx';
import { PrimaryButton } from './PrimaryButton.jsx';
import { SecondaryButton } from './SecondaryButton.jsx';

export function ConfirmationDialog({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  isLoading = false,
}) {
  const isDanger = variant === 'danger';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={isLoading}>
            {cancelLabel}
          </SecondaryButton>
          {isDanger ? (
            <SecondaryButton
              variant="danger"
              onClick={onConfirm}
              isLoading={isLoading}
            >
              {confirmLabel}
            </SecondaryButton>
          ) : (
            <PrimaryButton onClick={onConfirm} isLoading={isLoading}>
              {confirmLabel}
            </PrimaryButton>
          )}
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
            isDanger ? 'bg-rose-50 text-rose-600' : 'bg-tce-accent/20 text-[#8B651E]'
          }`}
        >
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm leading-relaxed text-tce-text">{message}</p>
      </div>
    </Modal>
  );
}

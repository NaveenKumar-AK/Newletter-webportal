import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhotographsSection } from '../src/components/submissions/PhotographsSection.jsx';
import * as submissionService from '../src/services/submission.service.js';

vi.mock('../src/services/submission.service.js', () => ({
  inspectPhotographFile: vi.fn(),
  uploadPhotographEntry: vi.fn(),
  updatePhotographEntry: vi.fn(),
  removePhotographEntry: vi.fn(),
}));

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `word${i + 1}`).join(' ');
}

function PhotosHarness() {
  const [photos, setPhotos] = useState([]);
  return (
    <PhotographsSection
      submissionId="sub1"
      photographs={photos}
      onPhotographsChange={setPhotos}
    />
  );
}

describe('Module 09: Photograph Upload, Quality Feedback & Caption Validation UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  it('validates caption 20–40 words, displays Sharp quality feedback, and uploads valid photograph entry', async () => {
    const user = userEvent.setup();
    submissionService.inspectPhotographFile.mockResolvedValue({
      success: true,
      data: {
        inspection: {
          status: 'WARNING',
          valid: true,
          errors: [],
          warnings: ["DPI metadata is missing. Please verify the original photograph's print quality."],
          checks: [
            {
              code: 'RESOLUTION',
              level: 'PASS',
              message: 'Image meets the minimum resolution requirement.',
            },
            {
              code: 'DPI_METADATA',
              level: 'WARNING',
              message: "DPI metadata is missing. Please verify the original photograph's print quality.",
            },
          ],
          metadata: {
            width: 2400,
            height: 1800,
            fileSize: 2 * 1024 * 1024,
            dpiMetadata: {
              xDpi: null,
              printWidthInches: 8,
              printHeightInches: 6,
            },
          },
        },
      },
    });

    submissionService.uploadPhotographEntry.mockResolvedValue({
      success: true,
      data: {
        item: {
          _id: 'ph1',
          date: '2026-03-20T00:00:00.000Z',
          title: 'Convocation Ceremony',
          venue: 'TCE Main Auditorium',
          namesAndDesignations: 'Dr. Anand, HoD',
          significance: 'Annual awards',
          caption: makeWords(25),
          originalFileUrl: 'https://res.cloudinary.com/demo/image/upload/p1.jpg',
          publicId: 'tce/p1',
          width: 2400,
          height: 1800,
          fileSize: 2 * 1024 * 1024,
          dpiMetadata: { xDpi: null },
          qualityReport: { status: 'WARNING', requiresAdminReview: true, checks: [] },
          additionalOriginalFiles: [],
          reviewWarningNote: "DPI metadata is missing. Please verify the original photograph's print quality.",
        },
      },
    });
    submissionService.removePhotographEntry.mockResolvedValue({ success: true });

    render(<PhotosHarness />);

    await user.click(screen.getAllByRole('button', { name: /add photograph entry/i })[0]);
    expect(screen.getByText('Photograph Entry #1')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2026-03-20' } });
    await user.type(screen.getByLabelText(/^event title/i), 'Convocation Ceremony');
    await user.type(screen.getByLabelText(/^venue/i), 'TCE Main Auditorium');
    await user.type(screen.getByLabelText(/^names and designations/i), 'Dr. Anand, HoD');
    await user.type(screen.getByLabelText(/^significance/i), 'Annual awards');

    // Invalid 12-word caption blocks submission
    fireEvent.change(screen.getByLabelText(/^caption/i), {
      target: { value: makeWords(12) },
    });
    expect(screen.getByText(/12 \/ 20–40 words/i)).toBeInTheDocument();

    // Valid 25-word caption
    fireEvent.change(screen.getByLabelText(/^caption/i), {
      target: { value: makeWords(25) },
    });
    expect(screen.getByText(/25 \/ 20–40 words/i)).toBeInTheDocument();

    // Undersized file (<1 MB) triggers immediate error and does NOT call inspectPhotographFile
    const fileInput = screen.getByLabelText(/upload original photograph/i);
    const tinyFile = new File([new Uint8Array(2000)], 'tiny.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [tinyFile] } });
    expect(await screen.findByText(/between 1 MB and 10 MB/i)).toBeInTheDocument();
    expect(submissionService.inspectPhotographFile).not.toHaveBeenCalled();

    // Replace with valid 2 MB file
    const validFile = new File([new Uint8Array(2 * 1024 * 1024)], 'original.jpg', {
      type: 'image/jpeg',
    });
    await user.click(screen.getByRole('button', { name: /replace image/i }));
    const replaceInput = screen.getByLabelText(/replace photograph/i);
    fireEvent.change(replaceInput, { target: { files: [validFile] } });

    expect(
      await screen.findByText(/Image meets the minimum resolution requirement\./i),
    ).toBeInTheDocument();
    expect(screen.getByText(/DPI metadata is missing/i)).toBeInTheDocument();

    // Save Photograph Entry
    await user.click(screen.getByRole('button', { name: /save photograph entry/i }));

    expect(await screen.findByText('1 Entry Saved')).toBeInTheDocument();
    expect(screen.getByText('Convocation Ceremony')).toBeInTheDocument();
    expect(screen.getByText('Flagged for Administrator Review')).toBeInTheDocument();

    // Remove entry via confirmation dialog
    await user.click(screen.getByRole('button', { name: /remove entry/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /remove entry/i }));

    await waitFor(() => {
      expect(submissionService.removePhotographEntry).toHaveBeenCalledWith('sub1', 'ph1');
    });
    expect(await screen.findByText('0 Entries Saved')).toBeInTheDocument();
  });
});

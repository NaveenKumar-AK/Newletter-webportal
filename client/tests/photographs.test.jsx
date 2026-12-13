import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NestedPhotographsPanel } from '../src/components/submissions/NestedAttachments.jsx';
import * as submissionService from '../src/services/submission.service.js';

vi.mock('../src/services/submission.service.js', () => ({
  inspectPhotographFile: vi.fn(),
  uploadNestedPhotograph: vi.fn(),
  updateNestedPhotograph: vi.fn(),
  removeNestedPhotograph: vi.fn(),
  uploadNestedDocument: vi.fn(),
  removeNestedDocument: vi.fn(),
  addNestedChart: vi.fn(),
  removeNestedChart: vi.fn(),
  fetchDocumentDownloadInfo: vi.fn(),
}));

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `word${i + 1}`).join(' ');
}

function EventPhotosHarness() {
  const [photos, setPhotos] = useState([]);
  return (
    <NestedPhotographsPanel
      submissionId="sub1"
      parentType="events"
      parentId="ev1"
      mode="event"
      heading="B. Event Photographs"
      photographs={photos}
      onPhotographsChange={setPhotos}
    />
  );
}

function AchievementPhotosHarness() {
  const [photos, setPhotos] = useState([]);
  return (
    <NestedPhotographsPanel
      submissionId="sub1"
      parentType="achievements"
      parentId="ach1"
      mode="achievement"
      heading="B. Achievement Photographs"
      photographs={photos}
      onPhotographsChange={setPhotos}
    />
  );
}

describe('Module 09: Nested Event & Achievement Photograph Upload & Quality Validation UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  it('uploads event photograph with Photograph Title + Original Photograph Upload alone', async () => {
    const user = userEvent.setup();
    submissionService.inspectPhotographFile.mockResolvedValue({
      success: true,
      data: {
        inspection: {
          status: 'PASS',
          valid: true,
          errors: [],
          warnings: [],
          checks: [
            {
              code: 'RESOLUTION',
              level: 'PASS',
              message: 'Image meets the minimum resolution requirement.',
            },
          ],
          metadata: {
            width: 2400,
            height: 1800,
            fileSize: 2 * 1024 * 1024,
            dpiMetadata: { xDpi: 300, printWidthInches: 8, printHeightInches: 6 },
          },
        },
      },
    });
    submissionService.uploadNestedPhotograph.mockResolvedValue({
      success: true,
      data: {
        item: {
          _id: 'eph1',
          title: 'Inaugural Address',
          originalFileUrl: '/api/photographs/file/g1',
          publicId: 'g1',
          width: 2400,
          height: 1800,
          fileSize: 2 * 1024 * 1024,
          qualityReport: { status: 'PASS', checks: [] },
          additionalOriginalFiles: [],
        },
      },
    });

    render(<EventPhotosHarness />);

    await user.click(screen.getByRole('button', { name: /add photo/i }));
    expect(screen.queryByLabelText(/^caption/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^photograph title/i), 'Inaugural Address');

    const fileInput = screen.getByLabelText(/upload original photograph/i);
    const validFile = new File([new Uint8Array(2 * 1024 * 1024)], 'event.jpg', {
      type: 'image/jpeg',
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    expect(
      await screen.findByText(/Image meets the minimum resolution requirement\./i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save photograph/i }));
    expect(await screen.findByText('Inaugural Address')).toBeInTheDocument();
  });

  it('validates achievement photograph caption 20–40 words, displays Sharp quality feedback, and removes entry', async () => {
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

    submissionService.uploadNestedPhotograph.mockResolvedValue({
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
          originalFileUrl: '/api/photographs/file/p1',
          publicId: 'p1',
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
    submissionService.removeNestedPhotograph.mockResolvedValue({ success: true });

    render(<AchievementPhotosHarness />);

    await user.click(screen.getByRole('button', { name: /add photo/i }));

    fireEvent.change(screen.getByLabelText(/^photograph date/i), { target: { value: '2026-03-20' } });
    await user.type(screen.getByLabelText(/^photograph title/i), 'Convocation Ceremony');
    await user.type(screen.getByLabelText(/^venue/i), 'TCE Main Auditorium');
    await user.type(screen.getByLabelText(/^names and designations/i), 'Dr. Anand, HoD');
    await user.type(screen.getByLabelText(/^significance/i), 'Annual awards');

    fireEvent.change(screen.getByLabelText(/^caption/i), {
      target: { value: makeWords(12) },
    });
    expect(screen.getByText(/12 \/ 20–40 words/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^caption/i), {
      target: { value: makeWords(25) },
    });
    expect(screen.getByText(/25 \/ 20–40 words/i)).toBeInTheDocument();

    const fileInput = screen.getByLabelText(/upload original photograph/i);
    const tinyFile = new File([new Uint8Array(2000)], 'tiny.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [tinyFile] } });
    expect(await screen.findByText(/between 1 MB and 10 MB/i)).toBeInTheDocument();
    expect(submissionService.inspectPhotographFile).not.toHaveBeenCalled();

    const validFile = new File([new Uint8Array(2 * 1024 * 1024)], 'original.jpg', {
      type: 'image/jpeg',
    });
    await user.click(screen.getByRole('button', { name: /replace/i }));
    const replaceInput = screen.getByLabelText(/replace photograph/i);
    fireEvent.change(replaceInput, { target: { files: [validFile] } });

    expect(
      await screen.findByText(/Image meets the minimum resolution requirement\./i),
    ).toBeInTheDocument();
    expect(screen.getByText(/DPI metadata is missing/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save photograph/i }));

    expect(await screen.findByText('1 Photo Entry')).toBeInTheDocument();
    expect(screen.getByText('Convocation Ceremony')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /remove photo/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /remove photo/i }));

    await waitFor(() => {
      expect(submissionService.removeNestedPhotograph).toHaveBeenCalledWith(
        'achievements',
        'sub1',
        'ach1',
        'ph1',
      );
    });
    expect(await screen.findByText('0 Photo Entries')).toBeInTheDocument();
  });
});

import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, FileSpreadsheet, FileText, Type } from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { AlertBanner } from '../components/common/AlertBanner.jsx';

const STANDARDS = [
  {
    title: 'Year Highlights - JAN 2026 - DEC 2026',
    icon: Type,
    rules: [
      'Strictly 50 to 70 words (enforced with live word counter).',
      'Submissions outside the 50–70 word range are blocked.',
    ],
  },
  {
    title: 'Photographs & Captions',
    icon: Camera,
    rules: [
      'Event and achievement photographs belong directly to their respective Event or Achievement card.',
      'Accepted formats: JPG, JPEG, PNG (1–10 MB per image).',
      'Minimum resolution: 2000 × 1500 pixels (or equivalent portrait 1500 × 2000).',
      'Achievement photographs require 20 to 40 word captions with live word count.',
      'Screenshots require explicit review warning and cannot replace originals silently.',
    ],
  },
  {
    title: 'Related Documents',
    icon: FileText,
    rules: [
      'Documents are attached directly within their respective Event or Achievement card.',
      'Accepted formats: .docx (up to 10 MB), .pdf (up to 10 MB), .xlsx / .xls (up to 15 MB).',
    ],
  },
  {
    title: 'Charts and Graphs (Optional)',
    icon: FileSpreadsheet,
    rules: [
      'Optional Bar Chart, Line Graph, or Pie / Doughnut Chart metadata and Excel source files (.xlsx / .xls).',
      'Optional charts never block event, achievement, or final submission.',
    ],
  },
];

export function GuidelinesPage() {
  return (
    <div className="space-y-6">
      <Card
        title="Newsletter 2026 Content & Quality Standards"
        subtitle="Automated validation rules applied before any submission is accepted for editorial review."
        action={
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-tce-primary hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Overview</span>
          </Link>
        }
      >
        <AlertBanner variant="info" title="Print Quality & DPI Advisory">
          Digital image metadata (such as a 300 DPI tag) helps verify intended print dimensions,
          but DPI metadata alone cannot guarantee physical print sharpness. Always upload
          uncompressed original camera photographs rather than messaging-app forwards or screenshots.
        </AlertBanner>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        {STANDARDS.map(({ title, icon: Icon, rules }) => (
          <Card key={title}>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-tce-primary/10 text-tce-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-tce-primary">{title}</h3>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-slate-700">
              {rules.map((rule) => (
                <li key={rule} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-tce-secondary" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}

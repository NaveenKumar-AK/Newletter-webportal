import React from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../components/common/Card.jsx';

export function NotFoundPage() {
  return (
    <Card title="Page Not Found" subtitle="The requested portal route does not exist.">
      <p className="text-sm text-slate-600">
        Please check the URL or return to the Portal Overview.
      </p>
      <div className="mt-4">
        <Link
          to="/"
          className="inline-flex items-center rounded-lg bg-tce-primary px-4 py-2 text-sm font-medium text-white hover:bg-tce-primary/90"
        >
          Return to Overview
        </Link>
      </div>
    </Card>
  );
}

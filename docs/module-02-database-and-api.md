# Module 02: Database Schema & Backend API Foundation

## Database Schema Summary

1. **`User` (`users` collection)** — [User.js](file:///c:/Users/HP%20VICTUS/Desktop/projects/Newsletter-tce/server/models/User.js)
   - Fields: `departmentUnitName`, `designatedCategory` (18 TCE categories), `inChargeName`, `designation`, `officialEmail` (unique lowercase index), `passwordHash` (`select: false`), `role` (`USER` | `ADMIN`, `immutable: true`), `accountStatus` (`ACTIVE` | `SUSPENDED` | `PENDING`), `createdAt`, `updatedAt`.
   - Indexes: `{ officialEmail: 1 }` (unique), `{ designatedCategory: 1, role: 1 }`, `{ role: 1 }`, `{ accountStatus: 1 }`.

2. **`Submission` (`submissions` collection)** — [Submission.js](file:///c:/Users/HP%20VICTUS/Desktop/projects/Newsletter-tce/server/models/Submission.js)
   - Fields: `userId` (ref `User`), `departmentUnit`, `designatedCategory`, `reportingYear` (default `2026`), `yearAtAGlance` (50–70 words enforced when status !== `DRAFT`), embedded `events[]`, `achievements[]`, `photographs[]`, embedded `wordDocument`, embedded `supportingData` (requires `reportingPeriod`, `units`, `verifiedSource`), `verificationStatus`, `submissionStatus`, `adminRemarks`, `submittedAt`, `reviewedAt`, `reviewedBy` (ref `User`), `createdAt`, `updatedAt`.
   - Indexes: `{ userId: 1, createdAt: -1 }`, `{ submissionStatus: 1, reportingYear: 1 }`, `{ designatedCategory: 1, submissionStatus: 1 }`.

3. **`Event` (embedded in `Submission.events`)** — [Event.js](file:///c:/Users/HP%20VICTUS/Desktop/projects/Newsletter-tce/server/models/Event.js)
   - Fields: `date`, `title`, `venue`, `organisingInstitution`, `keyPersons`, `designations`, `participantsBeneficiaries`, `outcome`.

4. **`Achievement` (embedded in `Submission.achievements`)** — [Achievement.js](file:///c:/Users/HP%20VICTUS/Desktop/projects/Newsletter-tce/server/models/Achievement.js)
   - Fields: `achievementTitle`, `date`, `recipientName`, `designation`, `awardingInstitution`, `rankPrize`, `place`, `description`.

5. **`Photograph` (embedded in `Submission.photographs`)** — [Photograph.js](file:///c:/Users/HP%20VICTUS/Desktop/projects/Newsletter-tce/server/models/Photograph.js)
   - Fields: `date`, `title`, `venue`, `namesAndDesignations`, `significance`, `caption` (20–40 words), `originalFileUrl`, `publicId`, `fileSize` (1–10 MB), `mimeType` (`image/jpeg`, `image/png`), `width`, `height` (min 2000×1500 or 1500×2000), `dpiMetadata`, `additionalOriginalFiles` (max 1 additional = max 2 originals per entry), `isScreenshotWarning`, `reviewWarningNote`.

6. **`ReviewLog` (`reviewlogs` collection)** — [ReviewLog.js](file:///c:/Users/HP%20VICTUS/Desktop/projects/Newsletter-tce/server/models/ReviewLog.js)
   - Fields: `submissionId` (ref `Submission`), `adminId` (ref `User`), `previousStatus`, `newStatus`, `remarks` (required for `CHANGES_REQUESTED` / `REJECTED`), `timestamp`.
   - Immutable audit trail: Mongoose pre-hooks reject `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, and `findOneAndDelete`.

## Submission Status Workflow

- `DRAFT` → `SUBMITTED` (`USER` owner)
- `SUBMITTED` → `UNDER_REVIEW` | `CHANGES_REQUESTED` | `APPROVED` | `REJECTED` (`ADMIN`)
- `UNDER_REVIEW` → `CHANGES_REQUESTED` | `APPROVED` | `REJECTED` (`ADMIN`)
- `CHANGES_REQUESTED` → `SUBMITTED` (`USER` owner)
- `APPROVED`, `REJECTED` → Terminal states

## API Endpoints

- `/api/health`: `GET /`, `GET /categories`
- `/api/auth`: `POST /register`, `POST /login`, `POST /logout`, `GET /me`
- `/api/users`: `GET /profile`, `PATCH /profile`
- `/api/submissions`: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `POST /:id/submit`, `DELETE /:id`
- `/api/events`: `POST /:submissionId`, `PATCH /:submissionId/:itemId`, `DELETE /:submissionId/:itemId`
- `/api/achievements`: `POST /:submissionId`, `PATCH /:submissionId/:itemId`, `DELETE /:submissionId/:itemId`
- `/api/photographs`: `POST /:submissionId`, `PATCH /:submissionId/:itemId`, `DELETE /:submissionId/:itemId`
- `/api/documents`: `GET /:submissionId`, `PUT /:submissionId/supporting-data`
- `/api/admin` (`ADMIN` only): `GET /submissions`, `GET /submissions/:id`, `PATCH /submissions/:id/review`, `GET /submissions/:id/logs`, `GET /users`, `PATCH /users/:id/status`
- `/api/reports` (`ADMIN` only): `GET /summary`, `GET /by-category`

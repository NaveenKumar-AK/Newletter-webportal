import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { ACCOUNT_STATUSES, ROLES } from '../constants/submissionStatus.js';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../utils/passwordPolicy.js';

/**
 * Authorized backend-only CLI script to provision an ADMIN account.
 * Usage:
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... ADMIN_NAME=... node scripts/seedAdmin.js
 */
async function seedAdmin() {
  const officialEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const inChargeName = process.env.ADMIN_NAME?.trim() || 'Editorial Administrator';
  const designation = process.env.ADMIN_DESIGNATION?.trim() || 'Chief Newsletter Editor';
  const departmentUnitName = process.env.ADMIN_DEPARTMENT?.trim() || 'Editorial Office';
  const designatedCategory = process.env.ADMIN_CATEGORY?.trim() || DESIGNATED_PERSONS[0];

  if (!officialEmail || !isStrongPassword(password)) {
    console.error(
      `Missing or weak credentials. Set ADMIN_EMAIL and ADMIN_PASSWORD (${PASSWORD_POLICY_MESSAGE}).`,
    );
    process.exit(1);
  }

  if (!DESIGNATED_PERSONS.includes(designatedCategory)) {
    console.error(`ADMIN_CATEGORY must be one of: ${DESIGNATED_PERSONS.join(', ')}`);
    process.exit(1);
  }

  try {
    await connectDatabase();
    const existing = await User.findOne({ officialEmail });

    if (existing) {
      if (process.env.ADMIN_UPDATE_PASSWORD === 'true') {
        existing.passwordHash = await bcrypt.hash(password, 12);
        existing.accountStatus = ACCOUNT_STATUSES.ACTIVE;
        await existing.save();
        console.log(`ADMIN password updated for ${officialEmail}`);
        return;
      }
      console.log(`Account for ${officialEmail} already exists (role: ${existing.role}).`);
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const admin = await User.create({
      departmentUnitName,
      designatedCategory,
      inChargeName,
      designation,
      officialEmail,
      passwordHash,
      role: ROLES.ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });

    console.log(`ADMIN account provisioned successfully for ${admin.officialEmail}`);
  } finally {
    await disconnectDatabase();
  }
}

seedAdmin().catch((err) => {
  console.error('Failed to provision ADMIN account:', err.message);
  process.exit(1);
});

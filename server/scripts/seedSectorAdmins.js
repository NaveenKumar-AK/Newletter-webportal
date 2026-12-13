import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { ACCOUNT_STATUSES, ROLES } from '../constants/submissionStatus.js';
import { User } from '../models/User.js';
import { isStrongPassword } from '../utils/passwordPolicy.js';

function readAccounts() {
  if (!env.SECTOR_ADMIN_ACCOUNTS_JSON) {
    throw new Error('Set SECTOR_ADMIN_ACCOUNTS_JSON in the server environment to provision sector accounts.');
  }

  let accounts;
  try {
    accounts = JSON.parse(env.SECTOR_ADMIN_ACCOUNTS_JSON);
  } catch {
    throw new Error('SECTOR_ADMIN_ACCOUNTS_JSON must contain valid JSON.');
  }

  if (!Array.isArray(accounts) || accounts.length !== DESIGNATED_PERSONS.length) {
    throw new Error(`Exactly ${DESIGNATED_PERSONS.length} sector administrator accounts are required.`);
  }

  const categories = new Set();
  const emails = new Set();
  for (const account of accounts) {
    const category = String(account?.designatedCategory || '').trim();
    const officialEmail = String(account?.officialEmail || '').trim().toLowerCase();
    if (!DESIGNATED_PERSONS.includes(category) || categories.has(category)) {
      throw new Error('Each official designated category must appear exactly once.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail) || emails.has(officialEmail)) {
      throw new Error('Sector administrator email addresses must be valid and unique.');
    }
    if (!isStrongPassword(account.password)) {
      throw new Error('Every sector administrator password must meet the project password policy.');
    }
    categories.add(category);
    emails.add(officialEmail);
  }
  if (categories.size !== DESIGNATED_PERSONS.length) {
    throw new Error('A sector administrator is required for every designated category.');
  }
  return accounts;
}

async function seedSectorAdmins() {
  const accounts = readAccounts();
  try {
    await connectDatabase();
    for (const account of accounts) {
      const officialEmail = account.officialEmail.trim().toLowerCase();
      const existingForSector = await User.findOne({
        role: ROLES.SECTOR_ADMIN,
        designatedCategory: account.designatedCategory,
      });
      if (existingForSector) {
        if (existingForSector.officialEmail !== officialEmail) {
          throw new Error(`A different sector administrator is already provisioned for ${account.designatedCategory}.`);
        }
        existingForSector.passwordHash = await bcrypt.hash(account.password, 12);
        existingForSector.accountStatus = ACCOUNT_STATUSES.ACTIVE;
        await existingForSector.save();
        continue;
      }

      if (await User.exists({ officialEmail })) {
        throw new Error(`The configured email for ${account.designatedCategory} is already in use.`);
      }

      await User.create({
        departmentUnitName: account.departmentUnitName?.trim() || account.designatedCategory,
        designatedCategory: account.designatedCategory,
        inChargeName: account.inChargeName?.trim() || `${account.designatedCategory} Administrator`,
        designation: account.designation?.trim() || 'Sector Administrator',
        officialEmail,
        passwordHash: await bcrypt.hash(account.password, 12),
        role: ROLES.SECTOR_ADMIN,
        accountStatus: ACCOUNT_STATUSES.ACTIVE,
      });
    }
    const sectorAdminCount = await User.countDocuments({ role: ROLES.SECTOR_ADMIN });
    if (sectorAdminCount !== DESIGNATED_PERSONS.length) {
      throw new Error(`Expected exactly ${DESIGNATED_PERSONS.length} sector administrators; found ${sectorAdminCount}.`);
    }
    console.log(`Provisioned all ${DESIGNATED_PERSONS.length} sector administrator accounts.`);
  } finally {
    await disconnectDatabase();
  }
}

seedSectorAdmins().catch((error) => {
  console.error('Failed to provision sector administrator accounts:', error.message);
  process.exitCode = 1;
});

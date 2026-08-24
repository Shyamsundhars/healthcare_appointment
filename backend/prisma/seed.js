/* eslint-disable no-console */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL || 'admin@clinic.test';
  const password = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';
  const name = process.env.SEED_ADMIN_NAME || 'Clinic Admin';

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin account already exists: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, Number(process.env.BCRYPT_SALT_ROUNDS) || 10);
  await prisma.user.create({
    data: { email, name, passwordHash, role: 'ADMIN' },
  });

  console.log('----------------------------------------------------');
  console.log('Seed complete. Admin login:');
  console.log(`  email:    ${email}`);
  console.log(`  password: ${password}`);
  console.log('Log in, then use the Admin portal to create doctor profiles.');
  console.log('----------------------------------------------------');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

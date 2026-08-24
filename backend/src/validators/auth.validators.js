const { z } = require('zod');

const registerPatientSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  phone: z.string().min(6).max(20).optional(),
  dob: z.string().datetime().optional().or(z.string().optional()),
  gender: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

module.exports = { registerPatientSchema, loginSchema };

const { z } = require('zod');

const workingHourSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:mm 24h format'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:mm 24h format'),
});

const createDoctorSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8),
  phone: z.string().optional(),
  specialization: z.string().min(2).max(100),
  bio: z.string().max(2000).optional(),
  consultationFee: z.number().int().nonnegative().optional(),
  slotDurationMins: z.number().int().min(5).max(120).default(15),
  workingHours: z.array(workingHourSchema).min(1, 'At least one working-hours block is required'),
});

const updateDoctorSchema = z.object({
  specialization: z.string().min(2).max(100).optional(),
  bio: z.string().max(2000).optional(),
  consultationFee: z.number().int().nonnegative().optional(),
  slotDurationMins: z.number().int().min(5).max(120).optional(),
  isActive: z.boolean().optional(),
  workingHours: z.array(workingHourSchema).optional(),
});

const createLeaveSchema = z.object({
  date: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date'),
  reason: z.string().max(500).optional(),
});

module.exports = { createDoctorSchema, updateDoctorSchema, createLeaveSchema, workingHourSchema };

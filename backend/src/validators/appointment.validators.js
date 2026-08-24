const { z } = require('zod');

const holdSlotSchema = z.object({
  doctorId: z.string().uuid(),
  slotStart: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid slotStart datetime'),
});

const submitSymptomsSchema = z.object({
  symptomsText: z.string().min(3, 'Please describe your symptoms').max(4000),
});

const cancelAppointmentSchema = z.object({
  reason: z.string().max(500).optional(),
});

const rescheduleAppointmentSchema = z.object({
  newSlotStart: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid newSlotStart datetime'),
});

const prescriptionItemSchema = z.object({
  medicine: z.string().min(1),
  dosage: z.string().min(1),
  frequency: z.string().min(1), // e.g. "Twice daily", "Once at night"
  durationDays: z.number().int().min(1).max(365),
});

const visitNoteSchema = z.object({
  doctorNotes: z.string().min(3).max(6000),
  prescription: z.array(prescriptionItemSchema).default([]),
});

module.exports = {
  holdSlotSchema,
  submitSymptomsSchema,
  cancelAppointmentSchema,
  rescheduleAppointmentSchema,
  visitNoteSchema,
};

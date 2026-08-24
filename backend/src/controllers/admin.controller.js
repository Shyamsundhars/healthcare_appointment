const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const env = require('../config/env');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const leaveService = require('../services/leaveService');

const createDoctor = asyncHandler(async (req, res) => {
  const { name, email, password, phone, specialization, bio, consultationFee, slotDurationMins, workingHours } = req.body;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw ApiError.conflict('An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      phone,
      passwordHash,
      role: 'DOCTOR',
      doctorProfile: {
        create: {
          specialization,
          bio,
          consultationFee,
          slotDurationMins,
          workingHours: { create: workingHours },
        },
      },
    },
    include: { doctorProfile: { include: { workingHours: true } } },
  });

  const { passwordHash: _drop, ...safeUser } = user;
  res.status(201).json({ user: safeUser });
});

const listDoctors = asyncHandler(async (req, res) => {
  const doctors = await prisma.doctorProfile.findMany({
    include: { user: { select: { id: true, name: true, email: true, phone: true } }, workingHours: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ doctors });
});

const getDoctor = asyncHandler(async (req, res) => {
  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: req.params.doctorId },
    include: { user: { select: { id: true, name: true, email: true, phone: true } }, workingHours: true, leaves: true },
  });
  if (!doctor) throw ApiError.notFound('Doctor not found');
  res.json({ doctor });
});

const updateDoctor = asyncHandler(async (req, res) => {
  const { workingHours, ...rest } = req.body;
  const doctor = await prisma.doctorProfile.findUnique({ where: { id: req.params.doctorId } });
  if (!doctor) throw ApiError.notFound('Doctor not found');

  const updated = await prisma.$transaction(async (tx) => {
    if (workingHours) {
      await tx.doctorWorkingHours.deleteMany({ where: { doctorId: doctor.id } });
      await tx.doctorWorkingHours.createMany({ data: workingHours.map((wh) => ({ ...wh, doctorId: doctor.id })) });
    }
    return tx.doctorProfile.update({
      where: { id: doctor.id },
      data: rest,
      include: { workingHours: true, user: { select: { id: true, name: true, email: true } } },
    });
  });

  res.json({ doctor: updated });
});

const deactivateDoctor = asyncHandler(async (req, res) => {
  const doctor = await prisma.doctorProfile.update({ where: { id: req.params.doctorId }, data: { isActive: false } });
  res.json({ doctor });
});

const createLeave = asyncHandler(async (req, res) => {
  const result = await leaveService.createLeave({
    doctorProfileId: req.params.doctorId,
    date: req.body.date,
    reason: req.body.reason,
  });
  res.status(201).json(result);
});

const listLeaves = asyncHandler(async (req, res) => {
  const leaves = await leaveService.listLeaves(req.params.doctorId);
  res.json({ leaves });
});

const removeLeave = asyncHandler(async (req, res) => {
  await leaveService.removeLeave({ doctorProfileId: req.params.doctorId, leaveId: req.params.leaveId });
  res.status(204).send();
});

module.exports = {
  createDoctor,
  listDoctors,
  getDoctor,
  updateDoctor,
  deactivateDoctor,
  createLeave,
  listLeaves,
  removeLeave,
};

/**
 * Seed all subscription plans for every user role.
 * Run on server: node scripts/seedPlans.js
 * Safe to re-run — skips plans that already exist by planName.
 */
require('dotenv').config({ path: '.env' });
require('dotenv').config({ path: '.env.production', override: true });

const mongoose = require('mongoose');

const URI = process.env.MONGODB_URI;
if (!URI) { console.error('MONGODB_URI not set'); process.exit(1); }

const PLANS = [

  /* ── PATIENT / CLIENT ──────────────────────────────────────────────────── */
  {
    planName: 'Patient Free', eligibility: 'client', isFree: true, isDefault: true, popular: false,
    regularPrice: 0, promotionalPrice: 0, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 1, maxAppointmentsPerMonth: 2, maxServices: 0, maxJobPostings: 0,
    description: 'Get started — book appointments and browse professionals at no cost.',
    features: { canViewDashboard:true, canBookAppointment:true, canBrowseProfessionals:true,
      canBrowseGymPhysio:true, canAccessEmergency:true, canLeaveFeedback:false,
      canViewMedicalRecords:false, canVideoCall:false, priorityListing:false },
  },
  {
    planName: 'Patient Basic', eligibility: 'client', isFree: false, isDefault: false, popular: false,
    regularPrice: 2500, promotionalPrice: 1999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 2, maxAppointmentsPerMonth: 10, maxServices: 0, maxJobPostings: 0,
    description: 'More appointments, video consultations, and full medical history access.',
    features: { canViewDashboard:true, canBookAppointment:true, canBrowseProfessionals:true,
      canBrowseGymPhysio:true, canAccessEmergency:true, canLeaveFeedback:true,
      canViewMedicalRecords:true, canVideoCall:true, priorityListing:false, canViewAnalytics:true },
  },
  {
    planName: 'Patient Premium', eligibility: 'client', isFree: false, isDefault: false, popular: true,
    regularPrice: 5000, promotionalPrice: 3999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 3, maxAppointmentsPerMonth: -1, maxServices: 0, maxJobPostings: 0,
    description: 'Unlimited appointments, priority listing, dedicated support and all premium features.',
    features: { canViewDashboard:true, canBookAppointment:true, canBrowseProfessionals:true,
      canBrowseGymPhysio:true, canAccessEmergency:true, canLeaveFeedback:true,
      canViewMedicalRecords:true, canVideoCall:true, priorityListing:true,
      canViewAnalytics:true, dedicatedSupport:true, featuredPlacement:true },
  },

  /* ── PROFESSIONAL ──────────────────────────────────────────────────────── */
  {
    planName: 'Professional Free', eligibility: 'professional', isFree: true, isDefault: true, popular: false,
    regularPrice: 0, promotionalPrice: 0, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 1, maxAppointmentsPerMonth: 5, maxServices: 2, maxJobPostings: 0,
    description: 'Set up your profile, offer basic services, and accept up to 5 appointments per month.',
    features: { canViewDashboard:true, canCreateService:true, canAcceptAppointments:true,
      canManageSchedule:false, canViewPatientRecords:false, canApplyForJobs:false,
      canVideoCall:false, canReceivePayments:true, priorityListing:false, canViewAnalytics:false },
  },
  {
    planName: 'Professional Basic', eligibility: 'professional', isFree: false, isDefault: false, popular: false,
    regularPrice: 5000, promotionalPrice: 3999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 2, maxAppointmentsPerMonth: -1, maxServices: 10, maxJobPostings: 0,
    description: 'Unlimited appointments, job applications, video consultations, and patient record access.',
    features: { canViewDashboard:true, canCreateService:true, canAcceptAppointments:true,
      canManageSchedule:true, canViewPatientRecords:true, canApplyForJobs:true,
      canVideoCall:true, canReceivePayments:true, priorityListing:false, canViewAnalytics:true },
  },
  {
    planName: 'Professional Premium', eligibility: 'professional', isFree: false, isDefault: false, popular: true,
    regularPrice: 10000, promotionalPrice: 7999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 3, maxAppointmentsPerMonth: -1, maxServices: -1, maxJobPostings: 0,
    description: 'Everything in Basic plus priority listing, featured placement, and dedicated support.',
    features: { canViewDashboard:true, canCreateService:true, canAcceptAppointments:true,
      canManageSchedule:true, canViewPatientRecords:true, canApplyForJobs:true,
      canVideoCall:true, canReceivePayments:true, priorityListing:true,
      canViewAnalytics:true, dedicatedSupport:true, featuredPlacement:true },
  },

  /* ── HOSPITAL ──────────────────────────────────────────────────────────── */
  {
    planName: 'Hospital Free', eligibility: 'hospital', isFree: true, isDefault: true, popular: false,
    regularPrice: 0, promotionalPrice: 0, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 1, maxAppointmentsPerMonth: 0, maxServices: 0, maxJobPostings: 1,
    description: 'Create your hospital profile and post 1 job vacancy per month at no cost.',
    features: { canViewDashboard:true, canPostVacancy:true, canViewApplications:true,
      canManageApplications:false, canViewHospitalProfile:true,
      canManageSubscription:true, canViewHospitalAnalytics:false, priorityListing:false },
  },
  {
    planName: 'Hospital Basic', eligibility: 'hospital', isFree: false, isDefault: false, popular: false,
    regularPrice: 15000, promotionalPrice: 11999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 2, maxAppointmentsPerMonth: 0, maxServices: 0, maxJobPostings: 10,
    description: 'Post up to 10 vacancies per month, manage applications, and view analytics.',
    features: { canViewDashboard:true, canPostVacancy:true, canViewApplications:true,
      canManageApplications:true, canViewHospitalProfile:true,
      canManageSubscription:true, canViewHospitalAnalytics:true,
      priorityListing:false, canViewAnalytics:true },
  },
  {
    planName: 'Hospital Premium', eligibility: 'hospital', isFree: false, isDefault: false, popular: true,
    regularPrice: 30000, promotionalPrice: 24999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 3, maxAppointmentsPerMonth: 0, maxServices: 0, maxJobPostings: -1,
    description: 'Unlimited vacancies, priority listing, featured hospital profile, and dedicated support.',
    features: { canViewDashboard:true, canPostVacancy:true, canViewApplications:true,
      canManageApplications:true, canViewHospitalProfile:true,
      canManageSubscription:true, canViewHospitalAnalytics:true,
      priorityListing:true, canViewAnalytics:true, dedicatedSupport:true, featuredPlacement:true },
  },

  /* ── AMBULANCE ─────────────────────────────────────────────────────────── */
  {
    planName: 'Ambulance Free', eligibility: 'ambulance', isFree: true, isDefault: true, popular: false,
    regularPrice: 0, promotionalPrice: 0, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 1, maxAppointmentsPerMonth: 5, maxServices: 0, maxJobPostings: 0,
    description: 'Register your service and receive up to 5 emergency bookings per month.',
    features: { canViewDashboard:true, canReceiveEmergencies:true, canManageFleet:false,
      canManageCoverage:false, canManageVehicles:true, canReceivePayments:true,
      canViewDispatchHistory:false, priorityListing:false, canViewAnalytics:false },
  },
  {
    planName: 'Ambulance Basic', eligibility: 'ambulance', isFree: false, isDefault: false, popular: false,
    regularPrice: 8000, promotionalPrice: 5999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 2, maxAppointmentsPerMonth: -1, maxServices: 0, maxJobPostings: 0,
    description: 'Unlimited emergency bookings, fleet management, coverage areas, and dispatch history.',
    features: { canViewDashboard:true, canReceiveEmergencies:true, canManageFleet:true,
      canManageCoverage:true, canManageVehicles:true, canReceivePayments:true,
      canViewDispatchHistory:true, priorityListing:false, canViewAnalytics:true },
  },
  {
    planName: 'Ambulance Premium', eligibility: 'ambulance', isFree: false, isDefault: false, popular: true,
    regularPrice: 15000, promotionalPrice: 11999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 3, maxAppointmentsPerMonth: -1, maxServices: 0, maxJobPostings: 0,
    description: 'Everything in Basic plus priority dispatch listing and dedicated support.',
    features: { canViewDashboard:true, canReceiveEmergencies:true, canManageFleet:true,
      canManageCoverage:true, canManageVehicles:true, canReceivePayments:true,
      canViewDispatchHistory:true, priorityListing:true, canViewAnalytics:true,
      dedicatedSupport:true, featuredPlacement:true },
  },

  /* ── GYM & PHYSIO ──────────────────────────────────────────────────────── */
  {
    planName: 'Gym/Physio Free', eligibility: 'gym-physio', isFree: true, isDefault: true, popular: false,
    regularPrice: 0, promotionalPrice: 0, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 1, maxAppointmentsPerMonth: 5, maxServices: 2, maxJobPostings: 0,
    description: 'List your business, create up to 2 services, and accept 5 bookings per month.',
    features: { canViewDashboard:true, canCreateService:true, canAcceptBookings:true,
      canManageSchedule:false, canViewClientRecords:false, canRecordSessions:false,
      canReceivePayments:true, canVideoCall:false, priorityListing:false, canViewAnalytics:false },
  },
  {
    planName: 'Gym/Physio Basic', eligibility: 'gym-physio', isFree: false, isDefault: false, popular: false,
    regularPrice: 6000, promotionalPrice: 4999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 2, maxAppointmentsPerMonth: -1, maxServices: -1, maxJobPostings: 0,
    description: 'Unlimited bookings and services, session recording, client records, and video sessions.',
    features: { canViewDashboard:true, canCreateService:true, canAcceptBookings:true,
      canManageSchedule:true, canViewClientRecords:true, canRecordSessions:true,
      canReceivePayments:true, canVideoCall:true, priorityListing:false, canViewAnalytics:true },
  },
  {
    planName: 'Gym/Physio Premium', eligibility: 'gym-physio', isFree: false, isDefault: false, popular: true,
    regularPrice: 12000, promotionalPrice: 9999, currency: 'NGN', billingInterval: 'monthly',
    status: 'active', sortOrder: 3, maxAppointmentsPerMonth: -1, maxServices: -1, maxJobPostings: 0,
    description: 'Everything in Basic plus priority listing, featured placement, and dedicated support.',
    features: { canViewDashboard:true, canCreateService:true, canAcceptBookings:true,
      canManageSchedule:true, canViewClientRecords:true, canRecordSessions:true,
      canReceivePayments:true, canVideoCall:true, priorityListing:true,
      canViewAnalytics:true, dedicatedSupport:true, featuredPlacement:true },
  },
];

async function run() {
  await mongoose.connect(URI);
  console.log('Connected to MongoDB');

  const Plan = require('../models/Plan');
  let created = 0, skipped = 0;

  for (const p of PLANS) {
    const exists = await Plan.findOne({ planName: p.planName });
    if (exists) {
      console.log(`  SKIP  ${p.planName}`);
      skipped++;
      continue;
    }
    await Plan.create({
      ...p,
      features: new Map(Object.entries(p.features)),
      durationMonths: p.billingInterval === 'monthly' ? 1 : p.billingInterval === 'yearly' ? 12 : 6,
    });
    console.log(`  CREATE ${p.planName} (${p.eligibility}) ₦${p.regularPrice}`);
    created++;
  }

  console.log(`\nDone. Created ${created}, skipped ${skipped}.`);
  await mongoose.disconnect();
  process.exit(0);
}

run().catch(e => { console.error(e.message); process.exit(1); });

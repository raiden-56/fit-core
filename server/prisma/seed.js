// FITCORE demo seed. Wipes the database and creates a realistic, fully-linked demo dataset.
// Every payment created here is flagged isDemo=true and provider=DEMO.
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const PASSWORD = 'Demo@1234';

// Deterministic PRNG so the demo looks the same on every machine.
let seed = 20261204;
const rand = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rand() * a.length)];
const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const DAY = 864e5;
const now = new Date();
const daysAgo = (n, h = 9, m = 0) => { const d = new Date(now); d.setDate(d.getDate() - n); d.setHours(h, m, 0, 0); return d; };
const addDays = (d, n) => new Date(d.getTime() + n * DAY);
const dateOnly = (d) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
const img = (id, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;

const IMAGES = {
  gym1: img('photo-1534438327276-14e5300c3a48'), gym2: img('photo-1544367567-0f2fcb009e0b'), gym3: img('photo-1517836357463-d25dfeac3438'), gym4: img('photo-1540497077202-7c8a3999166f'),
  hiit: img('photo-1599058917212-d750089bc07e', 800), weights: img('photo-1583454110551-21f2fa2afe61', 800), yoga: img('photo-1518611012118-696072aa579a', 800), zumba: img('photo-1571019613454-1cb2f99b2d8b', 800),
  boxing: img('photo-1549060279-7e168fcee0c2', 800), strength: img('photo-1576678927484-cc907957088c', 800), functional: img('photo-1517963879433-6ad2b056d712', 800), circuit: img('photo-1574680096145-d05b474e2155', 800),
  m1: img('photo-1507003211169-0a1dd7228f2d', 400), f1: img('photo-1494790108377-be9c29b29330', 400), m2: img('photo-1500648767791-00dcc994a43e', 400), f2: img('photo-1438761681033-6461ffad8d80', 400), m3: img('photo-1472099645785-5658abf4ff4e', 400), f3: img('photo-1534528741775-53994a69daeb', 400),
};

async function wipe() {
  const tables = await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
}

const PERMISSIONS = {
  SUPER_ADMIN: ['*'],
  GYM_ADMIN: ['gym:manage', 'members:read', 'members:write', 'trainers:read', 'trainers:write', 'classes:write', 'payments:read', 'payments:refund', 'reports:read', 'crm:write', 'equipment:write'],
  TRAINER: ['classes:write', 'members:read:assigned', 'workouts:write', 'nutrition:write', 'progress:write'],
  MEMBER: ['self:read', 'self:write', 'bookings:write', 'payments:self'],
};

async function main() {
  console.log('🧹 Wiping database…');
  await wipe();
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  // ── RBAC ──
  const allKeys = [...new Set(Object.values(PERMISSIONS).flat())];
  await prisma.permission.createMany({ data: allKeys.map((key) => ({ key })) });
  const perms = await prisma.permission.findMany();
  for (const [name, keys] of Object.entries(PERMISSIONS)) {
    const role = await prisma.role.create({ data: { name, description: name.replace('_', ' ').toLowerCase() } });
    await prisma.rolePermission.createMany({ data: perms.filter((p) => keys.includes(p.key)).map((p) => ({ roleId: role.id, permissionId: p.id })) });
  }

  // ── Platform catalogue ──
  const specNames = ['Weight Training', 'Strength Training', 'Bodybuilding', 'Weight Loss', 'Muscle Building', 'CrossFit', 'HIIT', 'Yoga', 'Pilates', 'Zumba', 'Cardio', 'Functional Training', 'Boxing', 'Martial Arts', 'Personal Training', 'Rehabilitation Fitness'];
  await prisma.trainerSpecialization.createMany({ data: specNames.map((name) => ({ name, slug: name.toLowerCase().replace(/[^a-z]+/g, '-') })) });
  const specs = Object.fromEntries((await prisma.trainerSpecialization.findMany()).map((s) => [s.name, s.id]));

  const catNames = ['Strength', 'Bodyweight', 'Cardio', 'Core', 'Mobility', 'General'];
  await prisma.exerciseCategory.createMany({ data: catNames.map((name) => ({ name, slug: name.toLowerCase() })) });
  const cats = Object.fromEntries((await prisma.exerciseCategory.findMany()).map((c) => [c.name, c.id]));

  const EX = [
    ['Barbell Back Squat', 'Strength', 'Legs', ['Glutes', 'Core'], ['Barbell', 'Squat rack'], 'INTERMEDIATE', 'Bar on upper back, feet shoulder-width. Brace, sit hips back and down until thighs are parallel, drive up through mid-foot.', 'Knees caving in; heels lifting; rounding the lower back.', 'Use safety pins; keep a neutral spine.', 'photo-1574680096145-d05b474e2155'],
    ['Barbell Bench Press', 'Strength', 'Chest', ['Triceps', 'Shoulders'], ['Barbell', 'Bench'], 'INTERMEDIATE', 'Lie on the bench, eyes under the bar. Grip slightly wider than shoulders, lower to mid-chest, press up.', 'Bouncing the bar; flaring elbows to 90°.', 'Always use a spotter or safety arms for heavy sets.', 'photo-1534368420009-621bfab424a8'],
    ['Conventional Deadlift', 'Strength', 'Back', ['Glutes', 'Hamstrings', 'Legs'], ['Barbell'], 'ADVANCED', 'Bar over mid-foot, hinge and grip, chest up, push the floor away and lock out with glutes.', 'Rounded back; jerking the bar off the floor.', 'Learn the hinge with light weight first.', 'photo-1517963879433-6ad2b056d712'],
    ['Overhead Press', 'Strength', 'Shoulders', ['Triceps', 'Core'], ['Barbell'], 'INTERMEDIATE', 'Bar at collarbone, squeeze glutes, press overhead and move head through at lockout.', 'Leaning back excessively.', 'Keep ribs down and core tight.', 'photo-1541534741688-6078c6bfb5c5'],
    ['Pull-Up', 'Bodyweight', 'Back', ['Biceps'], ['Pull-up bar'], 'INTERMEDIATE', 'Hang with an overhand grip, pull chest toward the bar, lower under control.', 'Kipping; half reps.', 'Use bands for assistance when starting out.', 'photo-1598971639058-fab3c3109a00'],
    ['Bent-Over Barbell Row', 'Strength', 'Back', ['Biceps', 'Core'], ['Barbell'], 'INTERMEDIATE', 'Hinge to ~45°, pull the bar to your lower ribs, squeeze shoulder blades.', 'Using momentum; standing too upright.', 'Keep a neutral spine.', 'photo-1581009146145-b5ef050c2e1e'],
    ['Romanian Deadlift', 'Strength', 'Legs', ['Glutes', 'Back'], ['Barbell', 'Dumbbells'], 'BEGINNER', 'Soft knees, push hips back sliding the bar down the thighs until you feel a hamstring stretch, return.', 'Squatting the movement; rounding.', 'Stop when your back starts to round.', 'photo-1584466977773-e625c37cdd50'],
    ['Walking Lunges', 'Bodyweight', 'Legs', ['Glutes'], ['Dumbbells'], 'BEGINNER', 'Step forward, lower back knee toward the floor, push through the front heel into the next step.', 'Front knee collapsing inward.', 'Keep the torso upright.', 'photo-1434682881908-b43d0467b798'],
    ['Push-Up', 'Bodyweight', 'Chest', ['Triceps', 'Shoulders', 'Core'], [], 'BEGINNER', 'Hands under shoulders, body in a straight line, lower chest to the floor and press back up.', 'Sagging hips; flared elbows.', 'Elevate hands on a bench to make it easier.', 'photo-1571019614242-c5c5dee9f50b'],
    ['Plank', 'Core', 'Core', ['Shoulders'], ['Mat'], 'BEGINNER', 'Forearms under shoulders, squeeze glutes and hold a straight line from head to heels.', 'Hips too high or too low.', 'Breathe steadily; stop if the lower back aches.', 'photo-1566241142559-40e1dab266c6'],
    ['Kettlebell Swing', 'Cardio', 'Glutes', ['Back', 'Core', 'Full Body'], ['Kettlebell'], 'INTERMEDIATE', 'Hinge and hike the bell back, snap hips forward to float it to chest height.', 'Squatting instead of hinging; lifting with the arms.', 'Start light and master the hinge.', 'photo-1517963879433-6ad2b056d712'],
    ['Burpees', 'Cardio', 'Full Body', ['Chest', 'Legs', 'Cardio'], [], 'INTERMEDIATE', 'Squat, kick feet back to a plank, push-up, jump feet in and explode up.', 'Sagging in the plank.', 'Step back instead of jumping to reduce impact.', 'photo-1599058917212-d750089bc07e'],
    ['Dumbbell Bicep Curl', 'Strength', 'Biceps', [], ['Dumbbells'], 'BEGINNER', 'Elbows by your sides, curl the dumbbells up, lower slowly.', 'Swinging the torso.', 'Use a controlled tempo.', 'photo-1581009137042-c552e485697a'],
    ['Tricep Rope Pushdown', 'Strength', 'Triceps', [], ['Cable machine'], 'BEGINNER', 'Elbows pinned, push the rope down and split it at the bottom.', 'Elbows drifting forward.', 'Keep shoulders down.', 'photo-1530822847156-5df684ec5ee1'],
    ['Treadmill Intervals', 'Cardio', 'Cardio', ['Legs'], ['Treadmill'], 'BEGINNER', 'Alternate 1 minute fast run with 1–2 minutes walking for 15–20 minutes.', 'Holding the rails.', 'Warm up for 5 minutes first.', 'photo-1538805060514-97d9cc17730c'],
  ];
  for (const [name, cat, target, secondary, equipment, difficulty, instructions, mistakes, safety, image] of EX) {
    await prisma.exercise.create({ data: { name, categoryId: cats[cat], targetMuscle: target, secondaryMuscles: secondary, equipment, difficulty, instructions, commonMistakes: mistakes, safetyTips: safety, imageUrl: img(image, 600) } });
  }
  const exercises = Object.fromEntries((await prisma.exercise.findMany()).map((e) => [e.name, e]));

  await prisma.achievement.createMany({ data: [
    { key: 'FIRST_CHECKIN', name: 'First Step', description: 'Checked in for the first time', icon: 'footprints', points: 25 },
    { key: 'FIRST_WORKOUT', name: 'Getting Started', description: 'Completed your first workout exercise', icon: 'dumbbell', points: 25 },
    { key: 'STREAK_7', name: 'On Fire', description: 'Kept a 7-day activity streak', icon: 'flame', points: 100 },
    { key: 'STREAK_30', name: 'Unstoppable', description: 'Kept a 30-day activity streak', icon: 'zap', points: 300 },
    { key: 'CHECKINS_25', name: 'Regular', description: '25 gym check-ins', icon: 'calendar-check', points: 150 },
    { key: 'CLASS_REGULAR', name: 'Class Hero', description: 'Attended 10 group classes', icon: 'users', points: 150 },
    { key: 'POINTS_1000', name: 'Elite', description: 'Earned 1,000 points', icon: 'crown', points: 200 },
  ] });
  const achievements = Object.fromEntries((await prisma.achievement.findMany()).map((a) => [a.key, a.id]));

  await prisma.notificationTemplate.createMany({ data: [
    { key: 'WELCOME_MEMBER', channel: 'EMAIL', subject: 'Welcome to {{gym}}, {{name}}!', body: 'Hi {{name}}, welcome to {{gym}} on FITCORE. Pick a membership plan to start booking classes.' },
    { key: 'MEMBERSHIP_EXPIRY', channel: 'WHATSAPP', subject: 'Membership expires in {{days}} days', body: 'Your {{plan}} membership at {{gym}} expires in {{days}} days. Renew in the FITCORE app to keep training.' },
    { key: 'PAYMENT_SUCCESS', channel: 'EMAIL', subject: 'Payment received', body: 'Thanks! We received your payment.' },
    { key: 'CLASS_REMINDER', channel: 'WHATSAPP', subject: 'Class reminder', body: 'Your class starts soon. See you there!' },
  ] });

  await prisma.platformSetting.createMany({ data: [
    { key: 'general', value: { platformName: 'FITCORE', supportEmail: 'support@fitcore.app', currency: 'INR', gstRate: 18 } },
    { key: 'commission', value: { percent: 2 } },
    { key: 'website', value: {
      heroTitle: 'Run your gym. Coach your clients. Own your fitness.',
      heroSubtitle: 'FITCORE connects gym owners, trainers and members in one premium platform – memberships, classes, workouts, nutrition and payments.',
      faqs: [
        { q: 'Is there a free trial for gyms?', a: 'Yes. Every approved gym gets a 14-day free trial of the Professional plan – no card required.' },
        { q: 'Which payment methods do members get?', a: 'UPI, debit and credit cards, net banking and popular wallets through Razorpay.' },
        { q: 'Can I manage multiple branches?', a: 'Professional supports up to 3 branches and Enterprise is unlimited.' },
        { q: 'Is member data private?', a: 'Each gym’s data is isolated. Gym owners only ever see their own members, and members only see their own data.' },
        { q: 'Does the AI replace trainers?', a: 'No. The AI drafts plans; a certified trainer reviews and approves them before members see them.' },
      ],
      stories: [
        { name: 'Neha K.', result: 'Lost 9 kg in 16 weeks', quote: 'Having my trainer, workouts and meal plan in one app kept me honest.', image: IMAGES.f2 },
        { name: 'Siddharth P.', result: 'Deadlift 100 → 160 kg', quote: 'The progress charts made every PR feel real.', image: IMAGES.m3 },
        { name: 'Meera J.', result: '120-day streak', quote: 'Streaks and challenges turned the gym into a habit.', image: IMAGES.f3 },
      ],
    } },
  ] });

  // ── SaaS plans ──
  const P = (o) => prisma.subscriptionPlan.create({ data: o });
  const trialPlan = await P({ code: 'TRIAL', name: 'Free Trial', description: 'Full Professional features for 14 days', monthlyPrice: 0, yearlyPrice: 0, trialDays: 14, maxMembers: 50, maxTrainers: 5, maxBranches: 1, features: ['reports', 'crm', 'ai', 'equipment', 'campaigns'], sortOrder: 0 });
  const basic = await P({ code: 'BASIC', name: 'Basic', description: 'For single-location studios getting started', monthlyPrice: 149900, yearlyPrice: 1499000, maxMembers: 150, maxTrainers: 5, maxBranches: 1, features: ['reports'], sortOrder: 1 });
  const pro = await P({ code: 'PROFESSIONAL', name: 'Professional', description: 'Everything a growing gym needs', monthlyPrice: 349900, yearlyPrice: 3499000, maxMembers: 1000, maxTrainers: 25, maxBranches: 3, features: ['reports', 'crm', 'ai', 'equipment', 'campaigns'], sortOrder: 2 });
  const ent = await P({ code: 'ENTERPRISE', name: 'Enterprise', description: 'Chains and franchises with unlimited scale', monthlyPrice: 899900, yearlyPrice: 8999000, maxMembers: null, maxTrainers: null, maxBranches: null, features: ['reports', 'crm', 'ai', 'equipment', 'campaigns', 'priority-support', 'api'], sortOrder: 3 });

  // ── Users: super admin + owners ──
  const user = (data) => prisma.user.create({ data: { passwordHash, ...data } });
  const superAdmin = await user({ email: 'superadmin@fitcore.app', name: 'Aisha Verma', role: 'SUPER_ADMIN', phone: '9800000001' });
  await user({ email: 'ops@fitcore.app', name: 'Karan Malhotra', role: 'SUPER_ADMIN', phone: '9800000002' });

  const GYMS = [
    { key: 'iron', owner: ['owner@ironpulse.in', 'Rahul Sharma'], name: 'IronPulse Fitness', slug: 'ironpulse-fitness', city: 'Bengaluru', state: 'Karnataka', address: '80 Feet Road, Indiranagar', pincode: '560038', lat: 12.9719, lng: 77.6412, tagline: 'Strength. Science. Community.', cover: IMAGES.gym1, plan: pro, cycle: 'MONTHLY', months: 9, cats: ['Strength Training', 'HIIT', 'Yoga', 'Boxing', 'Zumba'], facilities: ['Free weights', 'Power racks', 'Cardio zone', 'Boxing ring', 'Yoga studio', 'Steam room', 'Locker rooms', 'Parking', 'Protein bar'], open: '05:30', close: '22:30', branches: [['Indiranagar (Main)', '80 Feet Road, Indiranagar', true], ['Koramangala', '5th Block, Koramangala', false]] },
    { key: 'zen', owner: ['owner@zenflow.in', 'Sneha Kulkarni'], name: 'Zen Flow Studio', slug: 'zen-flow-studio', city: 'Pune', state: 'Maharashtra', address: 'Lane 6, Koregaon Park', pincode: '411001', lat: 18.5362, lng: 73.8939, tagline: 'Move mindfully.', cover: IMAGES.gym2, plan: basic, cycle: 'YEARLY', months: 7, cats: ['Yoga', 'Pilates', 'Zumba'], facilities: ['Yoga hall', 'Meditation room', 'Showers', 'Herbal tea bar'], open: '06:00', close: '21:00', branches: [['Koregaon Park', 'Lane 6, Koregaon Park', true]] },
    { key: 'beast', owner: ['owner@beastmode.in', 'Imran Qureshi'], name: 'Beast Mode Gym', slug: 'beast-mode-gym', city: 'Mumbai', state: 'Maharashtra', address: 'Linking Road, Bandra West', pincode: '400050', lat: 19.0596, lng: 72.8295, tagline: 'No excuses. Just results.', cover: IMAGES.gym3, plan: trialPlan, cycle: 'MONTHLY', months: 0, cats: ['Weight Loss', 'Functional Training', 'CrossFit'], facilities: ['Turf zone', 'Sled track', 'Free weights', 'Cardio zone', 'Lockers'], open: '05:00', close: '23:00', branches: [['Bandra West', 'Linking Road, Bandra West', true]] },
  ];

  const gyms = {};
  for (const g of GYMS) {
    const owner = await user({ email: g.owner[0], name: g.owner[1], role: 'GYM_ADMIN', phone: `98${int(10000000, 99999999)}` });
    const created = await prisma.gym.create({
      data: {
        ownerId: owner.id, name: g.name, slug: g.slug, tagline: g.tagline, city: g.city, state: g.state, address: g.address, pincode: g.pincode, latitude: g.lat, longitude: g.lng,
        description: `${g.name} is one of ${g.city}'s favourite training spaces. Certified coaches, modern equipment and a community that shows up – whether you're starting out or chasing a new PR.`,
        coverUrl: g.cover, logoUrl: null, email: `hello@${g.slug.replace(/-/g, '')}.in`, phone: `080${int(10000000, 99999999)}`,
        openingTime: g.open, closingTime: g.close, facilities: g.facilities, categories: g.cats, photos: [g.cover, IMAGES.weights, IMAGES.hiit, IMAGES.yoga],
        socialLinks: { instagram: `https://instagram.com/${g.slug}`, website: `https://${g.slug}.in` }, status: 'APPROVED', gstNumber: `29ABCDE${int(1000, 9999)}F1Z5`,
        createdAt: daysAgo(g.months * 30 + 20),
        branches: { create: g.branches.map(([name, address, isMain]) => ({ name, address, city: g.city, isMain })) },
      },
      include: { branches: true },
    });
    await prisma.user.update({ where: { id: owner.id }, data: { gymId: created.id, createdAt: daysAgo(g.months * 30 + 21) } });
    gyms[g.key] = { ...created, owner, conf: g };

    // SaaS history: one paid month per month of tenure (demo), or a running trial.
    if (g.plan.code === 'TRIAL') {
      await prisma.gymSubscription.create({ data: { gymId: created.id, planId: trialPlan.id, status: 'TRIALING', startDate: daysAgo(9), endDate: addDays(daysAgo(9), 14) } });
    } else {
      const start = daysAgo(g.months * 30);
      const sub = await prisma.gymSubscription.create({ data: { gymId: created.id, planId: g.plan.id, billingCycle: g.cycle, status: 'ACTIVE', startDate: start, endDate: g.cycle === 'YEARLY' ? addDays(start, 365) : addDays(now, 30 - (g.months * 30) % 30 || 18) } });
      const periods = g.cycle === 'YEARLY' ? 1 : g.months;
      for (let i = 0; i < periods; i++) {
        const paidAt = addDays(start, i * 30);
        const amount = g.cycle === 'YEARLY' ? g.plan.yearlyPrice : g.plan.monthlyPrice;
        const pay = await prisma.payment.create({ data: { kind: 'SAAS', purpose: 'SAAS_SUBSCRIPTION', gymId: created.id, userId: owner.id, gymSubscriptionId: sub.id, amount, status: 'PAID', provider: 'DEMO', isDemo: true, method: pick(['upi', 'card', 'netbanking']), razorpayOrderId: `demo_order_saas_${g.key}_${i}`, razorpayPaymentId: `demo_pay_saas_${g.key}_${i}`, description: `FITCORE ${g.plan.name} (${g.cycle.toLowerCase()})`, paidAt, createdAt: paidAt, meta: { planId: g.plan.id, billingCycle: g.cycle } } });
        const sub0 = Math.round(amount / 1.18);
        await prisma.invoice.create({ data: { number: `FC-SAAS-${paidAt.toISOString().slice(0, 7).replace('-', '')}-${g.key.toUpperCase()}${i + 1}`, kind: 'SAAS', paymentId: pay.id, gymId: created.id, billTo: { name: g.name, email: owner.email, address: g.address }, items: [{ description: `FITCORE ${g.plan.name} plan`, amount }], subtotal: sub0, tax: amount - sub0, total: amount, issuedAt: paidAt } });
      }
    }
  }
  // A 4th gym waiting for super-admin approval (Workflow 1 demo).
  const pendingOwner = await user({ email: 'owner@urbanathletics.in', name: 'Deepa Nair', role: 'GYM_ADMIN', phone: '9876501234' });
  const pendingGym = await prisma.gym.create({ data: { ownerId: pendingOwner.id, name: 'Urban Athletics', slug: 'urban-athletics', city: 'Hyderabad', state: 'Telangana', address: 'Road No. 36, Jubilee Hills', phone: '04023456789', email: 'hello@urbanathletics.in', tagline: 'Train like an athlete.', description: 'Performance training facility with turf, sprint track and recovery lounge.', coverUrl: IMAGES.gym4, facilities: ['Turf', 'Sprint track', 'Recovery lounge'], categories: ['CrossFit', 'Functional Training'], openingTime: '05:30', closingTime: '22:00', status: 'PENDING', branches: { create: { name: 'Jubilee Hills', city: 'Hyderabad', isMain: true } } } });
  await prisma.user.update({ where: { id: pendingOwner.id }, data: { gymId: pendingGym.id } });

  // ── Trainers ──
  const TRAINERS = [
    { gym: 'iron', email: 'trainer@ironpulse.in', name: 'Arjun Mehta', avatar: IMAGES.m1, headline: 'Strength & physique coach', exp: 8, fee: 150000, salary: 4500000, comm: 30, specs: ['Strength Training', 'Bodybuilding', 'Muscle Building', 'Weight Training', 'Personal Training'], certs: ['NSCA-CSCS', 'ACE Certified Personal Trainer'], langs: ['English', 'Hindi', 'Kannada'], avail: [[1, '06:00', '12:00'], [2, '06:00', '12:00'], [3, '06:00', '12:00'], [4, '06:00', '12:00'], [5, '06:00', '12:00'], [6, '07:00', '11:00'], [1, '16:00', '20:00'], [3, '16:00', '20:00']] },
    { gym: 'iron', email: 'kavya@ironpulse.in', name: 'Kavya Iyer', avatar: IMAGES.f1, headline: 'Yoga, Pilates & mobility', exp: 6, fee: 120000, salary: 3800000, comm: 25, specs: ['Yoga', 'Pilates', 'Zumba', 'Rehabilitation Fitness'], certs: ['RYT-500 Yoga Alliance', 'Mat Pilates Level 2'], langs: ['English', 'Tamil', 'Hindi'], avail: [[0, '07:00', '11:00'], [1, '09:00', '13:00'], [2, '09:00', '13:00'], [3, '09:00', '13:00'], [4, '09:00', '13:00'], [5, '09:00', '13:00']] },
    { gym: 'iron', email: 'rohan@ironpulse.in', name: 'Rohan Das', avatar: IMAGES.m2, headline: 'HIIT, CrossFit & boxing', exp: 5, fee: 130000, salary: 3500000, comm: 30, specs: ['HIIT', 'CrossFit', 'Boxing', 'Cardio', 'Martial Arts'], certs: ['CrossFit Level 2', 'AIBA Coach Level 1'], langs: ['English', 'Bengali', 'Hindi'], avail: [[1, '07:00', '11:00'], [2, '07:00', '11:00'], [4, '07:00', '11:00'], [5, '15:00', '19:00'], [6, '08:00', '12:00']] },
    { gym: 'zen', email: 'ananya@zenflow.in', name: 'Ananya Rao', avatar: IMAGES.f2, headline: 'Vinyasa yoga & dance fitness', exp: 7, fee: 100000, salary: 3200000, comm: 20, specs: ['Yoga', 'Zumba', 'Pilates', 'Cardio'], certs: ['RYT-200', 'Zumba Instructor (ZIN)'], langs: ['English', 'Marathi', 'Hindi'], avail: [[1, '08:00', '12:00'], [2, '08:00', '12:00'], [3, '08:00', '12:00'], [4, '08:00', '12:00'], [5, '08:00', '12:00']] },
    { gym: 'beast', email: 'vikram@beastmode.in', name: 'Vikram Singh', avatar: IMAGES.m3, headline: 'Fat-loss & functional fitness', exp: 10, fee: 180000, salary: 5000000, comm: 35, specs: ['Weight Loss', 'Functional Training', 'CrossFit', 'Personal Training'], certs: ['ACSM-CPT', 'Precision Nutrition L1'], langs: ['English', 'Hindi', 'Punjabi'], avail: [[1, '09:00', '13:00'], [2, '09:00', '13:00'], [3, '09:00', '13:00'], [4, '09:00', '13:00'], [5, '09:00', '13:00'], [6, '09:00', '12:00']] },
  ];
  const trainers = {};
  for (const t of TRAINERS) {
    const g = gyms[t.gym];
    const u = await user({ email: t.email, name: t.name, role: 'TRAINER', gymId: g.id, avatarUrl: t.avatar, phone: `97${int(10000000, 99999999)}`, createdAt: daysAgo(g.conf.months * 30 + 5) });
    trainers[t.email] = await prisma.trainerProfile.create({
      data: {
        userId: u.id, gymId: g.id, branchId: g.branches.find((b) => b.isMain).id, headline: t.headline, experienceYears: t.exp, sessionFee: t.fee, monthlySalary: t.salary, commissionPct: t.comm,
        bio: `${t.name.split(' ')[0]} has ${t.exp} years of coaching experience and has helped hundreds of members build sustainable habits. Sessions are structured, measurable and fun.`,
        certifications: t.certs, languages: t.langs, status: 'ACTIVE', socialLinks: { instagram: `https://instagram.com/${t.name.toLowerCase().replace(' ', '.')}` },
        specializations: { connect: t.specs.map((s) => ({ id: specs[s] })) },
        availability: { create: t.avail.map(([dayOfWeek, startTime, endTime]) => ({ dayOfWeek, startTime, endTime })) },
      },
      include: { user: true },
    });
  }
  const T = (e) => trainers[e];

  // ── Membership plans & coupons ──
  const plans = {};
  const planDefs = {
    iron: [['Monthly Unlimited', 'MONTHLY', 30, 299900, null, false], ['Quarterly Unlimited', 'QUARTERLY', 90, 799900, null, true], ['Half-Yearly', 'HALF_YEARLY', 180, 1499900, null, false], ['Annual Elite', 'ANNUAL', 365, 2599900, null, false], ['PT Pack – 12 sessions', 'PT_PACKAGE', 60, 1599900, 12, false], ['7-Day Trial', 'TRIAL', 7, 49900, null, false]],
    zen: [['Monthly Flow', 'MONTHLY', 30, 249900, null, false], ['Quarterly Flow', 'QUARTERLY', 90, 649900, null, true], ['10-Class Pack', 'GROUP_CLASS', 60, 349900, 10, false]],
    beast: [['Monthly Beast', 'MONTHLY', 30, 349900, null, true], ['Annual Beast', 'ANNUAL', 365, 2999900, null, false], ['Trial Week', 'TRIAL', 7, 0, null, false]],
  };
  for (const [key, defs] of Object.entries(planDefs)) {
    plans[key] = [];
    for (const [name, type, durationDays, price, sessionLimit, isPopular] of defs) {
      plans[key].push(await prisma.membershipPlan.create({ data: { gymId: gyms[key].id, name, type, durationDays, price, sessionLimit, isPopular, description: sessionLimit ? `${sessionLimit} sessions, valid ${durationDays} days` : `Unlimited gym access for ${durationDays} days`, features: ['Gym floor access', 'Locker', ...(type === 'ANNUAL' || type === 'HALF_YEARLY' ? ['2 free PT sessions', 'Body composition scans'] : []), ...(isPopular ? ['All group classes'] : [])] } }));
    }
  }
  await prisma.coupon.createMany({ data: [
    { gymId: gyms.iron.id, code: 'NEWYEAR20', description: '20% off any plan', discountType: 'PERCENT', value: 20, maxUses: 100, usedCount: 12, validTo: addDays(now, 45) },
    { gymId: gyms.iron.id, code: 'FLAT500', description: '₹500 off', discountType: 'FLAT', value: 50000, maxUses: 50, usedCount: 4 },
    { gymId: gyms.zen.id, code: 'ZEN10', description: '10% off', discountType: 'PERCENT', value: 10 },
  ] });

  // ── Members ──
  const MEMBERS = [
    ['iron', 'member@ironpulse.in', 'Priya Nair', 'F', 'Lose fat and build strength', 'arjun', 'active', 72, 64, 163],
    ['iron', 'aditya.k@example.com', 'Aditya Kumar', 'M', 'Build muscle', 'arjun', 'active', 68, 75, 178],
    ['iron', 'sana.m@example.com', 'Sana Mirza', 'F', 'Improve flexibility', 'kavya', 'active', 58, 55, 160],
    ['iron', 'vivek.r@example.com', 'Vivek Reddy', 'M', 'Lose weight', 'rohan', 'active', 94, 82, 175],
    ['iron', 'isha.g@example.com', 'Isha Gupta', 'F', 'Stay active', 'kavya', 'expiring', 61, 58, 165],
    ['iron', 'karthik.s@example.com', 'Karthik Subramanian', 'M', 'Powerlifting total 500 kg', 'arjun', 'active', 82, 85, 180],
    ['iron', 'riya.p@example.com', 'Riya Patel', 'F', 'Tone up', 'rohan', 'active', 66, 60, 158],
    ['iron', 'manish.t@example.com', 'Manish Tiwari', 'M', 'General fitness', null, 'expired', 79, 74, 172],
    ['iron', 'divya.n@example.com', 'Divya Nambiar', 'F', 'Post-pregnancy fitness', 'kavya', 'frozen', 70, 62, 162],
    ['iron', 'harsh.v@example.com', 'Harsh Vardhan', 'M', 'Boxing conditioning', 'rohan', 'active', 76, 72, 177],
    ['iron', 'tanvi.s@example.com', 'Tanvi Shah', 'F', 'Lose 5 kg', 'arjun', 'expiring', 67, 62, 164],
    ['iron', 'nikhil.j@example.com', 'Nikhil Joshi', 'M', 'Get started', null, 'none', 85, 78, 176],
    ['zen', 'member@zenflow.in', 'Pooja Deshpande', 'F', 'Reduce stress, improve flexibility', 'ananya', 'active', 60, 57, 161],
    ['zen', 'amit.b@example.com', 'Amit Bhosale', 'M', 'Back pain relief through yoga', 'ananya', 'active', 81, 76, 174],
    ['zen', 'shruti.k@example.com', 'Shruti Kale', 'F', 'Dance cardio', 'ananya', 'active', 64, 60, 159],
    ['zen', 'gauri.p@example.com', 'Gauri Pawar', 'F', 'Flexibility', 'ananya', 'expired', 55, 54, 157],
    ['zen', 'rahul.d@example.com', 'Rahul Dhavale', 'M', 'Mobility', null, 'active', 73, 70, 171],
    ['beast', 'member@beastmode.in', 'Zoya Khan', 'F', 'Lose 10 kg', 'vikram', 'active', 84, 70, 166],
    ['beast', 'farhan.a@example.com', 'Farhan Ali', 'M', 'Athletic conditioning', 'vikram', 'active', 78, 76, 181],
    ['beast', 'neil.d@example.com', 'Neil D’Souza', 'M', 'Lose belly fat', 'vikram', 'active', 92, 80, 179],
  ];
  const trainerByKey = { arjun: T('trainer@ironpulse.in'), kavya: T('kavya@ironpulse.in'), rohan: T('rohan@ironpulse.in'), ananya: T('ananya@zenflow.in'), vikram: T('vikram@beastmode.in') };
  const members = [];
  const invoiceSeq = { iron: 0, zen: 0, beast: 0 };
  for (const [gk, email, name, gender, goal, tk, status, startW, targetW, height] of MEMBERS) {
    const g = gyms[gk];
    const joinedDays = status === 'none' ? 3 : int(60, Math.max(70, g.conf.months * 30 || 60));
    const u = await user({ email, name, role: 'MEMBER', gymId: g.id, phone: `9${int(100000000, 999999999)}`, createdAt: daysAgo(joinedDays), lastLoginAt: daysAgo(int(0, 5)) });
    const m = await prisma.memberProfile.create({ data: { userId: u.id, gymId: g.id, branchId: g.branches.find((b) => b.isMain).id, trainerId: tk ? trainerByKey[tk].id : null, gender, goal, heightCm: height, dateOfBirth: new Date(int(1985, 2003), int(0, 11), int(1, 28)), experienceLevel: pick(['BEGINNER', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED']), emergencyContact: `Family · 9${int(100000000, 999999999)}`, joinedAt: daysAgo(joinedDays), createdAt: daysAgo(joinedDays) } });
    members.push({ ...m, user: u, gk, status, startW, targetW, height, joinedDays });

    // Membership history + demo payments/invoices
    if (status !== 'none') {
      const unlimited = plans[gk].filter((p) => p.sessionLimit == null && p.type !== 'TRIAL');
      let cursor = daysAgo(joinedDays);
      const endTarget = { active: addDays(now, int(12, 80)), expiring: addDays(now, int(2, 6)), expired: daysAgo(int(5, 20)), frozen: addDays(now, 40) }[status];
      const segments = [];
      while (cursor < endTarget) {
        const plan = pick(unlimited);
        let end = addDays(cursor, plan.durationDays);
        if (end > endTarget || addDays(end, 25) > endTarget || end > now) end = endTarget;
        segments.push({ plan, start: cursor, end });
        cursor = end;
      }
      for (const [i, s] of segments.entries()) {
        const last = i === segments.length - 1;
        const subStatus = !last ? 'EXPIRED' : status === 'expired' ? 'EXPIRED' : status === 'frozen' ? 'FROZEN' : 'ACTIVE';
        const sub = await prisma.memberSubscription.create({ data: { gymId: g.id, memberId: m.id, planId: s.plan.id, status: subStatus, startDate: s.start, endDate: s.end, amount: s.plan.price, frozenAt: subStatus === 'FROZEN' ? daysAgo(6) : null, createdAt: s.start, reminderSentAt: status === 'expiring' && last ? daysAgo(1) : null } });
        const pay = await prisma.payment.create({ data: { kind: 'MEMBERSHIP', purpose: 'MEMBERSHIP', gymId: g.id, userId: u.id, memberSubscriptionId: sub.id, amount: s.plan.price, status: 'PAID', provider: 'DEMO', isDemo: true, method: pick(['upi', 'upi', 'card', 'netbanking', 'wallet']), razorpayOrderId: `demo_order_${sub.id}`, razorpayPaymentId: `demo_pay_${sub.id}`, description: `${s.plan.name} membership`, paidAt: s.start, createdAt: s.start } });
        invoiceSeq[gk]++;
        const sub0 = Math.round(s.plan.price / 1.18);
        await prisma.invoice.create({ data: { number: `${g.slug.replace(/-/g, '').slice(0, 6).toUpperCase()}-${s.start.toISOString().slice(0, 7).replace('-', '')}-${String(invoiceSeq[gk]).padStart(5, '0')}`, kind: 'MEMBERSHIP', paymentId: pay.id, gymId: g.id, billTo: { name, email, phone: u.phone }, items: [{ description: `${s.plan.name} membership (${s.plan.durationDays} days)`, amount: s.plan.price }], subtotal: sub0, tax: s.plan.price - sub0, total: s.plan.price, issuedAt: s.start } });
      }
    }

    // Measurements: monthly, trending from start weight toward target
    const months = Math.max(1, Math.floor(joinedDays / 30));
    for (let i = 0; i <= Math.min(months, 6); i++) {
      const frac = i / Math.max(Math.min(months, 6), 1);
      const w = +(startW + (targetW - startW) * frac * 0.7 + (rand() - 0.5)).toFixed(1);
      await prisma.fitnessMeasurement.create({ data: { memberId: m.id, date: daysAgo(Math.max(joinedDays - i * 30, 1)), weightKg: w, heightCm: height, bmi: +(w / (height / 100) ** 2).toFixed(1), bodyFatPct: +(gender === 'F' ? 30 - frac * 4 : 24 - frac * 4).toFixed(1), waistCm: +(gender === 'F' ? 82 - frac * 5 : 90 - frac * 6).toFixed(1), chestCm: gender === 'F' ? 88 : 98, armsCm: gender === 'F' ? 28 : 34, targetWeightKg: targetW } });
    }
  }
  const memberOf = (email) => members.find((m) => m.user.email === email);
  const activeMembers = members.filter((m) => ['active', 'expiring'].includes(m.status));

  // ── Classes & schedules (10 classes) ──
  const CLASSES = [
    ['iron', 'rohan', 'Morning HIIT', 'HIIT', '06:00', '07:00', [1, 3, 5], 20, 0, IMAGES.hiit, 'INTERMEDIATE', ['Mat', 'Kettlebell']],
    ['iron', 'arjun', 'Weight Training', 'Strength Training', '07:00', '08:00', [2, 4, 6], 12, 0, IMAGES.weights, 'INTERMEDIATE', ['Barbell', 'Dumbbells']],
    ['iron', 'kavya', 'Yoga', 'Yoga', '08:00', '09:00', [0, 1, 2, 3, 4, 5, 6], 18, 0, IMAGES.yoga, 'BEGINNER', ['Yoga mat']],
    ['iron', 'kavya', 'Evening Zumba', 'Zumba', '18:00', '19:00', [1, 3, 5], 25, 0, IMAGES.zumba, 'BEGINNER', []],
    ['iron', 'rohan', 'Boxing Bootcamp', 'Boxing', '19:00', '20:00', [2, 4], 14, 29900, IMAGES.boxing, 'INTERMEDIATE', ['Gloves', 'Hand wraps']],
    ['iron', 'arjun', 'Strength Fundamentals', 'Strength Training', '17:00', '18:00', [1, 3], 8, 0, IMAGES.strength, 'BEGINNER', ['Barbell']],
    ['zen', 'ananya', 'Sunrise Vinyasa', 'Yoga', '06:30', '07:30', [1, 2, 3, 4, 5, 6], 20, 0, IMAGES.yoga, 'BEGINNER', ['Yoga mat']],
    ['zen', 'ananya', 'Zumba Party', 'Zumba', '18:00', '19:00', [2, 4, 6], 30, 0, IMAGES.zumba, 'BEGINNER', []],
    ['beast', 'vikram', 'Fat Burn Circuit', 'Weight Loss', '07:00', '08:00', [1, 2, 3, 4, 5], 16, 0, IMAGES.circuit, 'INTERMEDIATE', ['Kettlebell', 'Battle ropes']],
    ['beast', 'vikram', 'Functional Fitness', 'Functional Training', '18:00', '19:00', [1, 3, 5], 12, 0, IMAGES.functional, 'ADVANCED', ['Sled', 'Medicine ball']],
  ];
  const classes = [];
  for (const [gk, tk, name, category, startTime, endTime, days, cap, fee, cover, difficulty, equipment] of CLASSES) {
    const [sh, sm] = startTime.split(':').map(Number); const [eh, em] = endTime.split(':').map(Number);
    const c = await prisma.class.create({ data: {
      gymId: gyms[gk].id, trainerId: trainerByKey[tk].id, branchId: gyms[gk].branches.find((b) => b.isMain).id, name, category, difficulty, equipment, coverUrl: cover, fee,
      description: `${name} with ${trainerByKey[tk].user.name.split(' ')[0]} – a ${(eh * 60 + em - sh * 60 - sm)}-minute ${category.toLowerCase()} session for all who want to train with energy and good form.`,
      durationMin: eh * 60 + em - sh * 60 - sm, maxParticipants: cap, startTime, endTime, recurrence: 'WEEKLY', daysOfWeek: days, location: pick(['Studio A', 'Main floor', 'Studio B']),
      instructions: 'Arrive 10 minutes early, bring water and a towel.', cancellationPolicy: 'Free cancellation up to 2 hours before class.', cancelCutoffHours: 2, requiresApproval: name === 'Strength Fundamentals',
    } });
    classes.push({ ...c, gk });
    for (let d = -35; d <= 27; d++) {
      const day = addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), d);
      if (!days.includes(day.getDay())) continue;
      const startsAt = new Date(day); startsAt.setHours(sh, sm, 0, 0);
      const endsAt = new Date(day); endsAt.setHours(eh, em, 0, 0);
      const past = endsAt < now;
      const pool = activeMembers.filter((m) => m.gk === gk && (!past || m.joinedDays > -d));
      const n = Math.min(pool.length, past ? int(Math.floor(pool.length * 0.3), Math.ceil(pool.length * 0.7)) : int(0, Math.ceil(pool.length * 0.5)));
      const chosen = [...pool].sort(() => rand() - 0.5).slice(0, Math.min(n, cap));
      const sch = await prisma.classSchedule.create({ data: { classId: c.id, gymId: c.gymId, startsAt, endsAt, capacity: cap, bookedCount: past ? 0 : chosen.length, status: past ? 'COMPLETED' : 'SCHEDULED', reminderSentAt: past ? startsAt : null } });
      for (const m of chosen) {
        const st = past ? (rand() < 0.85 ? 'ATTENDED' : 'NO_SHOW') : 'CONFIRMED';
        const b = await prisma.classBooking.create({ data: { scheduleId: sch.id, memberId: m.id, gymId: c.gymId, status: st, createdAt: new Date(Math.min(Date.now() - 3600e3, addDays(startsAt, -int(1, 4)).getTime())) } });
        if (st === 'ATTENDED') await prisma.attendance.create({ data: { gymId: c.gymId, memberId: m.id, scheduleId: sch.id, checkInAt: new Date(startsAt.getTime() - int(2, 12) * 60000), method: 'QR' } });
        if (fee > 0) {
          await prisma.payment.create({ data: { kind: 'MEMBERSHIP', purpose: 'CLASS_BOOKING', gymId: c.gymId, userId: m.userId, bookingId: b.id, amount: fee, status: 'PAID', provider: 'DEMO', isDemo: true, method: 'upi', razorpayOrderId: `demo_order_bk_${b.id}`, razorpayPaymentId: `demo_pay_bk_${b.id}`, description: `${name} class`, paidAt: b.createdAt, createdAt: b.createdAt } });
        }
      }
    }
  }

  // ── Gym-floor check-ins (last 60 days) ──
  for (const m of members.filter((x) => x.status !== 'none')) {
    const freq = m.status === 'expired' ? 0.12 : 0.5;
    let lastActive = null; let longest = 0; let run = 0; let runYesterday = 0; let activeToday = false;
    for (let d = Math.min(60, m.joinedDays); d >= 0; d--) {
      if (m.status === 'expired' && d < 20) continue;
      if (m.status === 'frozen' && d < 7) continue;
      const active = rand() < freq || (m.user.email === 'member@ironpulse.in' && d <= 11);
      if (active) {
        await prisma.attendance.create({ data: { gymId: m.gymId, memberId: m.id, checkInAt: daysAgo(d, pick([6, 7, 7, 8, 17, 18, 18, 19, 20]), int(0, 59)), checkOutAt: daysAgo(d, 21), method: pick(['QR', 'QR', 'MANUAL']) } });
        run++; longest = Math.max(longest, run); lastActive = daysAgo(d, 19);
      } else run = 0;
      if (d === 1) runYesterday = run;
      if (d === 0) activeToday = active;
    }
    // Same rule as recordActivity: a streak is still alive if the last check-in was yesterday.
    const streak = activeToday ? run : runYesterday;
    const attCount = await prisma.attendance.count({ where: { memberId: m.id } });
    const points = attCount * 10 + int(50, 400);
    await prisma.memberProfile.update({ where: { id: m.id }, data: { lastActiveDate: lastActive, currentStreak: streak, longestStreak: Math.max(longest, streak), points } });
    const earned = ['FIRST_CHECKIN', ...(attCount >= 25 ? ['CHECKINS_25'] : []), ...(longest >= 7 ? ['STREAK_7'] : []), ...(points >= 1000 ? ['POINTS_1000'] : []), 'FIRST_WORKOUT'];
    await prisma.memberAchievement.createMany({ data: earned.map((k) => ({ memberId: m.id, achievementId: achievements[k], earnedAt: daysAgo(int(1, 40)) })) });
  }

  // ── Workout programs (10) ──
  const PROGRAMS = [
    ['arjun', 'Beginner Strength Foundations', 'Strength Training', 'BEGINNER', 'WEEKLY', 8, [[1, 'Barbell Back Squat', 3, '8'], [1, 'Push-Up', 3, '10'], [1, 'Plank', 3, '30s'], [2, 'Romanian Deadlift', 3, '10'], [2, 'Bent-Over Barbell Row', 3, '10'], [2, 'Dumbbell Bicep Curl', 2, '12'], [3, 'Barbell Bench Press', 3, '8'], [3, 'Walking Lunges', 3, '12'], [3, 'Treadmill Intervals', 1, '15 min']]],
    ['arjun', 'Hypertrophy Push / Pull / Legs', 'Muscle Building', 'INTERMEDIATE', 'WEEKLY', 12, [[1, 'Barbell Bench Press', 4, '8-10'], [1, 'Overhead Press', 3, '10'], [1, 'Tricep Rope Pushdown', 3, '12'], [2, 'Pull-Up', 4, '8'], [2, 'Bent-Over Barbell Row', 4, '10'], [2, 'Dumbbell Bicep Curl', 3, '12'], [3, 'Barbell Back Squat', 4, '8-10'], [3, 'Romanian Deadlift', 3, '10'], [3, 'Walking Lunges', 3, '12']]],
    ['arjun', 'Advanced Powerbuilding', 'Strength Training', 'ADVANCED', 'MONTHLY', 4, [[1, 'Barbell Back Squat', 5, '5'], [1, 'Romanian Deadlift', 3, '8'], [2, 'Barbell Bench Press', 5, '5'], [2, 'Overhead Press', 3, '8'], [3, 'Conventional Deadlift', 5, '3'], [3, 'Pull-Up', 4, '6']]],
    ['kavya', 'Mobility & Core Flow', 'Yoga', 'BEGINNER', 'WEEKLY', 6, [[1, 'Plank', 3, '30s'], [1, 'Walking Lunges', 2, '10'], [2, 'Push-Up', 2, '8'], [2, 'Plank', 3, '40s']]],
    ['rohan', 'HIIT Fat Burner', 'HIIT', 'INTERMEDIATE', 'WEEKLY', 6, [[1, 'Burpees', 4, '12'], [1, 'Kettlebell Swing', 4, '15'], [1, 'Treadmill Intervals', 1, '15 min'], [2, 'Walking Lunges', 3, '16'], [2, 'Push-Up', 3, '15'], [2, 'Plank', 3, '45s']]],
    ['rohan', 'Boxing Conditioning', 'Boxing', 'INTERMEDIATE', 'WEEKLY', 4, [[1, 'Burpees', 3, '10'], [1, 'Push-Up', 3, '15'], [2, 'Kettlebell Swing', 3, '20'], [2, 'Plank', 3, '60s']]],
    ['ananya', 'Yoga for Flexibility', 'Yoga', 'BEGINNER', 'WEEKLY', 8, [[1, 'Plank', 3, '30s'], [1, 'Walking Lunges', 2, '8'], [2, 'Push-Up', 2, '6']]],
    ['ananya', 'Dance Cardio Burn', 'Cardio', 'BEGINNER', 'DAILY', 2, [[1, 'Treadmill Intervals', 1, '20 min'], [1, 'Burpees', 2, '8'], [1, 'Plank', 2, '30s']]],
    ['vikram', '12-Week Weight Loss', 'Weight Loss', 'BEGINNER', 'WEEKLY', 12, [[1, 'Kettlebell Swing', 3, '15'], [1, 'Walking Lunges', 3, '12'], [1, 'Treadmill Intervals', 1, '20 min'], [2, 'Push-Up', 3, '10'], [2, 'Romanian Deadlift', 3, '12'], [2, 'Plank', 3, '30s'], [3, 'Burpees', 3, '10'], [3, 'Bent-Over Barbell Row', 3, '12']]],
    ['vikram', 'Functional Athlete', 'Functional Training', 'ADVANCED', 'WEEKLY', 8, [[1, 'Conventional Deadlift', 4, '5'], [1, 'Kettlebell Swing', 4, '20'], [2, 'Pull-Up', 4, '8'], [2, 'Burpees', 4, '15'], [3, 'Barbell Back Squat', 4, '6'], [3, 'Walking Lunges', 3, '20']]],
  ];
  const programs = [];
  for (const [tk, title, category, level, type, weeks, items] of PROGRAMS) {
    const tr = trainerByKey[tk];
    programs.push(await prisma.workoutPlan.create({ data: {
      gymId: tr.gymId, trainerId: tr.id, title, category, level, type, durationWeeks: weeks, sessionMinutes: 60, isTemplate: true,
      description: `${title}: a ${weeks}-week ${level.toLowerCase()} programme. Follow the days in order and log every set.`,
      exercises: { create: items.map(([day, ex, sets, reps], order) => ({ day, order, exerciseId: exercises[ex].id, sets, reps, restSec: level === 'ADVANCED' ? 150 : 75, weightKg: exercises[ex].equipment.includes('Barbell') ? (level === 'BEGINNER' ? 30 : level === 'INTERMEDIATE' ? 50 : 80) : null })) },
    }, include: { exercises: true } }));
  }
  // Assign programs and log 3 weeks of progress
  for (const m of members.filter((x) => x.trainerId && ['active', 'expiring'].includes(x.status))) {
    const options = programs.filter((p) => p.trainerId === m.trainerId);
    const plan = m.user.email === 'member@ironpulse.in' ? programs[0] : pick(options);
    const start = daysAgo(21);
    const a = await prisma.memberWorkout.create({ data: { planId: plan.id, memberId: m.id, assignedById: null, startDate: start } });
    const maxDay = Math.max(...plan.exercises.map((e) => e.day));
    for (let d = 21; d >= 1; d--) {
      if (rand() < 0.45) continue;
      const dayNum = ((21 - d) % maxDay) + 1;
      for (const we of plan.exercises.filter((e) => e.day === dayNum)) {
        await prisma.workoutProgress.create({ data: { memberWorkoutId: a.id, memberId: m.id, workoutExerciseId: we.id, date: dateOnly(daysAgo(d)), setsDone: we.sets, repsDone: parseInt(we.reps, 10) || 10, weightKg: we.weightKg ? we.weightKg + Math.floor((21 - d) / 7) * 2.5 : null, durationMin: int(3, 12), completed: true } });
      }
    }
  }
  // One AI draft waiting for trainer review
  const aiDraft = await prisma.workoutPlan.create({ data: { gymId: gyms.iron.id, trainerId: trainerByKey.arjun.id, title: 'AI draft for Aditya Kumar: Muscle Gain – 4 day plan', category: 'Muscle Building', level: 'INTERMEDIATE', type: 'WEEKLY', isTemplate: false, isAiGenerated: true, aiApproved: false, description: 'Generated by the FITCORE assistant from the member’s goals. Review before approving.', exercises: { create: [{ day: 1, order: 0, exerciseId: exercises['Barbell Bench Press'].id, sets: 4, reps: '8-12', restSec: 90 }, { day: 1, order: 1, exerciseId: exercises['Overhead Press'].id, sets: 3, reps: '8-12', restSec: 90 }, { day: 2, order: 0, exerciseId: exercises['Pull-Up'].id, sets: 4, reps: '8-12', restSec: 90 }, { day: 3, order: 0, exerciseId: exercises['Barbell Back Squat'].id, sets: 4, reps: '8-12', restSec: 90 }] } } });
  await prisma.memberWorkout.create({ data: { planId: aiDraft.id, memberId: memberOf('aditya.k@example.com').id, startDate: now } });

  // ── Nutrition ──
  const mealsFor = (veg) => [
    ['BREAKFAST', '08:00', veg ? 'Moong dal chilla with mint chutney' : 'Masala omelette (3 eggs) + 2 toast', 420, 28, 40, 14],
    ['LUNCH', '13:00', veg ? 'Brown rice, rajma, cucumber raita' : 'Grilled chicken, jeera rice, dal', 620, veg ? 24 : 45, 80, 14],
    ['SNACK', '17:00', 'Greek yogurt with berries and almonds', 250, 18, 22, 9],
    ['DINNER', '20:30', veg ? 'Paneer tikka, 2 rotis, sautéed vegetables' : 'Fish curry, 2 rotis, salad', 560, 38, 50, 18],
  ];
  for (const m of members.filter((x) => x.trainerId && ['active', 'expiring'].includes(x.status))) {
    const veg = rand() < 0.5;
    const tr = Object.values(trainerByKey).find((t) => t.id === m.trainerId);
    const kcal = m.targetW < m.startW ? 1800 : 2500;
    await prisma.nutritionPlan.create({ data: { gymId: m.gymId, trainerId: tr.id, memberId: m.id, title: `${veg ? 'Vegetarian ' : ''}${m.targetW < m.startW ? 'fat-loss' : 'lean-gain'} plan`.replace(/^./, (c) => c.toUpperCase()), goal: m.goal, dailyCalories: kcal, proteinG: Math.round(m.targetW * 1.8), carbsG: Math.round(kcal * 0.45 / 4), fatsG: Math.round(kcal * 0.25 / 9), waterLiters: 3, notes: 'Hit your protein target first. Swap meals freely within the same calories.', meals: { create: mealsFor(veg).map(([mealType, time, foodName, calories, protein, carbs, fats], order) => ({ mealType, time, foodName, calories, protein, carbs, fats, order })) } } });
    for (let d = 6; d >= 0; d--) {
      for (const [mealType, , foodName, calories, protein, carbs, fats] of mealsFor(veg)) {
        if (d === 0 && mealType !== 'BREAKFAST') continue;
        if (rand() < 0.15) continue;
        await prisma.foodLog.create({ data: { memberId: m.id, date: dateOnly(daysAgo(d)), mealType, foodName, calories: calories + int(-60, 60), protein, carbs, fats } });
      }
      await prisma.foodLog.create({ data: { memberId: m.id, date: dateOnly(daysAgo(d)), waterMl: d === 0 ? 750 : int(1800, 3200) } });
    }
  }

  // ── Personal training sessions ──
  const priya = memberOf('member@ironpulse.in'); const arjun = trainerByKey.arjun;
  const at = (d, h) => { const x = daysAgo(-d, h); return x; };
  const pt = (memberId, tr, startsAt, status, type = 'TRAINING', isPaid = true) => prisma.personalTrainingSession.create({ data: { gymId: tr.gymId, trainerId: tr.id, memberId, type, status, startsAt, endsAt: new Date(startsAt.getTime() + 3600e3), fee: type === 'CONSULTATION' ? 0 : tr.sessionFee, isPaid: type === 'CONSULTATION' ? false : isPaid, notes: 'Focus on squat depth and bracing.' } });
  for (let i = 1; i <= 8; i++) {
    const s = await pt(priya.id, arjun, daysAgo(i * 4, 10), 'COMPLETED');
    await prisma.payment.create({ data: { kind: 'MEMBERSHIP', purpose: 'PERSONAL_TRAINING', gymId: arjun.gymId, userId: priya.userId, ptSessionId: s.id, amount: s.fee, status: 'PAID', provider: 'DEMO', isDemo: true, method: 'upi', razorpayOrderId: `demo_order_pt_${s.id}`, razorpayPaymentId: `demo_pay_pt_${s.id}`, description: 'Personal training session', paidAt: s.startsAt, createdAt: s.startsAt } });
  }
  for (let i = 1; i <= 6; i++) await pt(memberOf('karthik.s@example.com').id, arjun, daysAgo(i * 5 + 1, 11), 'COMPLETED');
  for (let i = 1; i <= 4; i++) await pt(memberOf('vivek.r@example.com').id, trainerByKey.rohan, daysAgo(i * 6, 9), 'COMPLETED');
  for (let i = 1; i <= 5; i++) await pt(memberOf('member@beastmode.in').id, trainerByKey.vikram, daysAgo(i * 4, 10), 'COMPLETED');
  // Upcoming sessions on free availability slots (no class clashes)
  const nextDow = (dow, h) => { for (let d = 1; d <= 7; d++) { const x = at(d, h); if (x.getDay() === dow) return x; } return at(1, h); };
  await pt(priya.id, arjun, nextDow(2, 10), 'ACCEPTED');
  await pt(memberOf('aditya.k@example.com').id, arjun, nextDow(4, 10), 'REQUESTED', 'CONSULTATION');
  await pt(memberOf('karthik.s@example.com').id, arjun, nextDow(5, 9), 'ACCEPTED', 'TRAINING', false);
  await pt(memberOf('member@beastmode.in').id, trainerByKey.vikram, nextDow(3, 10), 'ACCEPTED');

  // ── Reviews ──
  const reviewTexts = ['Incredible coach – my form has never been better.', 'Sessions are tough but so much fun!', 'Very knowledgeable and patient with beginners.', 'Clear explanations and great energy.', 'Helped me hit a big PR in 8 weeks.', 'Always on time and well prepared.'];
  for (const tr of Object.values(trainerByKey)) {
    const pool = members.filter((m) => m.trainerId === tr.id);
    for (const m of pool.slice(0, 4)) await prisma.review.create({ data: { gymId: tr.gymId, authorId: m.userId, trainerId: tr.id, rating: pick([5, 5, 4, 5]), comment: pick(reviewTexts), createdAt: daysAgo(int(2, 50)) } });
    const agg = await prisma.review.aggregate({ where: { trainerId: tr.id }, _avg: { rating: true }, _count: true });
    await prisma.trainerProfile.update({ where: { id: tr.id }, data: { rating: +(agg._avg.rating || 4.8).toFixed(1), reviewCount: agg._count } });
  }
  for (const c of classes) {
    const pool = members.filter((m) => m.gk === c.gk).slice(0, 3);
    for (const m of pool) await prisma.review.create({ data: { gymId: c.gymId, authorId: m.userId, classId: c.id, rating: pick([5, 4, 5]), comment: pick(['Loved the energy!', 'Great class, well structured.', 'Best way to start the day.']), createdAt: daysAgo(int(2, 30)) } });
    const agg = await prisma.review.aggregate({ where: { classId: c.id }, _avg: { rating: true }, _count: true });
    await prisma.class.update({ where: { id: c.id }, data: { rating: +(agg._avg.rating || 4.7).toFixed(1), reviewCount: agg._count } });
  }
  for (const g of Object.values(gyms)) {
    for (const m of members.filter((x) => x.gymId === g.id).slice(0, 4)) await prisma.review.create({ data: { gymId: g.id, authorId: m.userId, rating: pick([5, 5, 4]), comment: pick(['Clean, well-equipped and friendly staff.', 'The community here keeps me coming back.', 'Great coaches and never too crowded.', 'Worth every rupee.']), createdAt: daysAgo(int(5, 60)) } });
    const agg = await prisma.review.aggregate({ where: { gymId: g.id, trainerId: null, classId: null }, _avg: { rating: true }, _count: true });
    await prisma.gym.update({ where: { id: g.id }, data: { rating: +(agg._avg.rating || 4.6).toFixed(1), reviewCount: agg._count } });
  }

  // ── CRM, campaigns, challenges, equipment, expenses, payouts ──
  const LEADS = [['Ankit Saxena', 'Instagram', 'NEW', 'Weight loss'], ['Meghna Rao', 'Walk-in', 'CONTACTED', 'Yoga'], ['Rohit Bansal', 'Referral', 'TRIAL', 'Strength'], ['Pallavi Sen', 'Website', 'CONVERTED', 'HIIT'], ['Jatin Arora', 'Google', 'LOST', 'Boxing'], ['Simran Kaur', 'Instagram', 'TRIAL', 'Zumba'], ['Varun Pillai', 'Website', 'NEW', 'Personal training']];
  for (const [name, source, status, interest] of LEADS) await prisma.lead.create({ data: { gymId: gyms.iron.id, name, source, status, interest, phone: `9${int(100000000, 999999999)}`, email: `${name.split(' ')[0].toLowerCase()}@example.com`, followUpAt: ['NEW', 'CONTACTED', 'TRIAL'].includes(status) ? addDays(now, int(0, 3)) : null, trialDate: status === 'TRIAL' ? addDays(now, int(1, 4)) : null, convertedAt: status === 'CONVERTED' ? daysAgo(3) : null, createdAt: daysAgo(int(1, 25)) } });
  await prisma.campaign.create({ data: { gymId: gyms.iron.id, name: 'Renew & save 20%', channel: 'WHATSAPP', audience: 'EXPIRING', subject: 'Your membership is ending soon', message: 'Renew this week with code NEWYEAR20 and save 20% on any plan!', status: 'SENT', sentAt: daysAgo(4), sentCount: 3 } });
  await prisma.campaign.create({ data: { gymId: gyms.iron.id, name: 'Win-back: we miss you', channel: 'EMAIL', audience: 'INACTIVE', subject: 'Come back stronger', message: 'Your first class back is on us. Book any class this week.', status: 'DRAFT' } });
  const ch1 = await prisma.challenge.create({ data: { gymId: gyms.iron.id, title: '12 check-ins in December', description: 'Show up 12 times this month.', period: 'MONTHLY', metric: 'ATTENDANCE', target: 12, points: 250, startDate: new Date(now.getFullYear(), now.getMonth(), 1), endDate: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59) } });
  const ch2 = await prisma.challenge.create({ data: { gymId: gyms.iron.id, title: 'Workout Warrior week', description: 'Complete 4 workouts this week.', period: 'WEEKLY', metric: 'WORKOUTS', target: 4, points: 100, startDate: daysAgo(now.getDay()), endDate: addDays(daysAgo(now.getDay()), 6) } });
  for (const m of members.filter((x) => x.gk === 'iron' && x.status === 'active').slice(0, 6)) {
    await prisma.challengeParticipant.create({ data: { challengeId: ch1.id, memberId: m.id, progress: int(2, 9) } });
    await prisma.challengeParticipant.create({ data: { challengeId: ch2.id, memberId: m.id, progress: int(0, 3) } });
  }
  const EQUIP = [['Commercial Treadmill', 'Cardio', 'Life Fitness', 6, 'GOOD', 12], ['Power Rack', 'Strength', 'Rogue', 4, 'GOOD', 40], ['Olympic Barbell', 'Strength', 'Eleiko', 10, 'NEW', 90], ['Spin Bike', 'Cardio', 'Keiser', 8, 'FAIR', 2], ['Cable Crossover', 'Strength', 'Technogym', 2, 'NEEDS_REPAIR', -3], ['Rowing Machine', 'Cardio', 'Concept2', 4, 'GOOD', 25], ['Dumbbell Set 2.5–50 kg', 'Strength', 'Cosco', 1, 'GOOD', 60]];
  for (const [name, category, brand, quantity, condition, dueIn] of EQUIP) {
    const e = await prisma.equipment.create({ data: { gymId: gyms.iron.id, branchId: gyms.iron.branches.find((b) => b.isMain).id, name, category, brand, quantity, condition, status: condition === 'NEEDS_REPAIR' ? 'MAINTENANCE' : 'AVAILABLE', purchaseDate: daysAgo(int(200, 700)), purchasePrice: int(20000, 400000) * 100, nextMaintenanceAt: addDays(now, dueIn) } });
    await prisma.maintenanceRecord.create({ data: { equipmentId: e.id, date: daysAgo(int(30, 90)), description: 'Routine service and lubrication', cost: int(500, 4000) * 100, performedBy: 'FitServ Technicians', nextDueAt: addDays(now, dueIn) } });
  }
  const EXP = [['Rent', 18000000], ['Utilities', 2200000], ['Marketing', 1500000], ['Equipment', 3000000], ['Housekeeping', 900000]];
  for (const g of [gyms.iron, gyms.zen]) {
    for (let mo = 0; mo < 6; mo++) for (const [category, base] of EXP) {
      if (category === 'Equipment' && mo % 3) continue;
      await prisma.expense.create({ data: { gymId: g.id, category, amount: Math.round((g === gyms.zen ? base * 0.45 : base) * (0.9 + rand() * 0.2)), date: new Date(now.getFullYear(), now.getMonth() - mo, mo === 0 ? Math.min(int(1, 10), now.getDate()) : int(1, 10)), description: `${category} – ${new Date(now.getFullYear(), now.getMonth() - mo, 1).toLocaleString('en-US', { month: 'long' })}` } });
    }
  }
  for (const tr of Object.values(trainerByKey)) {
    for (let mo = 1; mo <= 3; mo++) {
      const d = new Date(now.getFullYear(), now.getMonth() - mo, 1);
      const commission = int(3, 9) * Math.round((tr.sessionFee * tr.commissionPct) / 100);
      await prisma.trainerPayout.create({ data: { gymId: tr.gymId, trainerId: tr.id, period: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, salary: tr.monthlySalary, commission, sessions: int(3, 9), total: tr.monthlySalary + commission, status: 'PAID', paidAt: new Date(d.getFullYear(), d.getMonth() + 1, 2) } });
    }
  }
  await prisma.trainerLeave.create({ data: { trainerId: trainerByKey.kavya.id, startDate: addDays(now, 20), endDate: addDays(now, 22), reason: 'Family function', status: 'PENDING' } });

  // ── Communication ──
  const say = (from, to, body, d, h) => prisma.message.create({ data: { gymId: from.gymId || to.gymId, senderId: from.id, receiverId: to.id, body, createdAt: daysAgo(d, h), readAt: d > 0 ? daysAgo(d, h + 1) : null } });
  const arjunUser = arjun.user; const priyaUser = priya.user;
  await say(arjunUser, priyaUser, 'Great session today Priya! Remember to keep your chest up on squats.', 3, 11);
  await say(priyaUser, arjunUser, 'Thanks coach! My legs are on fire 😅', 3, 13);
  await say(arjunUser, priyaUser, 'That means it worked. Hydrate well and log your meals today.', 3, 14);
  await say(priyaUser, arjunUser, 'Can we move Thursday’s session to 10 AM?', 0, 8);
  await say(gyms.iron.owner, arjunUser, 'Arjun, can you take two extra PT clients from next month?', 1, 10);
  await prisma.announcement.create({ data: { gymId: gyms.iron.id, authorId: gyms.iron.owner.id, audience: 'ALL', title: 'New Koramangala branch is open!', body: 'Your membership works at both branches. Come check out the new turf zone.', createdAt: daysAgo(5) } });

  const notifs = [
    [priyaUser.id, 'CLASS_REMINDER', 'Reminder: Yoga at 8:00 AM', 'Studio A · show your QR at check-in.', '/member/bookings'],
    [priyaUser.id, 'ACHIEVEMENT', 'Badge unlocked: On Fire 🔥', 'You kept a 7-day streak!', '/member/dashboard'],
    [priyaUser.id, 'PAYMENT', 'Payment successful', 'We received ₹1,500 for Personal training session. (demo payment – no money moved)', '/member/payments'],
    [priyaUser.id, 'ANNOUNCEMENT', 'New Koramangala branch is open!', 'Your membership works at both branches.', null],
    [arjunUser.id, 'AI_REVIEW', 'AI plan waiting for your review', 'Aditya Kumar generated a workout plan (Muscle gain). Review and approve it.', `/trainer/workouts?edit=${aiDraft.id}`],
    [arjunUser.id, 'PT_REQUEST', 'New consultation request', 'Aditya Kumar requested a consultation.', '/trainer/schedule'],
    [gyms.iron.owner.id, 'NEW_MEMBER', 'New member registered', 'Nikhil Joshi just joined IronPulse Fitness.', '/admin/members'],
    [gyms.iron.owner.id, 'LEAVE_REQUEST', 'Leave request', 'Kavya Iyer requested leave.', '/admin/trainers'],
    [superAdmin.id, 'GYM_VERIFICATION', 'New gym awaiting verification', 'Urban Athletics (Hyderabad) submitted their profile.', '/super-admin/gyms'],
  ];
  for (const [userId, type, title, body, link] of notifs) await prisma.notification.create({ data: { userId, type, title, body, link, createdAt: daysAgo(int(0, 2), int(7, 18)) } });

  await prisma.supportTicket.create({ data: { gymId: gyms.iron.id, createdById: memberOf('riya.p@example.com').userId, scope: 'GYM', subject: 'Locker key not working', description: 'Locker 42 key does not turn. Can someone check?', priority: 'LOW', status: 'OPEN' } });
  const tk = await prisma.supportTicket.create({ data: { gymId: gyms.iron.id, createdById: gyms.iron.owner.id, scope: 'PLATFORM', subject: 'Need GST number on invoices', description: 'Can our GSTIN be printed on member invoices?', priority: 'MEDIUM', status: 'IN_PROGRESS' } });
  await prisma.ticketReply.create({ data: { ticketId: tk.id, authorId: superAdmin.id, body: 'Yes – add it under Settings → Gym profile and it will appear on new invoices.' } });

  await prisma.auditLog.createMany({ data: [
    { actorId: superAdmin.id, gymId: gyms.iron.id, action: 'gym.approved', entity: 'Gym', entityId: gyms.iron.id, createdAt: daysAgo(280) },
    { actorId: superAdmin.id, gymId: gyms.zen.id, action: 'gym.approved', entity: 'Gym', entityId: gyms.zen.id, createdAt: daysAgo(215) },
    { actorId: superAdmin.id, gymId: gyms.beast.id, action: 'gym.approved', entity: 'Gym', entityId: gyms.beast.id, createdAt: daysAgo(9) },
    { actorId: gyms.iron.owner.id, gymId: gyms.iron.id, action: 'trainer.approve', entity: 'TrainerProfile', entityId: arjun.id, createdAt: daysAgo(270) },
    { actorId: gyms.iron.owner.id, gymId: gyms.iron.id, action: 'campaign.send', entity: 'Campaign', createdAt: daysAgo(4) },
    { actorId: priyaUser.id, gymId: gyms.iron.id, action: 'user.login', entity: 'User', entityId: priyaUser.id, createdAt: daysAgo(0, 7) },
  ] });
  await prisma.newsletterSubscriber.createMany({ data: [{ email: 'fan1@example.com' }, { email: 'fan2@example.com' }] });

  // GST invoices for every paid member-side payment that doesn't have one yet (class fees, PT).
  const uninvoiced = await prisma.payment.findMany({ where: { status: 'PAID', invoice: null }, include: { gym: true, user: true } });
  const seq = {};
  for (const p of uninvoiced) {
    const prefix = p.kind === 'SAAS' ? 'FC-SAAS' : p.gym.slug.replace(/-/g, '').slice(0, 6).toUpperCase();
    seq[prefix] = (seq[prefix] || 1000) + 1;
    const sub0 = Math.round(p.amount / 1.18);
    await prisma.invoice.create({ data: { number: `${prefix}-${p.paidAt.toISOString().slice(0, 7).replace('-', '')}-${String(seq[prefix]).padStart(5, '0')}`, kind: p.kind, paymentId: p.id, gymId: p.gymId, billTo: { name: p.user.name, email: p.user.email }, items: [{ description: p.description, amount: p.amount }], subtotal: sub0, tax: p.amount - sub0, total: p.amount, issuedAt: p.paidAt } });
  }

  const counts = { gyms: await prisma.gym.count(), trainers: await prisma.trainerProfile.count(), members: await prisma.memberProfile.count(), classes: await prisma.class.count(), schedules: await prisma.classSchedule.count(), bookings: await prisma.classBooking.count(), attendance: await prisma.attendance.count(), payments: await prisma.payment.count(), workoutPlans: await prisma.workoutPlan.count(), exercises: await prisma.exercise.count() };
  console.log('✅ Seed complete', counts);
  console.log(`\nDemo accounts (password: ${PASSWORD})\n  Super admin : superadmin@fitcore.app\n  Gym owner   : owner@ironpulse.in\n  Trainer     : trainer@ironpulse.in\n  Member      : member@ironpulse.in`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());

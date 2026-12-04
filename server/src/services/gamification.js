import { prisma } from '../lib/prisma.js';
import { notify } from './notify.js';
import { startOfDay } from '../lib/utils.js';

export const POINTS = { CHECKIN: 10, WORKOUT: 15, CLASS: 20 };

const ACHIEVEMENT_RULES = [
  ['FIRST_CHECKIN', async (m) => (await prisma.attendance.count({ where: { memberId: m.id } })) >= 1],
  ['CHECKINS_25', async (m) => (await prisma.attendance.count({ where: { memberId: m.id } })) >= 25],
  ['STREAK_7', async (m) => m.longestStreak >= 7],
  ['STREAK_30', async (m) => m.longestStreak >= 30],
  ['FIRST_WORKOUT', async (m) => (await prisma.workoutProgress.count({ where: { memberId: m.id, completed: true } })) >= 1],
  ['CLASS_REGULAR', async (m) => (await prisma.classBooking.count({ where: { memberId: m.id, status: 'ATTENDED' } })) >= 10],
  ['POINTS_1000', async (m) => m.points >= 1000],
];

/** Record activity for streaks + points, progress challenges and award badges. */
export async function recordActivity(memberId, kind) {
  const m = await prisma.memberProfile.findUnique({ where: { id: memberId } });
  if (!m) return;
  const today = startOfDay();
  const last = m.lastActiveDate ? startOfDay(m.lastActiveDate) : null;
  let streak = m.currentStreak;
  if (!last || last < today) {
    const diffDays = last ? Math.round((today - last) / 864e5) : null;
    streak = diffDays === 1 ? streak + 1 : 1;
  }
  const updated = await prisma.memberProfile.update({
    where: { id: memberId },
    data: { points: { increment: POINTS[kind] || 0 }, currentStreak: streak, longestStreak: Math.max(streak, m.longestStreak), lastActiveDate: new Date() },
  });

  const metric = kind === 'CHECKIN' ? 'ATTENDANCE' : kind === 'WORKOUT' ? 'WORKOUTS' : 'CLASSES';
  const parts = await prisma.challengeParticipant.findMany({ where: { memberId, completedAt: null, challenge: { metric, startDate: { lte: new Date() }, endDate: { gte: new Date() } } }, include: { challenge: true } });
  for (const p of parts) {
    const progress = p.progress + 1;
    const done = progress >= p.challenge.target;
    await prisma.challengeParticipant.update({ where: { challengeId_memberId: { challengeId: p.challengeId, memberId } }, data: { progress, completedAt: done ? new Date() : null } });
    if (done) {
      await prisma.memberProfile.update({ where: { id: memberId }, data: { points: { increment: p.challenge.points } } });
      await notify(m.userId, { type: 'CHALLENGE', gymId: m.gymId, title: 'Challenge completed! 🏆', body: `You completed "${p.challenge.title}" and earned ${p.challenge.points} points.`, link: '/member/dashboard' });
    }
  }
  await checkAchievements(updated);
}

async function checkAchievements(member) {
  const owned = new Set((await prisma.memberAchievement.findMany({ where: { memberId: member.id }, select: { achievement: { select: { key: true } } } })).map((a) => a.achievement.key));
  const all = await prisma.achievement.findMany();
  for (const [key, rule] of ACHIEVEMENT_RULES) {
    if (owned.has(key)) continue;
    const ach = all.find((a) => a.key === key);
    if (!ach || !(await rule(member))) continue;
    await prisma.memberAchievement.create({ data: { memberId: member.id, achievementId: ach.id } });
    await prisma.memberProfile.update({ where: { id: member.id }, data: { points: { increment: ach.points } } });
    await notify(member.userId, { type: 'ACHIEVEMENT', gymId: member.gymId, title: `Badge unlocked: ${ach.name}`, body: ach.description, link: '/member/dashboard' });
  }
}

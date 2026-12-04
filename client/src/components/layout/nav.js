import {
  LayoutDashboard, Building2, Users, Dumbbell, CreditCard, BarChart3, Settings, ScrollText, BadgeIndianRupee, CalendarDays, Ticket, ClipboardCheck, Wallet,
  FileBarChart, MapPin, MessageSquare, UserCircle, CalendarClock, BookOpen, Salad, TrendingUp, IndianRupee, Search, Bell, QrCode, Layers,
} from 'lucide-react';

export const NAV = {
  SUPER_ADMIN: [
    { to: '/super-admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/super-admin/gyms', label: 'Gyms', icon: Building2 },
    { to: '/super-admin/users', label: 'Users', icon: Users },
    { to: '/super-admin/trainers', label: 'Trainers', icon: Dumbbell },
    { to: '/super-admin/subscriptions', label: 'Subscriptions', icon: Layers },
    { to: '/super-admin/payments', label: 'Payments', icon: CreditCard },
    { to: '/super-admin/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/super-admin/settings', label: 'Settings', icon: Settings },
    { to: '/super-admin/audit-logs', label: 'Audit logs', icon: ScrollText },
  ],
  GYM_ADMIN: [
    { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/members', label: 'Members', icon: Users },
    { to: '/admin/trainers', label: 'Trainers', icon: Dumbbell },
    { to: '/admin/classes', label: 'Classes', icon: CalendarDays },
    { to: '/admin/memberships', label: 'Memberships', icon: Ticket },
    { to: '/admin/bookings', label: 'Bookings', icon: BookOpen },
    { to: '/admin/attendance', label: 'Attendance', icon: ClipboardCheck },
    { to: '/admin/payments', label: 'Payments', icon: BadgeIndianRupee },
    { to: '/admin/expenses', label: 'Expenses & payroll', icon: Wallet },
    { to: '/admin/reports', label: 'Reports', icon: FileBarChart },
    { to: '/admin/branches', label: 'Branches', icon: MapPin },
    { to: '/admin/messages', label: 'Messages', icon: MessageSquare },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ],
  TRAINER: [
    { to: '/trainer/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/trainer/profile', label: 'My profile', icon: UserCircle },
    { to: '/trainer/classes', label: 'Classes', icon: CalendarDays },
    { to: '/trainer/schedule', label: 'Schedule', icon: CalendarClock },
    { to: '/trainer/members', label: 'Members', icon: Users },
    { to: '/trainer/workouts', label: 'Workout builder', icon: Dumbbell },
    { to: '/trainer/exercises', label: 'Exercise library', icon: BookOpen },
    { to: '/trainer/nutrition', label: 'Nutrition', icon: Salad },
    { to: '/trainer/progress', label: 'Progress', icon: TrendingUp },
    { to: '/trainer/earnings', label: 'Earnings', icon: IndianRupee },
    { to: '/trainer/messages', label: 'Messages', icon: MessageSquare },
  ],
  MEMBER: [
    { to: '/member/dashboard', label: 'Home', icon: LayoutDashboard },
    { to: '/member/find-trainers', label: 'Find trainers', icon: Search },
    { to: '/member/classes', label: 'Classes', icon: CalendarDays },
    { to: '/member/bookings', label: 'My bookings', icon: BookOpen },
    { to: '/member/workouts', label: 'Workouts', icon: Dumbbell },
    { to: '/member/nutrition', label: 'Nutrition', icon: Salad },
    { to: '/member/progress', label: 'Progress', icon: TrendingUp },
    { to: '/member/attendance', label: 'Attendance', icon: QrCode },
    { to: '/member/membership', label: 'Membership', icon: Ticket },
    { to: '/member/payments', label: 'Payments', icon: CreditCard },
    { to: '/member/messages', label: 'Messages', icon: MessageSquare },
    { to: '/member/notifications', label: 'Notifications', icon: Bell },
    { to: '/member/profile', label: 'Profile', icon: UserCircle },
  ],
};

// Bottom tab bar on phones (first five most-used destinations).
export const MOBILE_TABS = {
  SUPER_ADMIN: ['/super-admin/dashboard', '/super-admin/gyms', '/super-admin/users', '/super-admin/payments', '/super-admin/analytics'],
  GYM_ADMIN: ['/admin/dashboard', '/admin/members', '/admin/classes', '/admin/attendance', '/admin/payments'],
  TRAINER: ['/trainer/dashboard', '/trainer/schedule', '/trainer/members', '/trainer/workouts', '/trainer/messages'],
  MEMBER: ['/member/dashboard', '/member/classes', '/member/workouts', '/member/progress', '/member/attendance'],
};

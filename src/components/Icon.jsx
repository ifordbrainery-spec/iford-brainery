import {
  Home, Users, CalendarDays, BarChart3, Wallet, Megaphone, UserPlus, Landmark, Search, X, Check, Clock,
  Phone, MessageCircle, Plus, Pencil, Trash2, Copy, BookOpen, ChevronLeft, ChevronRight, TrendingUp,
  AlertTriangle, Camera, Receipt, RefreshCw, GraduationCap, FileText, LogOut, UserCog, KeyRound,
  Bell, BellRing, Settings, Printer, Link as LinkIcon, Pin, ArrowRight, Table, Star, Trophy, AlertCircle, ShieldAlert, BookX, Minus, Crown, Medal, Radio, ListPlus, Award, Flag, Music, Eye, Lock, Undo2, Cloud, CloudOff,
} from 'lucide-react';

// Short names used across the app → Lucide icons
export const IC = {
  home: Home, users: Users, calendar: CalendarDays, chart: BarChart3, wallet: Wallet, megaphone: Megaphone,
  userPlus: UserPlus, landmark: Landmark, search: Search, x: X, check: Check, clock: Clock, phone: Phone,
  msg: MessageCircle, plus: Plus, edit: Pencil, trash: Trash2, copy: Copy, book: BookOpen, chevL: ChevronLeft,
  chevR: ChevronRight, trend: TrendingUp, alert: AlertTriangle, camera: Camera, receipt: Receipt,
  refresh: RefreshCw, cap: GraduationCap, file: FileText, logout: LogOut,
  userCog: UserCog, key: KeyRound,
  settings: Settings, printer: Printer, link: LinkIcon, pin: Pin, arrowR: ArrowRight, table: Table, bell: Bell, bellRing: BellRing, star: Star, trophy: Trophy, alertc: AlertCircle, shield: ShieldAlert,
  bookx: BookX, minus: Minus, crown: Crown, medal: Medal, radio: Radio, listPlus: ListPlus, award: Award, flag: Flag, music: Music, eye: Eye, lock: Lock, undo: Undo2, cloud: Cloud, cloudOff: CloudOff,
};

export const Icon = ({ n, s = 18, c = '' }) => {
  const C = IC[n];
  return C ? <C size={s} strokeWidth={2} className={'shrink-0 ' + c} aria-hidden="true" /> : null;
};

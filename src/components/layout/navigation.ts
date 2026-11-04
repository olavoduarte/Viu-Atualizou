import {
  History,
  Home,
  PlusCircle,
  Trophy,
  Users,
  CupSoda,
  type LucideIcon,
} from "lucide-react";

export interface NavigationItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
}

export const navigationItems: NavigationItem[] = [
  { label: "Início", to: "/", icon: Home, end: true },
  { label: "Atualizar", to: "/atualizar", icon: PlusCircle },
  { label: "Histórico", to: "/historico", icon: History },
  { label: "Ranking", to: "/ranking", icon: Trophy },
  { label: "Membros", to: "/membros", icon: Users },
  { label: "Coca da Vez", to: "/coca", icon: CupSoda },
];

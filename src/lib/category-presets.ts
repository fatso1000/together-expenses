/**
 * Curated Lucide icon options and hex color swatches for custom expense categories.
 *
 * Connected to:
 * - Used by `SettingsCategoriesView.vue` and category icon pickers; matched against
 *   `CategoryDefinition.icon` / `.color` in `src/lib/types.ts` and `src/lib/modes.ts`.
 */
import type { Component } from "vue";
import {
  Tag as TagIcon,
  ShoppingBasket,
  Fuel,
  ShoppingBag,
  House,
  Zap,
  Landmark,
  Utensils,
  HeartPulse,
  Plane,
  Film,
  BookOpen,
  Tv,
  Sparkles,
  Coffee,
  Baby,
  PawPrint,
  Dumbbell,
  Music,
  CreditCard,
  GraduationCap,
  Wrench,
  Smile,
  Gift,
  Car,
  Bus,
  Briefcase,
  Shield,
  Coins,
  Scissors,
  Smartphone,
  Shirt,
  Package,
  Ellipsis,
} from "lucide-vue-next";

export interface CategoryIconOption {
  name: string;
  label: string;
  component: Component;
}

export const categoryIconOptions: CategoryIconOption[] = [
  { name: "ShoppingBasket", label: "Basket", component: ShoppingBasket },
  { name: "Fuel", label: "Fuel", component: Fuel },
  { name: "ShoppingBag", label: "Shopping", component: ShoppingBag },
  { name: "House", label: "Home", component: House },
  { name: "Zap", label: "Utilities", component: Zap },
  { name: "Landmark", label: "Bank/Tax", component: Landmark },
  { name: "Utensils", label: "Dining", component: Utensils },
  { name: "Coffee", label: "Cafe", component: Coffee },
  { name: "HeartPulse", label: "Health", component: HeartPulse },
  { name: "Plane", label: "Travel", component: Plane },
  { name: "Car", label: "Transport", component: Car },
  { name: "Bus", label: "Transit", component: Bus },
  { name: "Film", label: "Cinema", component: Film },
  { name: "Tv", label: "Media", component: Tv },
  { name: "Music", label: "Music", component: Music },
  { name: "BookOpen", label: "Books", component: BookOpen },
  { name: "GraduationCap", label: "Education", component: GraduationCap },
  { name: "Sparkles", label: "Personal Care", component: Sparkles },
  { name: "Baby", label: "Kids", component: Baby },
  { name: "PawPrint", label: "Pets", component: PawPrint },
  { name: "Dumbbell", label: "Fitness", component: Dumbbell },
  { name: "Scissors", label: "Salon", component: Scissors },
  { name: "Gift", label: "Gifts", component: Gift },
  { name: "Briefcase", label: "Work", component: Briefcase },
  { name: "CreditCard", label: "Finance", component: CreditCard },
  { name: "Coins", label: "Savings", component: Coins },
  { name: "Wrench", label: "Repairs", component: Wrench },
  { name: "Shield", label: "Insurance", component: Shield },
  { name: "Smartphone", label: "Mobile", component: Smartphone },
  { name: "Shirt", label: "Apparel", component: Shirt },
  { name: "Package", label: "Delivery", component: Package },
  { name: "Tag", label: "General", component: TagIcon },
  { name: "Smile", label: "Fun", component: Smile },
  { name: "Ellipsis", label: "Other", component: Ellipsis },
];

export const curatedCategoryColors: string[] = [
  "#3b7a57",
  "#75974e",
  "#2b72a8",
  "#4a90e2",
  "#5c52a8",
  "#8b7ba9",
  "#b8436b",
  "#c0392b",
  "#b6816b",
  "#b18b60",
  "#b49c4c",
  "#298d85",
  "#2c3e50",
  "#718469",
];

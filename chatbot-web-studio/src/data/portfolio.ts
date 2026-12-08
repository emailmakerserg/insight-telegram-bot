import type { PortfolioCard } from '../types/bot.types.js';
import type { SphereKey } from './spheres.js';

// D5: captions from PDF (S37). The client will add the live site link (siteUrl) and screenshot (imageUrl)
// in the "Portfolio" sheet once materials are provided.
const TITLES: Record<SphereKey, string[]> = {
  build: ['Turnkey Homes', 'Paving & Landscaping', 'Facade Insulation'],
  repair: ['Apartment Renovation', 'Stretch Ceilings', 'Balcony Finishing'],
  industry: ['Steel Structures Manufacturing', 'Engineering Systems'],
  auto: ['Auto Repair Shop', 'Tire Service & Maintenance'],
  experts: ['Legal Consultant', 'Beauty Studio', 'Coach / Psychologist'],
  food: ['Cafe / Menu', 'Lunch Delivery'],
  sport: ['Personal Trainer', 'Fitness Club'],
};

export const defaultPortfolio: PortfolioCard[] = Object.entries(TITLES).flatMap(([sphereId, titles]) =>
  titles.map((title, i) => ({ sphereId, title: `Website #${i + 1} – ${title}`, order: i + 1 })),
);

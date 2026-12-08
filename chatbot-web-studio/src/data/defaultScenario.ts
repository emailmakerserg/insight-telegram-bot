import { SCHEMA_VERSION, type ScenarioConfig } from '../types/bot.types.js';
import { defaultEstimates } from './estimates.js';
import { defaultPortfolio } from './portfolio.js';
import { defaultPriorityRules } from './priorityRules.js';
import { indexSteps } from './stepBuilders.js';
import { entrySteps } from './steps/entry.js';
import { finalSteps } from './steps/final.js';
import { newSiteSteps } from './steps/newSite.js';
import { portfolioSteps } from './steps/portfolio.js';
import { promoSteps } from './steps/promo.js';
import { revampSteps } from './steps/revamp.js';
import { sectionsHubSteps } from './steps/sectionsHub.js';
import { systemTexts } from './systemTexts.js';

// Default scenario. The client's spreadsheet overlays texts, button labels,
// contacts, and portfolio items on top of this; the transition structure lives here.
export const defaultScenario: ScenarioConfig = {
  schemaVersion: SCHEMA_VERSION,
  updatedAt: '2026-10-21T00:00:00.000Z',
  entryStepId: 'welcome_privacy',
  menuStepId: 'main_menu',
  // D3: the client will enter the privacy policy URL in the spreadsheet; until then, label without link
  contacts: {
    telegram: '@webstudio_demo',
    phone: '+1 (555) 010-0000',
    email: 'hello@webstudio.example',
  },
  texts: systemTexts,
  portfolio: defaultPortfolio,
  estimates: defaultEstimates,
  priority: { rules: defaultPriorityRules, hotScore: 2, consultScore: -2 },
  steps: indexSteps(entrySteps, newSiteSteps, sectionsHubSteps, promoSteps, revampSteps, portfolioSteps, finalSteps),
};

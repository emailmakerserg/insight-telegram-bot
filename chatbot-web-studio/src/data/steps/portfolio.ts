import type { StepNode } from '../../types/bot.types.js';
import { SPHERES, type SphereKey } from '../spheres.js';
import { opt } from '../stepBuilders.js';

// Topic phrase in the card intro. S28: in the PDF "Sports" mistakenly said "food and culinary"
const TOPICS: Record<SphereKey, string> = {
  build: 'in construction and landscaping',
  repair: 'in renovation and repair',
  industry: 'in manufacturing and industry',
  auto: 'in the automotive industry',
  experts: 'for specialists and services',
  food: 'in food and culinary',
  sport: 'in sports and leisure',
};

const cardButtons = () => [
  opt('order', 'Order a service', { nextStepId: 'order_service_router' }),
  opt('to_spheres', 'Back to industries', { nextStepId: 'portfolio_spheres' }),
];

// S25: PDF phrase on every industry screen, below the list of websites
function sphereCard(key: SphereKey, label: string): StepNode {
  return {
    id: `portf_${key}`,
    sectionTitle: `Examples: ${label}`,
    type: 'portfolio_category',
    portfolioSphereId: key,
    hideBackButton: true,
    text:
      `Here are a few website examples ${TOPICS[key]}:\n{cards}\n\n` +
      'Each website was built for specific client goals. We can adapt the style to your niche.',
    options: cardButtons(),
  };
}

// Branch 4 "Our portfolio", PDF pp. 24–28
export const portfolioSteps: StepNode[] = [
  {
    id: 'portfolio_spheres',
    sectionTitle: 'Portfolio Industry',
    type: 'single_choice',
    saveKey: 'portfolio_sphere',
    text: 'Which industry would you like to see website examples for?',
    options: [
      ...SPHERES.map((s) => opt(`psp_${s.key}`, s.label, { nextStepId: `portf_${s.key}` })),
      // S26 + S39: "we" voice
      opt('psp_other', 'Other', {
        nextStepId: 'portfolio_request',
        followUpPrompt: 'Describe what you are looking for — and we will send relevant examples if we have them in our portfolio:',
      }),
    ],
  },
  ...SPHERES.map((s) => sphereCard(s.key, s.label)),
  {
    // S43: the promise "we will send examples" can only be kept if the request reaches a manager.
    // Same final_complete type as the questionnaire finale: sent via Outbox, contacts taken from Telegram profile.
    id: 'portfolio_request',
    sectionTitle: 'Portfolio Request',
    type: 'final_complete',
    hideBackButton: true,
    acceptsMessages: true,
    text: 'Thank you! {delivery_status}\nWe will send you examples if we have matching websites in our portfolio.',
    options: cardButtons(),
  },
  {
    // S27: PDF text
    id: 'order_service_router',
    sectionTitle: 'Order a Service',
    type: 'single_choice',
    hideBackButton: true,
    text: 'Great! Let’s figure out what you need:',
    options: [
      opt('new_site', 'Build a new website', { nextStepId: 'order_type', setBranch: 'new_site' }),
      opt('revamp', 'Improve an existing website', { nextStepId: 'revamp_cms', setBranch: 'revamp' }),
      opt('promo', 'Website promotion', { nextStepId: 'promo_targets', setBranch: 'promo' }),
      opt('menu', 'Main menu', { nextStepId: 'main_menu' }),
    ],
  },
];

import type { StepNode } from '../../types/bot.types.js';
import { opt } from '../stepBuilders.js';

// PDF pp. 3 and 28. Custom menu icons (S2, [ADAPTATION]).
export const entrySteps: StepNode[] = [
  {
    id: 'welcome_privacy',
    sectionTitle: 'Privacy',
    type: 'single_choice',
    hideBackButton: true,
    text:
      'Before we begin:\n' +
      'We never share your data with third parties. All information is used solely to prepare ' +
      'a proposal for your request. Learn more — {privacy_link}',
    options: [opt('start', 'Start', { nextStepId: 'main_menu' })],
  },
  {
    id: 'main_menu',
    sectionTitle: 'Main Menu',
    type: 'single_choice',
    hideBackButton: true,
    acceptsMessages: true,      // S45: free-text question from menu goes to manager
    text: 'Hello! How can we help you?',
    options: [
      opt('m_new', '🌐 Order a new website', { nextStepId: 'order_type', setBranch: 'new_site' }),
      opt('m_revamp', '🛠 Improve an existing website', { nextStepId: 'revamp_cms', setBranch: 'revamp' }),
      opt('m_promo', '📈 Website promotion', { nextStepId: 'promo_targets', setBranch: 'promo' }),
      opt('m_portfolio', '📂 Our portfolio', { nextStepId: 'portfolio_spheres', setBranch: 'portfolio' }),
      opt('m_contacts', '📞 Contact us', { nextStepId: 'contacts_screen', setBranch: 'contacts' }),
    ],
  },
  {
    // S23: phone and Telegram @username in text are clickable automatically — no URL buttons needed (S44)
    id: 'contacts_screen',
    sectionTitle: 'Contact Us',
    type: 'single_choice',
    hideBackButton: true,
    acceptsMessages: true,
    text:
      'Still have questions? Write or call us!\n' +
      'We are here and happy to help.\n\n' +
      'Contacts:\n' +
      'Telegram: {telegram}\n' +
      'Phone: {phone}\n' +
      'Email: {email}',
    options: [
      opt('c_menu', 'Main menu', { nextStepId: 'main_menu' }),
      opt('c_new', 'Order a website', { nextStepId: 'order_type', setBranch: 'new_site' }),
      opt('c_promo', 'Website promotion', { nextStepId: 'promo_targets', setBranch: 'promo' }),
      opt('c_revamp', 'Improve a website', { nextStepId: 'revamp_cms', setBranch: 'revamp' }),
    ],
  },
];

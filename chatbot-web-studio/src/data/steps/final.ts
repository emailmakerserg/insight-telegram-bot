import type { StepNode } from '../../types/bot.types.js';
import { opt } from '../stepBuilders.js';

// Final block, PDF pp. 23–24. Shared across all questionnaire branches.
export const finalSteps: StepNode[] = [
  {
    // S19: PDF intro included in the first question text
    id: 'final_name',
    sectionTitle: 'Name',
    type: 'text_input',
    saveKey: 'final_name',
    leadField: 'name',
    defaultNextStepId: 'final_phone',
    text:
      'One last step!\n' +
      'So we can reach out and discuss the details, please leave your contact information.\n\n' +
      'Your name:',
  },
  {
    // D4: phone is required (WhatsApp and calls are impossible without it); client Telegram comes from profile
    id: 'final_phone',
    sectionTitle: 'Phone',
    type: 'text_input',
    saveKey: 'final_phone',
    leadField: 'phone',
    defaultNextStepId: 'final_messenger',
    text: 'Phone number:\nWe won’t spam you — only about your project!',
  },
  {
    id: 'final_messenger',
    sectionTitle: 'Preferred Messenger',
    type: 'multi_choice',
    saveKey: 'final_messenger',
    leadField: 'messengers',
    defaultNextStepId: 'final_time',
    text: 'Preferred contact channel:\n(you can select one or more)',
    options: [
      opt('fm_whatsapp', 'WhatsApp'),
      opt('fm_telegram', 'Telegram'),
      opt('fm_calls', 'Phone calls'),
      opt('fm_done', 'Continue', { isDoneButton: true }),
    ],
  },
  {
    id: 'final_time',
    sectionTitle: 'Preferred Time',
    type: 'single_choice',
    saveKey: 'final_time',
    leadField: 'time',
    defaultNextStepId: 'final_complete',
    text: 'When is the best time to reach you?',
    options: [
      opt('ft_morning', 'Morning (09:00–12:00)'),
      opt('ft_day', 'Afternoon (12:00–17:00)'),
      opt('ft_evening', 'Evening (after 17:00)'),
      opt('ft_any', 'Anytime — feel free to message whenever'),
    ],
  },
  {
    // S22 + S31: {delivery_status} — "sent to specialist" only after lead card delivery
    id: 'final_complete',
    sectionTitle: 'Request Submitted',
    type: 'final_complete',
    hideBackButton: true,
    acceptsMessages: true,      // S45: "feel free to write here, the bot is always online"
    text:
      'Thank you for your request, {name}!\n' +
      'We will get in touch with you shortly to discuss everything in detail and suggest ' +
      'the best options for your budget and goals.\n' +
      '{delivery_status}\n\n' +
      'If any additional questions come up, feel free to write here — the bot is always online.',
    options: [
      opt('fc_menu', 'Return to main menu', { nextStepId: 'main_menu' }),
      opt('fc_portfolio', 'Our portfolio', { nextStepId: 'portfolio_spheres', setBranch: 'portfolio' }),
      opt('fc_contacts', 'Contact directly', { nextStepId: 'contacts_screen' }),
    ],
  },
];

import type { StepNode } from '../../types/bot.types.js';
import { opt } from '../stepBuilders.js';

// Clients already promoting get follow-up questions; newcomers go straight to contacts (D9)
const ALREADY_PROMOTING = ['pcur_paid', 'pcur_seo', 'pcur_social', 'pcur_unsure', 'pcur_past'];

// Branch 2 "Website promotion", PDF pp. 18–21
export const promoSteps: StepNode[] = [
  {
    // S11 + S12: PDF intro; the bot asks for links to selected platforms one by one
    id: 'promo_targets',
    sectionTitle: 'What to Promote',
    type: 'multi_choice',
    saveKey: 'promo_targets',
    defaultNextStepId: 'promo_types',
    text:
      'We set up ads that actually work!\n' +
      'We promote your business through Search Ads (Google Ads / PPC) turnkey — from audit to launch and campaign management.\n\n' +
      'What would you like to promote?\n' +
      'Select everything relevant — you can choose multiple options. A link input will open for each one.',
    options: [
      opt('pt_site', 'Website', { followUpPrompt: 'Enter your website link:' }),
      opt('pt_social', 'Social media', { followUpPrompt: 'Enter links to your social media profiles:' }),
      opt('pt_2gis', 'Local directory profile', { followUpPrompt: 'Enter the link to your local directory profile:' }),
      opt('pt_ya_business', 'Google Business Profile', { followUpPrompt: 'Enter the link to your Google Business Profile:' }),
      opt('pt_ya_maps', 'Google Maps', { followUpPrompt: 'Enter the link to your Google Maps listing:' }),
      opt('pt_ya_services', 'Service marketplaces', { followUpPrompt: 'Enter the link to your marketplace profile:' }),
      opt('pt_none', 'No website or other channels yet', { exclusive: true }),
      opt('pt_unknown', 'Not sure, need a recommendation', { exclusive: true }),
      opt('pt_other', 'Other', { followUpPrompt: 'Enter what exactly you would like to promote:' }),
      opt('pt_done', '✅ Done', { isDoneButton: true }),
    ],
  },
  {
    id: 'promo_types',
    sectionTitle: 'Promotion Types',
    type: 'multi_choice',
    saveKey: 'promo_types',
    defaultNextStepId: 'promo_current',
    text: 'Which types of promotion are you interested in?\nYou can select multiple options.',
    options: [
      opt('ptype_direct', 'Search Ads (Google Ads / PPC)'),
      opt('ptype_2gis', 'Local directory ads'),
      opt('ptype_ya_business', 'Google Business Profile ads'),
      opt('ptype_ya_maps', 'Maps advertising'),
      opt('ptype_ya_services', 'Service marketplace ads'),
      opt('ptype_social', 'Social media advertising'),
      opt('ptype_seo', 'SEO promotion'),
      opt('ptype_unknown', 'Not sure, need a recommendation', { exclusive: true }),
      opt('ptype_other', 'Other', { followUpPrompt: 'Specify what kind of promotion you are interested in:' }),
      opt('ptype_done', '✅ Done', { isDoneButton: true }),
    ],
  },
  {
    // S13 / D7: options 4–5 also have text input prompts; S41: options 6–7 are mutually exclusive with the rest
    id: 'promo_current',
    sectionTitle: 'Current Promotion',
    type: 'multi_choice',
    saveKey: 'promo_current',
    defaultNextStepId: 'promo_helped',
    text: 'Are you currently running any promotion?\nYou can select multiple options.',
    options: [
      opt('pcur_paid', 'Yes, paid advertising', {
        followUpPrompt: 'Please specify which ones (e.g., Google Ads, Meta Ads, LinkedIn):',
      }),
      opt('pcur_seo', 'Yes, SEO promotion'),
      opt('pcur_social', 'Yes, via social media'),
      opt('pcur_unsure', 'Yes, but not sure what exactly', { followUpPrompt: 'Describe what you are currently doing:' }),
      opt('pcur_past', 'Promoted before, but not now', { followUpPrompt: 'Describe how you promoted previously:' }),
      opt('pcur_never', 'Never promoted before, need help', { exclusive: true }),
      opt('pcur_consult', 'Hard to say, need a consultation', { exclusive: true }),
      opt('pcur_done', '✅ Done', { isDoneButton: true }),
    ],
  },
  {
    // PDF: shown only if one of the first five options was selected; otherwise straight to contacts (D9)
    id: 'promo_helped',
    sectionTitle: 'Previous Promotion Help',
    type: 'multi_choice',
    saveKey: 'promo_helped',
    defaultNextStepId: 'promo_format',
    condition: { dependsOnKey: 'promo_current', allowedOptionIds: ALREADY_PROMOTING, skipToStepId: 'final_name' },
    text: 'Has anyone helped you with promotion before?\nYou can select multiple options.',
    options: [
      opt('phelp_no', 'No, never hired anyone', { exclusive: true }),
      opt('phelp_yandex', 'Yes, ad platform specialists helped'),
      opt('phelp_marketers', 'Yes, worked with marketers / SEO specialists'),
      opt('phelp_other', 'Other', { followUpPrompt: 'Describe who helped you:' }),
      opt('phelp_done', '✅ Done', { isDoneButton: true }),
    ],
  },
  {
    id: 'promo_format',
    sectionTitle: 'Engagement Format',
    type: 'single_choice',
    saveKey: 'promo_format',
    defaultNextStepId: 'promo_geo',
    text: 'Are you interested in a one-time setup or ongoing management?',
    options: [
      opt('pfmt_both', 'Both setup and ongoing management'),
      opt('pfmt_once', 'One-time setup only'),
      opt('pfmt_consult', 'Need a consultation'),
      opt('pfmt_other', 'Other', { followUpPrompt: 'Specify your request:' }),
    ],
  },
  {
    // D8 [ADAPTATION]: city, regions, and countries are clarified via follow-up text input
    id: 'promo_geo',
    sectionTitle: 'Geography',
    type: 'single_choice',
    saveKey: 'promo_geo',
    defaultNextStepId: 'promo_goals',
    text: 'Target geography:',
    options: [
      opt('pgeo_city', 'Single city', { followUpPrompt: 'Enter the city:' }),
      opt('pgeo_regions', 'Multiple regions', { followUpPrompt: 'List the regions:' }),
      opt('pgeo_russia', 'Nationwide'),
      opt('pgeo_world', 'International', { followUpPrompt: 'Specify the countries or regions:' }),
    ],
  },
  {
    // D6 / S14: single choice, "All of the above" is a regular option
    id: 'promo_goals',
    sectionTitle: 'Advertising Goals',
    type: 'single_choice',
    saveKey: 'promo_goals',
    defaultNextStepId: 'promo_link',
    text: 'What are your advertising goals?',
    options: [
      opt('pgoal_leads', 'Leads'),
      opt('pgoal_calls', 'Phone calls'),
      opt('pgoal_sales', 'Sales'),
      opt('pgoal_traffic', 'More traffic'),
      opt('pgoal_all', 'All of the above'),
    ],
  },
  {
    // S16 + S39: PDF text in "we" voice; S42: clients without a site are not blocked by a mandatory link
    id: 'promo_link',
    sectionTitle: 'Link for Analysis',
    type: 'text_input',
    saveKey: 'promo_link',
    defaultNextStepId: 'final_name',
    text: 'Leave your website link so we can analyze it.',
    options: [opt('plink_skip', 'Skip — no website or link already shared above')],
  },
];

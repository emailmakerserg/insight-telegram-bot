import type { StepNode } from '../../types/bot.types.js';
import { sphereOptions } from '../spheres.js';
import { opt } from '../stepBuilders.js';

// Fresh objects per step so spreadsheet label overrides never leak into neighboring steps
const yesNo = () => [opt('yes', 'Yes'), opt('no', 'No')];

// Branch 1 "Order a new website", PDF pp. 3–18: site type selection and three sub-branches up to the sections hub.
// Hybrid reuses the Products steps (D10); the hub, design, and reference steps live in sectionsHub.ts.
export const newSiteSteps: StepNode[] = [
  {
    id: 'order_type',
    sectionTitle: 'What to Feature on the Site',
    type: 'single_choice',
    saveKey: 'order_type',
    text: 'What would you like to feature on your website?',
    options: [
      opt('ot_prod', 'Products', { nextStepId: 'prod_payment', setSubBranch: 'products' }),
      opt('ot_srv', 'Services', { nextStepId: 'srv_sphere', setSubBranch: 'services' }),
      opt('ot_hyb', 'Products & Services', { nextStepId: 'hyb_priority', setSubBranch: 'hybrid' }),
      opt('ot_other', 'Other (enter manually)', {
        nextStepId: 'site_sections_hub',
        followUpPrompt: 'Describe what you plan to feature on the website:',
      }),
    ],
  },

  // ── 1A. Products (and hybrid after industry selection) ────────────────
  {
    id: 'prod_payment',
    sectionTitle: 'Online Payments',
    type: 'single_choice',
    saveKey: 'prod_payment',
    defaultNextStepId: 'prod_delivery',
    text: 'Do you need online payment integration?\nFor registered businesses and sole proprietors.',
    options: yesNo(),
  },
  {
    id: 'prod_delivery',
    sectionTitle: 'Shipping Calculation',
    type: 'single_choice',
    saveKey: 'prod_delivery',
    defaultNextStepId: 'prod_erp',
    text: 'Do you need shipping cost calculation?\nUPS, FedEx, DHL, postal services, etc.',
    options: yesNo(),
  },
  {
    id: 'prod_erp',
    sectionTitle: 'Inventory Management',
    type: 'single_choice',
    saveKey: 'prod_erp',
    defaultNextStepId: 'prod_crm',
    text: 'Integration with inventory / ERP systems (SAP, QuickBooks, NetSuite, etc.)?',
    options: yesNo(),
  },
  {
    id: 'prod_crm',
    sectionTitle: 'Integrations (Products)',
    type: 'single_choice',
    saveKey: 'prod_crm',
    defaultNextStepId: 'prod_features',
    text: 'Integration with other services (CRM, live chat, etc.)?',
    options: yesNo(),
  },
  {
    // S3: refined button labels ([ADAPTATION])
    id: 'prod_features',
    sectionTitle: 'Store Features',
    type: 'multi_choice',
    saveKey: 'prod_features',
    defaultNextStepId: 'prod_variations',
    text: 'Which features do you need?\nYou can select multiple.',
    options: [
      opt('pf_newsletter', 'Newsletter subscription'),
      opt('pf_coupons', 'Coupons / promo codes'),
      opt('pf_account', 'Customer account'),
      opt('pf_one_click', '1-click checkout'),
      opt('pf_search', 'Product search'),
      opt('pf_quiz', 'Product finder quiz'),
      opt('pf_chat', 'Live chat consultant'),
      opt('pf_calc', 'Calculator'),
      opt('pf_geo', 'City / language selector'),
      opt('pf_other', 'Other (enter manually)', { followUpPrompt: 'Describe which features you need:' }),
      opt('pf_done', '✅ Done', { isDoneButton: true }),
    ],
  },
  {
    id: 'prod_variations',
    sectionTitle: 'Product Variations',
    type: 'multi_choice',
    saveKey: 'prod_variations',
    defaultNextStepId: 'prod_count',
    text: 'Will your products have variations?\nYou can select multiple.',
    options: [
      opt('pv_none', 'No', { exclusive: true }),
      opt('pv_color', 'Color'),
      opt('pv_size', 'Size'),
      opt('pv_weight', 'Weight'),
      opt('pv_volume', 'Volume'),
      opt('pv_material', 'Material'),
      opt('pv_other', 'Other (enter manually)', { followUpPrompt: 'Specify which variations:' }),
      opt('pv_done', '✅ Done', { isDoneButton: true }),
    ],
  },
  {
    id: 'prod_count',
    sectionTitle: 'Number of Products',
    type: 'single_choice',
    saveKey: 'prod_count',
    defaultNextStepId: 'prod_import',
    text: 'How many products do you plan to list?',
    options: [
      opt('pc_100', 'Up to 100'),
      opt('pc_1k', '100 – 1,000'),
      opt('pc_10k', '1,000 – 10,000'),
      opt('pc_more', 'More than 10,000'),
    ],
  },
  {
    id: 'prod_import',
    sectionTitle: 'Product Data Import',
    type: 'single_choice',
    saveKey: 'prod_import',
    defaultNextStepId: 'site_sections_hub',
    text: 'How will you provide the product information?',
    options: [
      opt('pi_excel', 'I will fill in your Excel template'),
      opt('pi_file', 'I already have a ready export file'),
      opt('pi_parse', 'Needs to be scraped from another site'),
      opt('pi_unknown', 'Not sure yet'),
    ],
  },

  // ── 1B. Services ──────────────────────────────────────────────────────
  {
    id: 'srv_sphere',
    sectionTitle: 'Service Industry',
    type: 'single_choice',
    saveKey: 'srv_sphere',
    defaultNextStepId: 'srv_structure',
    text: 'What industry do you work in?\nSelect the industry where you provide services:',
    options: sphereOptions(),
  },
  {
    id: 'srv_structure',
    sectionTitle: 'Website Structure',
    type: 'single_choice',
    saveKey: 'srv_structure',
    defaultNextStepId: 'srv_content',
    text: 'What website structure are you considering?\nThis affects functionality and cost.',
    options: [
      opt('ss_landing', 'Single-page website (landing page)'),
      opt('ss_multi', 'Multi-page website'),
      opt('ss_budget', 'Depends on the budget'),
      opt('ss_consult', 'Not sure, need a consultation'),
    ],
  },
  {
    id: 'srv_content',
    sectionTitle: 'Website Content',
    type: 'multi_choice',
    saveKey: 'srv_content',
    defaultNextStepId: 'srv_payment',
    text: 'Do you have content ready for the website?\nSelect everything you already have or need:',
    options: [
      opt('sc_all', 'I have all texts and materials'),
      opt('sc_partial', 'Partially ready, need help curating'),
      opt('sc_copy', 'Need original copywriting'),
      opt('sc_images', 'Need image selection'),
      opt('sc_discuss', 'Not sure, need to discuss'),
      opt('sc_other', 'Other', { followUpPrompt: 'Describe what content you have and in what format:' }),
      opt('sc_done', '✅ Done', { isDoneButton: true }),
    ],
  },
  {
    id: 'srv_payment',
    sectionTitle: 'Online Payments',
    type: 'single_choice',
    saveKey: 'srv_payment',
    defaultNextStepId: 'srv_crm',
    text: 'Do you need online payment integration?\nFor registered businesses and sole proprietors.',
    options: yesNo(),
  },
  {
    id: 'srv_crm',
    sectionTitle: 'Integrations (Services)',
    type: 'single_choice',
    saveKey: 'srv_crm',
    defaultNextStepId: 'srv_popups',
    text: 'Integration with other services (CRM, live chat, etc.)?',
    options: yesNo(),
  },
  {
    id: 'srv_popups',
    sectionTitle: 'Pop-up Windows',
    type: 'single_choice',
    saveKey: 'srv_popups',
    defaultNextStepId: 'site_sections_hub',
    text:
      'Do you need pop-up windows?\n' +
      'They can make long pages easier to read or open when clicking "Learn more".',
    options: [
      opt('pu_callback', 'Yes, callback request pop-ups'),
      opt('pu_prices', 'Yes, pop-ups with service details/pricing (specify how many)', {
        followUpPrompt: 'How many pop-ups do you need and what should they show?',
      }),
      opt('pu_consult', 'Need a consultation, not sure what this is'),
      opt('pu_unsure', 'I know what they are, but not sure if I need them'),
    ],
  },

  // ── 1C. Products & Services ───────────────────────────────────────────
  {
    id: 'hyb_priority',
    sectionTitle: 'Website Priority',
    type: 'single_choice',
    saveKey: 'hyb_priority',
    defaultNextStepId: 'hyb_sphere',
    text: 'What will be the main priority?',
    options: [
      opt('hp_goods', 'Product catalog'),
      opt('hp_services', 'Service catalog'),
      opt('hp_equal', 'Roughly equal'),
      opt('hp_unknown', 'Not sure — need advice'),
    ],
  },
  {
    id: 'hyb_sphere',
    sectionTitle: 'Business Industry',
    type: 'single_choice',
    saveKey: 'hyb_sphere',
    defaultNextStepId: 'prod_payment',
    text: 'What industry do you work in?\nSelect the industry where you provide services:',
    options: sphereOptions(),
  },
];

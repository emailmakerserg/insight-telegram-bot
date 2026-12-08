import type { StepNode, StepOption } from '../../types/bot.types.js';
import { opt } from '../stepBuilders.js';

const HUB = 'site_sections_hub';

// S7 [ADAPTATION]: a single return button inside each subcategory also saves selections
function subCategory(id: string, title: string, options: StepOption[], customPrompt?: string): StepNode {
  return {
    id,
    sectionTitle: title,
    type: 'multi_choice',
    saveKey: id,
    hubParentId: HUB,
    hideBackButton: true,
    text: `${title}:\nYou can select multiple.`,
    options: [
      ...options,
      ...(customPrompt ? [opt(`${id}_custom`, '➕ Add your own option', { followUpPrompt: customPrompt })] : []),
      opt(`${id}_save`, '✅ Save and return to categories', { isDoneButton: true }),
    ],
  };
}

const ADD_PAGE = 'Enter the page you want to add:';

// Sections hub, design, and reference site — shared tail of the "New website" branch, PDF pp. 6–8, 10–12, 15–18
export const sectionsHubSteps: StepNode[] = [
  {
    id: HUB,
    sectionTitle: 'Website Sections',
    type: 'sections_hub',
    text: 'Which website sections will you need?\nChoose categories first, then refine inside each one.',
    options: [
      opt('hub_main', 'Main Pages', { subCategoryId: 'sec_main' }),
      // S5: for services, the category is "Services" without product catalog; for products, hybrid, and "Other" — "Services & Products"
      opt('hub_catalog', 'Services & Products', {
        subCategoryId: 'sec_catalog',
        visibleIf: { dependsOnKey: 'order_type', allowedOptionIds: ['ot_prod', 'ot_hyb', 'ot_other'] },
      }),
      opt('hub_services', 'Services', {
        subCategoryId: 'sec_services',
        visibleIf: { dependsOnKey: 'order_type', allowedOptionIds: ['ot_srv'] },
      }),
      opt('hub_trust', 'Trust & Reviews', { subCategoryId: 'sec_trust' }),
      opt('hub_portfolio', 'Portfolio & Projects', { subCategoryId: 'sec_portfolio' }),
      opt('hub_legal', 'Legal Information', { subCategoryId: 'sec_legal' }),
      opt('hub_other', '➕ Other', { followUpPrompt: 'Describe what other pages you need:' }),
      // S8: PDF reply after "Done"
      opt('hub_done', '✅ Done', {
        isDoneButton: true,
        nextStepId: 'design_style',
        replyText: 'Thank you! Moving on to the next question.',
      }),
    ],
  },
  subCategory('sec_main', 'Main Pages', [
    opt('main_about', 'About Company / About Me'),
    opt('main_contacts', 'Contacts'),
    opt('main_prices', 'Pricing / Rate Card'),
    opt('main_promo', 'Promotions'),
    opt('main_delivery', 'Shipping & Payment'),
    opt('main_faq', 'FAQ — Frequently Asked Questions'),
  ], ADD_PAGE),
  subCategory('sec_catalog', 'Services & Products', [
    opt('cat_services', 'Services'),
    opt('cat_goods', 'Products (if you have a catalog)'),
    opt('cat_certs', 'Certificates'),
    opt('cat_brands', 'Brands / Labels'),
    opt('cat_jobs', 'Careers'),
  ], ADD_PAGE),
  subCategory('sec_services', 'Services', [
    opt('svc_services', 'Services'),
    opt('svc_certs', 'Certificates'),
    opt('svc_brands', 'Brands / Labels'),
    opt('svc_jobs', 'Careers'),
  ], ADD_PAGE),
  subCategory('sec_trust', 'Trust & Reviews', [
    opt('trust_benefits', 'Key Benefits'),
    opt('trust_reviews', 'Reviews'),
    opt('trust_partners', 'Partners / Collaboration'),
    opt('trust_news', 'News / Articles'),
  ], ADD_PAGE),
  subCategory('sec_portfolio', 'Portfolio & Projects', [
    opt('pf_projects', 'Our Projects'),
    opt('pf_works', 'Completed Works / Cases'),
    opt('pf_gallery', 'Photo Gallery'),
  ], ADD_PAGE),
  subCategory('sec_legal', 'Legal Information', [
    opt('legal_privacy', 'Privacy Policy'),
    opt('legal_terms', 'Terms of Use'),
    opt('legal_offer', 'Public Offer Agreement'),
  ]),
  {
    // S40 [ADAPTATION]: in the PDF, the "Services" branch skips this question — here it is shared across all branches
    id: 'design_style',
    sectionTitle: 'Design',
    type: 'single_choice',
    saveKey: 'design_style',
    defaultNextStepId: 'hyb_flows',
    text: 'Any preferences regarding style and design?',
    options: [
      opt('ds_custom', 'Full custom design + logo'),
      opt('ds_logo_only', 'Logo only, you propose the rest'),
      opt('ds_has_logo', 'I have a logo, need design to match it'),
      opt('ds_modern', 'Just clean, modern, and attractive'),
      opt('ds_template', 'A template works, budget is limited'),
      opt('ds_consult', 'I would like a consultation'),
    ],
  },
  {
    // Only for "Products & Services" (PDF p. 18); all others jump straight to site_reference
    id: 'hyb_flows',
    sectionTitle: '"Buy" and "Order" Flows',
    type: 'single_choice',
    saveKey: 'hyb_flows',
    defaultNextStepId: 'site_reference',
    condition: { dependsOnKey: 'order_type', allowedOptionIds: ['ot_hyb'], skipToStepId: 'site_reference' },
    text: 'Do you need separate flows for "buy a product" and "order a service"?',
    options: [
      opt('hf_two', 'Yes, two separate pages'),
      opt('hf_one', 'No, everything in one system'),
      opt('hf_unsure', 'Not sure'),
    ],
  },
  {
    // S10: PDF question without "or ready spec"; spec file is accepted in response to "I have a detailed spec"
    id: 'site_reference',
    sectionTitle: 'Reference Site / Spec',
    type: 'single_choice',
    saveKey: 'site_reference',
    allowFileUpload: true,
    defaultNextStepId: 'final_name',
    text: 'Is there an example website that you like?',
    options: [
      opt('sr_yes', 'Yes, I have one', { followUpPrompt: 'Send the website link and tell us what you like about it:' }),
      opt('sr_help', 'No, I need help with examples'),
      opt('sr_spec', 'I have a detailed specification', {
        followUpPrompt: 'Attach the specification file to your message (paperclip 📎) or send a link to the document:',
      }),
      opt('sr_other', 'Other', { followUpPrompt: 'Describe what examples you have and in what format:' }),
    ],
  },
];

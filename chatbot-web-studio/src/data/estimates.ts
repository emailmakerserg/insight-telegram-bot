import type { AnswerMatch, EstimateRule } from '../types/bot.types.js';

const answer = (dependsOnKey: string, ...allowedOptionIds: string[]): AnswerMatch => ({ dependsOnKey, allowedOptionIds });

// D11: timelines and scope of work only, no pricing — no rate card. Project duration = base rule + add-ons.
// Default numbers are studio guidelines; the client edits them in the "Timeline Estimates" sheet.
export const defaultEstimates: EstimateRule[] = [
  // ── New website: base rules, exactly one per project ──────────────────
  { id: 'shop', title: 'Online Store', when: { subBranch: 'products' }, minDays: 20, maxDays: 30,
    work: 'Product catalog, shopping cart, and checkout' },
  { id: 'hybrid', title: 'Website with Product & Service Catalog', when: { subBranch: 'hybrid' }, minDays: 25, maxDays: 35,
    work: 'Product catalog, service pages, shopping cart, and inquiry forms' },
  { id: 'landing', title: 'Service Landing Page', when: { subBranch: 'services', answer: answer('srv_structure', 'ss_landing') },
    minDays: 7, maxDays: 12, work: 'Single-page website with a lead capture form' },
  { id: 'services_site', title: 'Service Website',
    when: { subBranch: 'services', answer: answer('srv_structure', 'ss_multi', 'ss_budget', 'ss_consult') },
    minDays: 12, maxDays: 20, work: 'Multi-page service website' },
  { id: 'custom_site', title: 'Custom Website', when: { branch: 'new_site', answer: answer('order_type', 'ot_other') },
    minDays: 10, maxDays: 20, work: 'Custom structure and pages tailored to your goals' },

  // ── New website: add-ons ──────────────────────────────────────────────
  { id: 'payment', when: { answer: answer('prod_payment', 'yes') }, minDays: 2, maxDays: 3, work: 'Online payments' },
  { id: 'payment_srv', when: { answer: answer('srv_payment', 'yes') }, minDays: 2, maxDays: 3, work: 'Online payments' },
  { id: 'delivery', when: { answer: answer('prod_delivery', 'yes') }, minDays: 3, maxDays: 5,
    work: 'Shipping calculation (UPS, FedEx, etc.)' },
  { id: 'erp', when: { answer: answer('prod_erp', 'yes') }, minDays: 5, maxDays: 10, work: 'Inventory / ERP integration' },
  { id: 'crm', when: { answer: answer('prod_crm', 'yes') }, minDays: 2, maxDays: 4, work: 'CRM and live chat integration' },
  { id: 'crm_srv', when: { answer: answer('srv_crm', 'yes') }, minDays: 2, maxDays: 4, work: 'CRM and live chat integration' },
  { id: 'big_catalog', when: { answer: answer('prod_count', 'pc_10k', 'pc_more') }, minDays: 3, maxDays: 5,
    work: 'Large catalog import' },
  { id: 'parsing', when: { answer: answer('prod_import', 'pi_parse') }, minDays: 3, maxDays: 5,
    work: 'Product migration from another website' },
  { id: 'copywriting', when: { answer: answer('srv_content', 'sc_copy') }, minDays: 3, maxDays: 5,
    work: 'Original website copywriting' },
  { id: 'design_custom', when: { answer: answer('design_style', 'ds_custom') }, minDays: 5, maxDays: 10,
    work: 'Custom design and logo' },
  { id: 'design_logo', when: { answer: answer('design_style', 'ds_logo_only', 'ds_has_logo') }, minDays: 3, maxDays: 5,
    work: 'Design and brand identity' },

  // ── Website revamp ────────────────────────────────────────────────────
  { id: 'revamp', title: 'Website Revamp', when: { branch: 'revamp' }, minDays: 3, maxDays: 5,
    work: 'Website audit and agreement on the improvement list' },
  { id: 'redesign', when: { answer: answer('revamp_tasks', 'rt_visual') }, minDays: 5, maxDays: 10, work: 'Redesign' },
  { id: 'fixes', when: { answer: answer('revamp_tasks', 'rt_layout', 'rt_bugs', 'rt_pages') }, minDays: 2, maxDays: 5,
    work: 'Bug fixes, layout, and structure updates' },
  { id: 'new_features', when: { answer: answer('revamp_tasks', 'rt_features') }, minDays: 3, maxDays: 7,
    work: 'New functionality' },
  { id: 'migration', when: { answer: answer('revamp_tasks', 'rt_migrate') }, minDays: 10, maxDays: 15,
    work: 'Website migration to another platform' },

  // ── Promotion ─────────────────────────────────────────────────────────
  { id: 'promo', title: 'Ad Campaign Setup', when: { branch: 'promo' }, minDays: 3, maxDays: 5,
    work: 'Analysis, setup, and launch of ad campaigns' },
  { id: 'seo', when: { answer: answer('promo_types', 'ptype_seo') }, minDays: 0, maxDays: 0,
    work: 'SEO promotion: first results in 2–3 months' },
  { id: 'promo_support', when: { answer: answer('promo_format', 'pfmt_both') }, minDays: 0, maxDays: 0,
    work: 'Monthly management and reporting' },
];

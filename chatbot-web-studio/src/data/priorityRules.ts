import type { AnswerMatch, PriorityRule } from '../types/bot.types.js';

const answer = (dependsOnKey: string, ...allowedOptionIds: string[]): AnswerMatch => ({ dependsOnKey, allowedOptionIds });

// Lead priority for the manager: total weight ≥ 2 — hot, ≤ −2 — needs consultation, otherwise normal.
// Reasons appear on the lead card so the manager sees why a lead was tagged that way.
export const defaultPriorityRules: PriorityRule[] = [
  // Readiness: the client has materials and a clear goal
  { id: 'spec_file', when: { hasFile: true }, weight: 1, reason: 'sent a specification file' },
  { id: 'reference', when: { answer: answer('site_reference', 'sr_yes', 'sr_spec') }, weight: 1, reason: 'has a reference site or specification' },
  { id: 'revamp_link', when: { filled: 'revamp_link' }, weight: 1, reason: 'provided website link' },
  { id: 'promo_link', when: { filled: 'promo_link' }, weight: 1, reason: 'provided link for analysis' },
  { id: 'promo_site', when: { answer: answer('promo_targets', 'pt_site') }, weight: 1, reason: 'has a website to promote' },
  { id: 'access', when: { answer: answer('revamp_access', 'ra_all') }, weight: 1, reason: 'has full website access' },
  { id: 'content', when: { answer: answer('srv_content', 'sc_all') }, weight: 1, reason: 'website content is ready' },
  { id: 'design', when: { answer: answer('design_style', 'ds_custom', 'ds_has_logo') }, weight: 1, reason: 'clear design request' },
  { id: 'support', when: { answer: answer('promo_format', 'pfmt_both') }, weight: 1, reason: 'needs ongoing management' },

  // Uncertainty: the client needs a consultation first
  { id: 'structure_unsure', when: { answer: answer('srv_structure', 'ss_budget', 'ss_consult') }, weight: -1,
    reason: 'undecided on site structure' },
  { id: 'design_unsure', when: { answer: answer('design_style', 'ds_consult') }, weight: -1, reason: 'needs design consultation' },
  { id: 'no_reference', when: { answer: answer('site_reference', 'sr_help') }, weight: -1, reason: 'needs help with examples' },
  { id: 'priority_unsure', when: { answer: answer('hyb_priority', 'hp_unknown') }, weight: -1, reason: 'unsure about main priority' },
  { id: 'import_unsure', when: { answer: answer('prod_import', 'pi_unknown') }, weight: -1, reason: 'unsure how to transfer products' },
  { id: 'cms_unknown', when: { answer: answer('revamp_cms', 'rc_unknown') }, weight: -1, reason: 'does not know website platform' },
  { id: 'needs_advice', when: { answer: answer('revamp_tasks', 'rt_advice') }, weight: -1, reason: 'needs specialist recommendations' },
  { id: 'no_access', when: { answer: answer('revamp_access', 'ra_lost', 'ra_none') }, weight: -1, reason: 'no website access' },
  { id: 'no_channels', when: { answer: answer('promo_targets', 'pt_none', 'pt_unknown') }, weight: -1, reason: 'no channels to promote yet' },
  { id: 'promo_unknown', when: { answer: answer('promo_types', 'ptype_unknown') }, weight: -1, reason: 'unsure which ad type is needed' },
  { id: 'never_promoted', when: { answer: answer('promo_current', 'pcur_never', 'pcur_consult') }, weight: -1,
    reason: 'has never promoted before' },
  { id: 'format_unsure', when: { answer: answer('promo_format', 'pfmt_consult') }, weight: -1, reason: 'needs consultation on format' },
];

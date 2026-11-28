// candidate-profile.mjs — the one place that turns config/profile.yml into the
// flat candidate object every consumer of the form engine expects.
//
// This used to live as a private function inside autofill.mjs. Extracting it
// matters for correctness, not tidiness: a diagnostic that reads the raw YAML
// instead of this object sees `undefined` for every camelCase field (`phone`,
// `github`, `sponsorshipRequired`, `city`, …) and reports phantom gaps — and,
// worse, phantom WRONG answers, because a resolver that returns `undefined`
// silently falls through to a different tier that then answers a different
// question. One builder, used by autofill.mjs and by every test/diagnostic,
// removes that whole class of false signal.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load as loadYaml } from 'js-yaml';

/**
 * Flatten a parsed profile.yml into the candidate object.
 * @param {object} config parsed YAML
 */
export function buildCandidateProfile(config = {}) {
  const c = config.candidate || {};
  const d = c.demographics || {};
  const policy = config.compensation?.salary_form_policy || {};
  const location = config.location || {};
  const fullName = c.full_name || '';
  const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    fullName, firstName: nameParts[0] || '', lastName: nameParts.slice(1).join(' '),
    title: c.title || 'Software Engineer',
    email: c.email || '', phone: c.phone || '', linkedin: c.linkedin || '', github: c.github || '',
    city: c.city || '', state: c.state || '', country: c.country || location.country || '', address: c.address || '',
    postalCode: String(c.postal_code || c.postalCode || c.pin_code || c.pincode || c.zip || '560037'),
    resumePath: c.resume_path || '', portfolioUrl: c.portfolio_url || '', pronouns: d.pronouns || '', pronunciation: d.name_pronunciation || '',
    currentCompany: c.current_company || '', languages: Array.isArray(c.languages) ? c.languages : [],
    gender: d.gender || '', genderIdentity: d.gender_identity || '', transgender: d.transgender || '',
    disability: d.disability || '', neurodivergent: d.neurodivergent || '', ethnicity: d.ethnicity || '',
    race: d.race || '', hispanicLatino: d.hispanic_latino ?? d.hispanicLatino ?? '',
    sexualOrientation: d.sexual_orientation || '', veteranStatus: d.veteran_status || '',
    relocationPreference: location.onsite_availability || location.relocation || config.compensation?.location_flexibility || '',
    relocationWilling: location.relocation_willingness === true
      || /^yes\b/i.test(String(location.relocation || ''))
      || /^yes\b/i.test(String(location.onsite_availability || '')),
    yoe: String(d.years_of_experience ?? ''), noticePeriod: d.notice_period || '',
    previouslyEmployed: d.previously_employed || '', nonCompete: d.non_compete || '', referralSource: d.referral_source || '',
    sponsorshipRequired: Boolean(location.needs_sponsorship || config.form_answers?.require_sponsorship === 'Yes'),
    alwaysAuthorizedToWork: Boolean(location.always_authorized || location.work_authorization_always_yes || config.form_answers?.always_authorized_to_work),
    blindlyAcceptTerms: Boolean(config.application_authorizations?.blindly_accept_all_terms || config.application_authorizations?.accept_all_terms_and_conditions),
    authorizedIn: location.authorized_in || [],
    salaryDefault: String(policy.international_default_numeric || ''), salaryIndiaDefault: String(policy.india_default_numeric || ''),
    salaryText: policy.text_default || '',
    approvedLegalAcknowledgements: Array.isArray(config.application_authorizations?.legal_acknowledgements)
      ? config.application_authorizations.legal_acknowledgements : [],
    // Candidate instruction (2026-11-06): "agree to all their terms and
    // conditions". Turns the per-company approval list into a blanket for
    // AGREEMENTS only — see approvedLegalAcknowledgementOptions() for the two
    // guards (an unambiguous affirmative option, and exactly one of them).
    blanketLegalConsent: config.application_authorizations?.legal_acknowledgements_all_companies === true,
    explicitFormAnswers: Array.isArray(config.application_answers) ? config.application_answers : [],
    authorizeRequiredSubmissionTerms: config.application_authorizations?.required_submission_terms?.all_companies === true,
    raw: config,
  };
}

/**
 * Read and flatten config/profile.yml from a career-ops data root.
 * @param {string} dataRoot
 */
export function loadCandidateProfile(dataRoot) {
  const path = resolve(dataRoot, 'config/profile.yml');
  if (!existsSync(path)) throw new Error(`Candidate profile is missing: ${path}`);
  const config = loadYaml(readFileSync(path, 'utf8')) || {};
  return buildCandidateProfile(config);
}

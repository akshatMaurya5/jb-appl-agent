// form-answer-engine.mjs — the category-driven replacement for autofill.mjs's
// hardcoded ~90-branch answerFor chain.
//
// Ladder (per the approved autonomous-apply plan):
//   1. Explicit per-company application_answers from config/profile.yml.
//   2. Category deterministic: classify the question against
//      templates/form-categories.yml, then resolve the answer from the
//      profile (answerPolicy) or a contextual resolver below. Sensitive and
//      eligibility categories never leave this tier for an LLM.
//   3. FAQ similarity (lib/application-faq.mjs tiers).
// Tier 4 — the native sub-agent — stays with the caller (autofill.mjs's
// planner flow), because dispatch is host-CLI specific (Phase 7).
import { loadCategoryTaxonomy, classifyQuestion, answerPolicy, dotPathGet, aliasesFor, getCategory } from './form-categories.mjs';
import { findFaqMatch } from './application-faq.mjs';
import { normalize } from './autofill-form-utils.mjs';
import { educationFacts } from './education-facts.mjs';
import { localToday } from './local-today.mjs';

let cachedTaxonomy = null;

export function taxonomyFor(profile = null) {
  if (!cachedTaxonomy) {
    const overrides = profile?.raw?.form_categories ?? profile?.form_categories;
    cachedTaxonomy = loadCategoryTaxonomy({ profile: overrides ? { form_categories: overrides } : undefined });
  }
  return cachedTaxonomy;
}

export function classify(context, profile = null) {
  return classifyQuestion(context, taxonomyFor(profile)).id;
}

// Option aliases of the question's classified category — fed to the option
// matcher so profile answers match wording variants on the live form.
export function optionAliasesFor(context, profile = null) {
  const taxonomy = taxonomyFor(profile);
  const category = classifyQuestion(context, taxonomy);
  if (!category?.id) return [];
  return aliasesFor(getCategory(taxonomy, category.id));
}

// ---------------------------------------------------------------------------
// Tier 1 — explicit per-company answers
// ---------------------------------------------------------------------------
export function explicitApplicationAnswer(context, target, profile) {
  const company = normalize(target?.company || target?.name || '');
  const field = normalize(context);
  const answers = Array.isArray(profile?.raw?.application_answers)
    ? profile.raw.application_answers : (Array.isArray(profile?.explicitFormAnswers) ? profile.explicitFormAnswers : []);
  const matches = answers.filter(item =>
    normalize(item?.company) === company && normalize(item?.field_label) &&
    field.includes(normalize(item.field_label)) && typeof item.answer === 'string'
  );
  return matches.length === 1 ? matches[0].answer : '';
}

// ---------------------------------------------------------------------------
// Helpers carried over from the old answerFor chain
// ---------------------------------------------------------------------------
function rawConfig(profile) { return profile?.raw ?? profile ?? {}; }
function formAnswer(profile, key) { return rawConfig(profile)?.form_answers?.[key] ?? ''; }
function rawDemo(profile, key) { return rawConfig(profile)?.candidate?.demographics?.[key] ?? ''; }

function urlValue(s) { return s ? (/^https?:\/\//i.test(s) ? s : `https://${s}`) : ''; }

function yesNoExplanation(answer, detail, context) {
  if (!/\b(?:yes\s*\/\s*no|yes or no|explain|explanation|briefly explain|in 1|one sentence|2 sentences)\b/i.test(context)) return answer;
  return `${answer}. ${detail}`;
}

function countryHint(text) {
  const t = normalize(text);
  const known = [
    ['India', /\bindia\b/], ['United States', /\b(united states|usa|us)\b/],
    ['United Kingdom', /\b(united kingdom|uk|britain|england|scotland|wales)\b/],
    ['Germany', /\bgermany\b/], ['France', /\bfrance\b/], ['Netherlands', /\b(netherlands|holland)\b/],
    ['Australia', /\baustralia\b/], ['United Arab Emirates', /\b(uae|united arab emirates)\b/],
    ['Switzerland', /\bswitzerland\b/], ['Spain', /\bspain\b/], ['Ireland', /\bireland\b/],
    ['Hong Kong', /\bhong kong\b/], ['Singapore', /\bsingapore\b/], ['China', /\bchina\b/],
    ['Japan', /\bjapan\b/], ['Thailand', /\bthailand\b/], ['New Zealand', /\bnew zealand\b/],
    ['Sweden', /\bsweden\b/], ['Norway', /\bnorway\b/], ['Denmark', /\bdenmark\b/],
    ['Belgium', /\bbelgium\b/], ['Austria', /\baustria\b/], ['Italy', /\bitaly\b/],
    ['Portugal', /\bportugal\b/], ['Poland', /\bpoland\b/], ['Finland', /\bfinland\b/],
    ['Canada', /\bcanada\b/], ['Brazil', /\bbrazil\b/], ['Mexico', /\bmexico\b/],
    ['South Korea', /\b(south korea|republic of korea)\b/], ['Taiwan', /\btaiwan\b/],
    ['Malaysia', /\bmalaysia\b/], ['Indonesia', /\bindonesia\b/], ['Vietnam', /\bvietnam\b/],
    ['Saudi Arabia', /\bsaudi arabia\b/], ['Qatar', /\bqatar\b/], ['Israel', /\bisrael\b/],
    ['Greece', /\bgreece\b/], ['Czechia', /\b(czechia|czech republic)\b/], ['Luxembourg', /\bluxembourg\b/],
    ['Iceland', /\biceland\b/], ['Estonia', /\bestonia\b/], ['Latvia', /\blatvia\b/], ['Lithuania', /\blithuania\b/],
  ];
  return known.find(([, pattern]) => pattern.test(t))?.[0] || '';
}

function extractLocationChoices(context) {
  const raw = String(context || '');
  const match = raw.match(/\b(?:based|located|reside|residing|resident|live|living)\s+in\s+(.+?)(?=\?|[.;]|,|\b(?:and\s+(?:are|would|can|will|able|willing)|(?:are|would|can|will)\s+you)\b|$)/i);
  if (!match) return [];
  return match[1].split(/\s+(?:or|and)\s+|[,/|]/i)
    .map(place => normalize(place.replace(/\b(?:currently|the|a|an|area|metro|greater)\b/gi, ' ')))
    .filter(Boolean);
}

function candidateLocations(profile) {
  return [profile.city, profile.state, profile.country].map(normalize).filter(Boolean);
}

// IST alone is ambiguous to an ATS select (India vs Israel), so the offset is
// spelled out; a text field and a "GMT+5:30" option then read the same thing.
function timezoneLabel(profile) {
  const tz = String(rawConfig(profile)?.location?.timezone || rawConfig(profile)?.candidate?.demographics?.timezone || '').trim();
  if (!tz) return '';
  if (/^ist$/i.test(tz)) return 'IST (UTC+5:30)';
  return tz;
}

// The technology a year-count question is about, or '' when the question is
// about experience in general. Deliberately generic: a token absent from the CV
// then stays blank instead of borrowing the total tenure.
const GENERIC_EXPERIENCE_WORDS = new Set([
  'professional', 'work', 'working', 'relevant', 'industry', 'software', 'engineering',
  'total', 'overall', 'post', 'college', 'graduate', 'hands', 'hand', 'practical',
  'commercial', 'development', 'backend', 'frontend', 'full', 'stack', 'similar',
  'related', 'prior', 'previous', 'directly', 'applicable', 'equivalent', 'real',
  'production', 'coding', 'programming', 'technical', 'years', 'year', 'experience',
]);

function techToken(context) {
  const text = String(context || '');
  // The word immediately before "experience" ("Go experience"), or the word
  // after "experience with/in/using" ("experience with Kafka"). A generic word
  // in either slot means the question is about experience in general.
  const patterns = [
    /\b([a-z][a-z0-9+.#/-]{1,20})\s+(?:experience|exp)\b/i,
    /\bexperience\s+(?:with|in|using|of)\s+([a-z][a-z0-9+.#/-]{1,20})\b/i,
  ];
  for (const pattern of patterns) {
    const token = text.match(pattern)?.[1];
    if (token && !GENERIC_EXPERIENCE_WORDS.has(token.toLowerCase())) return token;
  }
  return '';
}

function education(profile, cv) {
  const explicit = rawConfig(profile)?.candidate?.education;
  if (explicit && (explicit.university || explicit.degree || explicit.major)) return explicit;
  return educationFacts(cv);
}

// Collapse a degree name onto the level a dropdown offers. Kept deliberately
// narrow: an unrecognised degree is returned unchanged rather than promoted to
// a level the candidate may not hold.
function degreeLevel(degree) {
  const d = String(degree || '');
  if (!d) return '';
  if (/\b(?:phd|ph\.d|doctorate|doctoral)\b/i.test(d)) return 'Doctorate';
  if (/\b(?:master|m\.?tech|m\.?s|mba|m\.?sc|m\.?eng)\b/i.test(d)) return "Master's Degree";
  if (/\b(?:bachelor|b\.?tech|b\.?e|b\.?sc|undergraduate)\b/i.test(d)) return "Bachelor's Degree";
  return d;
}

// ---------------------------------------------------------------------------
// Tier 2 — contextual resolvers per category. Each returns an answer string,
// or '' to fall through to the FAQ tier. Simple profile passthroughs are
// handled by answerPolicy; these exist where the answer depends on the
// question's wording or the target posting.
// ---------------------------------------------------------------------------
// A resolver that has deliberately decided NOT to answer (a fact it cannot
// ground, an inverse-polarity question it cannot render) returns REFUSE. Without
// it, '' means "fall through to the next tier" and the category's profile key
// answers instead — which is how "years of COBOL experience" inherited the
// total tenure.
const REFUSE = Symbol('refuse');

const RESOLVERS = {
  'work-authorization': ({ context, profile, target }) => {
    // When the candidate explicitly specifies always answering yes to work authorization in location:
    if (profile.alwaysAuthorizedToWork) {
      return yesNoExplanation('Yes', 'I am legally authorized to work in this location.', context);
    }
    const t = normalize(context);
    // A country-specific right-to-work question is a FACT about current status,
    // so it is derived from authorized_in. The blanket
    // form_answers.work_authorization override used to run first, which turned
    // "Do you have the right to work in the UK?" into a Yes for an Indian
    // citizen who needs sponsorship — a false eligibility claim, and the kind
    // that gets an offer withdrawn after a background check.
    const namedCountry = countryHint(context);
    if (namedCountry) {
      const authorized = profile.authorizedIn.some(item => normalize(item) === normalize(namedCountry));
      return yesNoExplanation(authorized ? 'Yes' : 'No',
        authorized
          ? `I am authorized to work in ${namedCountry}.`
          : `I am currently authorized to work in ${profile.authorizedIn.join(', ') || profile.country}, and I would require visa sponsorship for ${namedCountry}.`,
        context);
    }
    // "This location" / "this role" defers to the posting's country, which is a
    // fact about the role — it must be resolved BEFORE the blanket override,
    // otherwise "Are you legally authorized to work in this location?" answered
    // Yes on a US posting for a candidate who needs sponsorship.
    if (/(authorized|eligible) to work in (?:this|the) location|legally (?:authorized|authorised)|right to work in (?:this|the) location/.test(t)) {
      const country = countryHint(target.location);
      if (country) {
        const authorized = profile.authorizedIn.some(item => normalize(item) === normalize(country));
        return yesNoExplanation(authorized ? 'Yes' : 'No',
          authorized
            ? `I am authorized to work in ${country}.`
            : `I am currently authorized to work in ${profile.authorizedIn.join(', ') || profile.country}, and I would require visa sponsorship for ${country}.`,
          context);
      }
      if (profile.sponsorshipRequired) return 'Yes, but I will require sponsorship now or in the future';
    }
    // No country and no posting location: the candidate's explicit policy wins.
    const explicit = formAnswer(profile, 'work_authorization');
    if (explicit) return yesNoExplanation(explicit, 'I am legally authorized to work, and I will require visa sponsorship for this role.', context);
    const country = countryHint(target.location);
    if (country) {
      const authorized = profile.authorizedIn.some(item => normalize(item) === normalize(country));
      return yesNoExplanation(authorized ? 'Yes' : 'No',
        authorized ? `I am authorized to work in ${country}.` : `I am currently authorized to work in ${profile.authorizedIn.join(', ')}, not ${country}.`, context);
    }
    return profile.sponsorshipRequired ? 'No' : 'Yes';
  },

  'visa-sponsorship': ({ context, profile, target }) => {
    const t = normalize(context);
    if (/select the type of sponsorship|h1b/.test(t)) return formAnswer(profile, 'sponsorship_type_us');
    if (/without/.test(t)) return profile.sponsorshipRequired ? 'No' : 'Yes';
    const country = countryHint(context) || countryHint(target.location);
    const answer = country === 'India' ? 'No' : profile.sponsorshipRequired ? 'Yes' : 'No';
    const place = country || 'the job location';
    return yesNoExplanation(answer,
      answer === 'Yes' ? `I would require visa sponsorship to work in ${place}.` : `I would not require visa sponsorship to work in ${place}.`, context);
  },

  'work-permit': ({ context, profile, target }) => {
    const t = normalize(context);
    const country = countryHint(context) || countryHint(target.location) || profile.country;
    const holds = normalize(country) === normalize(profile.country)
      || profile.authorizedIn.some(item => normalize(item) === normalize(country));
    // A yes/no control cannot take "I require a work pass"; only a text field
    // gets the sentence.
    const yesNo = /^(?:do|are|did|have|will)\s+(?:you|your)\b/.test(t);
    if (holds) return yesNo ? 'Yes' : 'I do not require a work pass';
    return yesNo ? 'No' : 'I require a work pass';
  },

  'citizenship-nationality': ({ context, profile }) => {
    const t = normalize(context);
    // Only an actual yes/no EU-citizen question takes the EU answer. "If you
    // are not an EU citizen, what is your citizenship?" mentions EU as
    // conditional context and asks for a country instead.
    if (/are you an?\s+eu\s+(citizen|national)\b|do you hold\s+eu/.test(t)) return formAnswer(profile, 'eu_citizen');
    if (/(additional|dual)/.test(t)) return formAnswer(profile, 'additional_citizenship');
    if (/(what|which)\b.{0,60}\b(citizenship|nationality)\b/.test(t)) {
      return profile.country === 'India' ? 'India' : profile.country;
    }
    // "Country of citizenship" asks for a country; bare nationality lists use the demonym.
    return /\bcountry\b/.test(t) ? profile.country : profile.country === 'India' ? 'Indian' : profile.country;
  },

  'relocation-willingness': ({ context, profile }) => {
    const t = normalize(context);
    const preference = normalize(profile.relocationPreference);
    // "What is your current country of residence?" asks for a country, not a
    // yes/no willingness answer.
    if (/(?:what (?:is )?your (?:current )?country|country of residence|what country do you (?:live|reside)|current (?:country|location) of residence)/.test(t)) {
      return profile.country;
    }
    if (/remain in (your )?current location/.test(t)) {
      const currentCountry = normalize(profile.country);
      const authorized = profile.authorizedIn.some(item => normalize(item) === currentCountry);
      if (authorized) return 'No';
      return profile.sponsorshipRequired ? 'Yes' : '';
    }
    // The candidate's standing stance: yes to relocating anywhere. This is a
    // WILLINGNESS answer, so a named destination does not make it a No — the
    // old code compared the destination against current residence and answered
    // "No" to "willing to relocate to Berlin?".
    if (profile.relocationWilling) return 'Yes';
    if (/(not open|unable|cannot|can t|do not|don t|no relocation)/.test(preference)) return 'No';
    if (/(open to|willing to|able to|relocation)/.test(preference)) return 'Yes';
    // Only an explicit non-willing profile reaches the place comparison.
    const places = extractLocationChoices(context);
    if (places.length) {
      const candidates = candidateLocations(profile);
      return places.some(place => candidates.includes(place)) ? 'Yes' : 'No';
    }
    return '';
  },

  'office-attendance': ({ context, profile }) => {
    const t = normalize(context);
    // "Do you require a fully remote role?" is the INVERSE of "are you open to
    // onsite work": answering it Yes would withdraw the candidate from every
    // onsite role, and the stored office_attendance answer is a Yes.
    if (/(?:require|need|only|prefer|must)\b.{0,30}\bremote\b|\bremote only\b/.test(t)) {
      const explicitRemote = formAnswer(profile, 'remote_only');
      if (explicitRemote) return explicitRemote;
      return /remote only|fully remote/.test(normalize(profile.relocationPreference)) ? 'Yes' : 'No';
    }
    const explicit = formAnswer(profile, 'office_attendance');
    if (explicit) return explicit;
    const preference = normalize(profile.relocationPreference);
    if (/remote only|fully remote/.test(preference)) return 'No';
    // Standing stance: open to onsite, hybrid and remote.
    if (profile.relocationWilling) return 'Yes';
    return '';
  },

  'location-city': ({ context, profile }) => {
    const t = normalize(context);
    // Only a question that LEADS with an auxiliary is a yes/no question.
    // "Where are you currently based (please include time zone) … we're open to
    // remote candidates based in Central, West, or Mountain time zones" is a
    // wh-question whose blurb happens to contain "based in <places>"; the old
    // check treated it as "are you based in these places?", failed to find
    // Bengaluru in the list, and answered "No" — telling the employer the
    // candidate refused to relocate, on a field that wanted a city.
    const whQuestion = /^(?:where|what|which|when|who|how|describe|list)\b/.test(t);
    const yesNoQuestion = /^(?:are|do|did|is|will|would|can|could)\s+(?:you|your)\b/.test(t);
    if (!whQuestion && yesNoQuestion && /(based|reside|live|living|located) in/.test(t)) {
      const places = extractLocationChoices(context);
      if (places.length) {
        const candidates = candidateLocations(profile);
        return places.some(place => candidates.includes(place)) ? 'Yes' : 'No';
      }
    }
    // A bare "city" field wants the city; a "where are you based" field is
    // better served by city + country, and one that explicitly asks for a time
    // zone gets it (the label said "please include time zone" and the answer
    // was only "Bengaluru").
    if (/\bcity\b/.test(t) && !/(where|country)/.test(t)) return profile.city;
    const place = profile.city && profile.country ? `${profile.city}, ${profile.country}` : profile.city;
    if (/time ?zone/.test(t)) {
      // "IST (UTC+5:30)" reads as a doubled parenthesis inside the place
      // phrase, so the offset is joined with a comma there.
      const tz = timezoneLabel(profile).replace(/^([A-Za-z]+)\s*\((.+)\)$/, '$1, $2');
      if (tz) return `${place} (${tz})`;
    }
    return place;
  },

  'location-state': ({ context, profile }) => {
    if (/following states|one of the following states/.test(normalize(context))) {
      return formAnswer(profile, 'us_states_resident');
    }
    return profile.state;
  },

  'location-autocomplete': ({ context, profile, target }) => {
    const t = normalize(context);
    if (/intend to work from/.test(t)) return formAnswer(profile, 'work_from_location');
    if (/work contract/.test(t)) return formAnswer(profile, 'work_contract_location');
    if (/available to work in what cities|preferred work location/.test(t)) {
      const targetCity = String(target.location || '').split(/[,(]/)[0]?.trim();
      return targetCity || profile.city;
    }
    return profile.city && profile.country ? `${profile.city}, ${profile.country}` : profile.city;
  },

  'identity-name': ({ context, profile }) => {
    const t = normalize(context);
    if (/preferred/.test(t)) return profile.firstName;
    if (/last name|family name|surname/.test(t) && !/(first|full|legal)/.test(t)) return profile.lastName;
    if (/first name|given name/.test(t) && !/(last|full|legal)/.test(t)) return profile.firstName;
    return profile.fullName;
  },

  'identity-contact': ({ context, profile }) => {
    const t = normalize(context);
    // A phone-country/dial selector shares its wrapper with the phone input:
    // it asks for the country, not the number.
    if (/\b(?:phone|mobile|telephone)\b/.test(t) && /\b(?:country|dial)\b/.test(t)) return profile.country;
    return /(phone|mobile|telephone)/.test(t) ? profile.phone : profile.email;
  },

  'links': ({ context, profile }) => {
    const t = normalize(context);
    if (/linkedin/.test(t)) return urlValue(profile.linkedin);
    if (/github/.test(t)) return urlValue(profile.github);
    return urlValue(profile.portfolioUrl) || urlValue(profile.github);
  },

  'current-company': ({ context, profile, cv }) => {
    const t = normalize(context);
    // "Are you currently employed?" is a yes/no question; answering it with the
    // employer's name ("Visa") matched no option and blocked the field.
    if (/^(?:are|do)\s+you\b/.test(t) && /(currently )?(employed|working|in a role)/.test(t)) {
      return profile.currentCompany ? 'Yes' : 'No';
    }
    if (profile.currentCompany) return profile.currentCompany;
    const roles = [...String(cv || '').matchAll(/^###\s+([^\n]+)\n([\s\S]*?)(?=^###\s+|^##\s+|$)/gm)];
    const currentRole = roles.find(([, , details]) => /\bPresent\b/i.test(details));
    return currentRole?.[1]?.split(/\s+[-–—]\s+/)[0]?.trim() || '';
  },

  'current-title': ({ profile }) => profile.title || 'Software Engineer',

  'yoe-numeric': ({ context, profile, cv }) => {
    const t = normalize(context);
    const minimumYears = String(context).match(/\b(?:at least|minimum of|minimum)\s+(\d+(?:\.\d+)?)\s*(?:\+\s*)?years?\b/i);
    if (minimumYears) {
      const years = Number(profile.yoe);
      if (Number.isFinite(years)) {
        const answer = years >= Number(minimumYears[1]) ? 'Yes' : 'No';
        return yesNoExplanation(answer, `I have ${profile.yoe} years of professional experience as listed in my profile.`, context);
      }
    }
    if (/how long have you been working remotely/.test(t)) return formAnswer(profile, 'remote_work_duration');
    if (/startup|scale up/.test(t)) return formAnswer(profile, 'startup_experience');
    if (/platform engineering|developer experience|ci cd|infrastructure/.test(t)) return formAnswer(profile, 'platform_experience_years');
    // A technology-specific year count is answerable only when the technology
    // actually appears in the CV: then the candidate's total professional
    // tenure is a truthful floor for "years of Go experience". A technology
    // absent from the CV stays blank (the planner then refuses it) rather than
    // inheriting the total and inventing a skill — "years of COBOL experience"
    // used to answer 2.5.
    const tech = techToken(context);
    if (tech) {
      const name = tech.toLowerCase() === 'golang' ? 'go' : tech.toLowerCase();
      const known = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(String(cv || ''));
      return known ? profile.yoe : REFUSE;
    }
    return profile.yoe;
  },

  'notice-period': ({ profile }) => profile.noticePeriod || dotPathGet(profile.raw, 'candidate.demographics.notice_period') || '',

  'start-date': ({ context, profile }) => {
    if (/ideal start date|earliest start date/.test(normalize(context))) {
      const noticeDays = String(profile.noticePeriod || '').match(/\d+/)?.[0];
      if (noticeDays) {
        const date = new Date(`${localToday()}T12:00:00`);
        date.setDate(date.getDate() + Number(noticeDays));
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      }
      return '';
    }
    return profile.noticePeriod;
  },

  'salary-expectation': ({ profile, target }) => {
    if (profile.jobSalary) return profile.jobSalary;
    // An India-based role benchmarked against the international default would
    // submit 50,000 (INR, as the form reads it) — absurd and self-rejecting.
    if (countryHint(target?.location) === 'India' && profile.salaryIndiaDefault) return profile.salaryIndiaDefault;
    return profile.salaryDefault || profile.salaryText;
  },

  'salary-current': ({ profile }) => {
    const explicit = formAnswer(profile, 'current_salary') || rawConfig(profile)?.candidate?.demographics?.current_salary;
    // Salary history is a fact only the candidate can supply. Never derive it
    // from the expected range.
    return explicit === undefined || explicit === null ? '' : String(explicit);
  },

  'education-university': ({ profile, cv }) => education(profile, cv).university || '',
  'education-degree': ({ context, profile, cv }) => {
    const facts = education(profile, cv);
    const t = normalize(context);
    // "Do you have a Bachelor's degree?" wants Yes/No, not the degree's name —
    // the name matched no option on a radio group and blocked the field.
    if (/^(?:do|did|have|are)\s+you\b/.test(t) && !/(what|which|highest|level|name)/.test(t)) {
      return facts.degree ? 'Yes' : 'No';
    }
    // A dropdown asks for the LEVEL ("Bachelor's Degree"), not the programme
    // name ("Bachelor of Technology"); the name matched no offered option.
    if (/(?:highest )?(?:level of education|education level|highest education|education attained)/.test(t)) {
      return degreeLevel(facts.degree) || facts.degree || '';
    }
    return facts.degree || '';
  },
  'education-major': ({ profile, cv }) => education(profile, cv).major || '',
  'education-graduation-year': ({ profile, cv }) => {
    const facts = education(profile, cv);
    return facts.end_year ? String(facts.end_year) : '';
  },
  'education-gpa': ({ profile, cv }) => {
    const facts = education(profile, cv);
    const explicit = facts.gpa ?? rawConfig(profile)?.candidate?.education?.gpa ?? rawConfig(profile)?.form_answers?.gpa;
    return explicit === undefined || explicit === null ? '' : String(explicit);
  },

  'languages-primary': ({ profile }) => formAnswer(profile, 'primary_programming_languages') || (profile.languages || []).join(', '),
  'languages-spoken': ({ profile }) => (profile.languages || []).join(', '),

  'location-timezone': ({ profile }) => timezoneLabel(profile),

  'demographics-gender': ({ context, profile }) => {
    const t = normalize(context);
    if (/transgender/.test(t)) return profile.transgender;
    if (/gender identity/.test(t)) return profile.gender;
    return profile.genderIdentity || profile.gender;
  },

  'demographics-ethnicity': ({ context, profile }) => {
    const t = normalize(context);
    if (/hispanic|latino/.test(t)) {
      const explicit = normalize(profile.hispanicLatino);
      if (explicit) return /^(yes|true|hispanic|latino|latina|latine)$/.test(explicit) ? 'Yes' :
        /^(no|false|not hispanic|not latino|not latina|not latine)$/.test(explicit) ? 'No' : '';
      const background = normalize(`${profile.ethnicity} ${profile.race}`);
      if (/\b(hispanic|latino|latina|latine)\b/.test(background)) return 'Yes';
      if (/\b(asian|indian|south asian|east asian|southeast asian)\b/.test(background) &&
          !/\b(hispanic|latino|latina|latine)\b/.test(background)) return 'No';
      return '';
    }
    return profile.race || profile.ethnicity;
  },

  'demographics-disability': ({ context, profile }) =>
    /neurodivergent|neurodiverse/.test(normalize(context)) ? profile.neurodivergent : profile.disability,

  'demographics-communities': ({ context, profile }) => {
    if (/household earner/.test(normalize(context))) return formAnswer(profile, 'household_earner');
    return '';
  },

  'demographics-veteran': ({ profile }) => profile.veteranStatus,
  'demographics-orientation': ({ profile }) => profile.sexualOrientation,
  'demographics-pronouns': ({ profile }) => profile.pronouns,
  'demographics-name-pronunciation': ({ profile }) => profile.pronunciation,

  'referral-person': ({ context }) => {
    const t = normalize(context);
    // "Were you referred by an employee?" is a yes/no question whose truthful
    // answer is No (no referrer on file). "Who referred you?" still needs a
    // name and stays blank.
    if (/\b(?:were|was|are|do|did|have)\b.{0,40}\breferr/.test(t)) return 'No';
    return '';
  },

  'referral-source': ({ profile }) => profile.referralSource || 'Company Career Page',

  'travel-willingness': ({ context, profile }) => {
    const explicit = formAnswer(profile, 'travel_willingness');
    if (explicit) return explicit;
    return profile.relocationWilling ? 'Yes' : '';
  },

  'misc-security-clearance': ({ profile }) => formAnswer(profile, 'security_clearance') || 'No',

  'misc-accommodations': ({ profile }) => formAnswer(profile, 'accommodations') || 'No',

  'misc-manager-notified': ({ profile }) => rawDemo(profile, 'manager_notified'),
  'misc-non-compete': ({ profile }) => profile.nonCompete,
  'misc-previously-employed': ({ profile }) => profile.previouslyEmployed,
  'misc-age-18': ({ profile }) => formAnswer(profile, 'age_18_plus'),

  'misc-sanctioned': ({ context, profile }) => {
    const t = normalize(context);
    if (/iran|cuba|north korea|syria/.test(t)) return formAnswer(profile, 'based_in_sanctioned_country');
    if (/currently based in any of these countries|countries where we are accepting applications/.test(t)) return profile.country;
    return formAnswer(profile, 'based_in_sanctioned_country');
  },

  'misc-criminal': ({ profile }) => formAnswer(profile, 'criminal_convictions'),

  'legal-acknowledgement': ({ context, profile }) => {
    if (/certify|true and correct|best of my knowledge|processed in accordance/.test(normalize(context))) {
      return formAnswer(profile, 'certification_attestation');
    }
    return ''; // Per-company approved options are handled by the fill layer.
  },

  'consent-recording': ({ profile }) => formAnswer(profile, 'interview_recording_consent'),

  'essay-ai-experience': ({ context, profile }) => {
    const t = normalize(context);
    if (/^(?:which best|rate your|how familiar|how many|do you have|have you ever|are you)\b/.test(t)) return '';
    return formAnswer(profile, 'ai_llm_experience');
  },

  'essay-background': ({ context, profile }) => {
    const t = normalize(context);
    if (/resumes only tell part of the story|choose one to share/.test(t)) return formAnswer(profile, 'choose_one_story');
    if (/distributed or real time streaming|(?:designing )?(?:building or operating|architecting|scaling) (?:scalable )?distributed/.test(t)) return formAnswer(profile, 'distributed_systems_experience');
    if (/tell (us|me) about yourself|professional summary|describe your background/.test(t)) return formAnswer(profile, 'background');
    return '';
  },

  'essay-why-us': ({ profile }) => formAnswer(profile, 'why_us'),
  'essay-proudest': ({ profile }) => formAnswer(profile, 'proudest_project'),

  'skills-self-assessment': ({ context, profile }) => {
    const t = normalize(context);
    if (/n8n/.test(t)) return formAnswer(profile, 'n8n_experience');
    if (/ai assisted|autonomous software development/.test(t)) return formAnswer(profile, 'ai_workflows_experience');
    if (/autonomous coding agents|agent orchestration/.test(t)) return formAnswer(profile, 'autonomous_agents_experience');
    if (/personally designed or implemented/.test(t)) return formAnswer(profile, 'designed_implemented');
    if (/measurement evaluation/.test(t)) return formAnswer(profile, 'measurement_evaluation');
    if (/experience with go|golang experience/.test(t)) return formAnswer(profile, 'go_experience');
    return '';
  },
};

function deterministicAnswer(category, context, profile, cv, target) {
  const resolver = RESOLVERS[category.id];
  if (resolver) {
    const answer = resolver({ category, context, profile, cv, target });
    if (answer === REFUSE) return '';
    if (answer !== null && answer !== undefined && answer !== '') return answer;
  }
  const policy = answerPolicy(category, rawConfig(profile));
  if (policy?.answer !== undefined && policy.answer !== null && typeof policy.answer !== 'object') {
    return policy.answer;
  }
  return '';
}

// ---------------------------------------------------------------------------
// The ladder
// ---------------------------------------------------------------------------
export function answerQuestion(context, profile, cv = '', target = {}, { faqRoot } = {}) {
  const explicit = explicitApplicationAnswer(context, target, profile);
  if (explicit) return explicit;

  const taxonomy = taxonomyFor(profile);
  const category = classifyQuestion(context, taxonomy);
  const answer = deterministicAnswer(category, context, profile, cv, target);
  if (answer) return answer;

  if (faqRoot) {
    // The intent tier needs the classified category and the company: the
    // category is what lets a reworded question reuse an answer with no shared
    // vocabulary, and the company is what keeps a company-specific essay from
    // being reused on a different employer's form.
    const match = findFaqMatch(faqRoot, context, {
      category: category.id,
      company: target?.company || target?.name || '',
    });
    if (match) return match.answer;
  }
  return '';
}

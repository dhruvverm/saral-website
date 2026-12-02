/**
 * Visa service categories
 * ---------------------------------------------------------------
 * The visa work the practice takes on, grouped the way applicants
 * think about it rather than the way immigration law does.
 *
 * ⚠ Each entry is a claim that we handle that category. Remove any
 * line the practice does not actually advise on — an enquiry we
 * cannot serve wastes the applicant's time and ours.
 *
 * `to` points at a page that genuinely exists. Where there is no
 * dedicated page yet the card sends the reader to the enquiry form
 * rather than to a page that has to be invented first.
 */

export const visaServices = [
  {
    key: 'student',
    icon: 'GraduationCap',
    name: 'Student visas',
    summary:
      'Undergraduate, postgraduate and pathway admissions, with the visa file built alongside the application rather than after it.',
    to: '/student-visa',
    cta: 'Learn more',
  },
  {
    key: 'work',
    icon: 'Building2',
    name: 'Work visas',
    summary:
      'Skilled worker, intra-company transfer and temporary work routes, assessed against what the specific occupation and country actually require.',
    to: '/contact',
    cta: 'Enquire',
  },
  {
    key: 'family',
    icon: 'Users',
    name: 'Family and spouse',
    summary:
      'Spouse, dependant and parent routes, where the documentation and the relationship evidence carry more weight than the form itself.',
    to: '/contact',
    cta: 'Enquire',
  },
  {
    key: 'business',
    icon: 'TrendingUp',
    name: 'Business and investor',
    summary:
      'Investor, entrepreneur and startup routes for founders, including what each country expects you to prove about the funds and the plan.',
    to: '/contact',
    cta: 'Enquire',
  },
]

export default visaServices

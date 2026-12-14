/** How sure we are of a rule's reading, in words a client can use. One table for the rules list and the design checklist. */
export const STATUS_WORDS: Record<'CONFIRMED' | 'SINGLE-SOURCE' | 'UNVERIFIED' | 'ENGINE', string> = {
  CONFIRMED: 'Confirmed in the law text',
  'SINGLE-SOURCE': 'One source, not cross-checked',
  UNVERIFIED: 'Our reading, not yet confirmed',
  ENGINE: 'Geometry check by this tool',
}

/** Shared formatting helpers. */

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export const formatDateShort = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** Zero-padded index, used for editorial numbering (01, 02, …). */
export const ordinal = (n) => String(n).padStart(2, '0')

/** Spelled-out count for body copy — 'seven destinations' reads better than '7'. */
const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen',
  'nineteen', 'twenty',
]
export const numberWord = (n) => NUMBER_WORDS[n] ?? String(n)

/** Same, capitalised, for the start of a heading. */
export const NumberWord = (n) => {
  const w = numberWord(n)
  return w.charAt(0).toUpperCase() + w.slice(1)
}

// Keep this module independent of the prompt bank. The same rules apply to
// authored interface text, generated instructions and parent-authored topics.
// Never apply them to a child's words, including text embedded in a saved frame.
const restrictions = [
  // Ability, quality and comparison.
  /best|worst|fail(ed|ure)?|too slow|faster|beat|not enough|perfect|master(ed)?|genius|clever(est)?|advanced|behind|poor|excellent|gifted|deficient|winner|win|race/,
  /level up|levell?ed up|moved up|dropped down|(support |clue )?level (\d+|one|two|three)|rank(ing|ed)?|leaderboard|score(s|d)?|points|one point|\d+ point/,
  /(better|worse|more|fewer|less|quicker|slower) than (last time|before|yesterday|your last)|needed fewer clues|new record|personal record/,
  /support level|clue level|(you are|you're) (at |on )?(a |the )?(higher|lower|next) level|number one idea|top (idea|writer)|last (place|score)/,
  // Deadlines and counts, including both digits and spoken numbers.
  /deadline|time('s| is) (up|running out)|countdown|hurry|(seconds?|minutes?|ideas?|rounds?|visits?) (left|remaining|to go)/,
  /only (\w+ ){1,2}(ideas?|rounds?|visits?)|too few (ideas?|words?)|can you get (\d+|one|two|three|four|five|six|seven|eight|nine|ten)/,
  /(get|write|collect|add|give me|come up with|think of) (at least )?(\d+|two|three|four|five|six|seven|eight|nine|ten) (more )?(ideas?|words?|answers?)/,
  /finish (in|before|within)|time limit|you have (only )?\d+ (seconds?|minutes?)|only (one|a single|a few) (words?|answers?)/,
  // Reward teasers, play again requests and praise.
  /streak|unlock(ed|s|ing)?|earn(ed)?|deserve|great job( getting)?|well done|almost (there|done)|close to (a|the|your) (next )?(reward|badge|flag)/,
  /next (reward|badge|prize)|keep (playing|going)|come back tomorrow|play again|another round|one more round|play (\w+ ){0,3}(rounds?|visits?) to|repeat (\w+ ){0,2}(rounds?|visits?)/,
  /(play|finish|complete|do|try) (\w+ ){0,3}(more|rounds?|visits?|again) (to|for)|just (\w+ ){0,2}(ideas?|rounds?|visits?) (away|more|until)/,
]
export const pressureWords = new RegExp(
  '\\b(' + restrictions.map((rule) => rule.source).join('|') + ')\\b',
  'i',
)

// Use the game's British house style. For example, 'practice' as a noun is British English.
const americanSpellings =
  /\b(color(s|ed|ful|ing)?|favor(ite)?s?|honor(s|ed)?|behaviors?|centers?|neighbors?|neighborhoods?|organize[ds]?|organizing|recognize[ds]?|traveling|traveled|canceled|canceling|labor(s|ed)?|harbor(s|ed)?|gray|math|airplane(s)?)\b/i

export function needsCopyReview(line: string) {
  const text = line.normalize('NFKC').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim()
  return pressureWords.test(text) || americanSpellings.test(text)
}

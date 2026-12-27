// The same few names and dates are read thousands of times in a long chat, so what each reads as is
// kept. make: a function of one text alone; nobody changes what it gives back.
export function remembered(make) {
  const kept = new Map();
  return text => {
    if (typeof text !== 'string' || text.length > 200) return make(text);
    let known = kept.get(text);
    if (known === undefined) { if (kept.size > 5000) kept.clear(); kept.set(text, known = make(text)); }
    return known;
  };
}

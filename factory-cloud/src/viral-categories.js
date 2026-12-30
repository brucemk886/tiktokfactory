// Keep categories discoverable even before Gemini finds the first account.
export const categories = ['历史与故事纪实','科普'];
export function category(name) {
  if (/^深度科普\s*[/／]\s*历史\s*[/／]\s*故事纪实$/.test(name)) return categories[0];
  return name==='深度科普' ? categories[1] : name;
}
export function trackNames(items) {
  const names = new Map();
  for (const name of [...items.map(item=>item.track),...categories]) names.set(name.toLowerCase(),name);
  return [...names.values()];
}

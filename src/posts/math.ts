import type { CollectionEntry } from 'astro:content';

// Map a math note to the metadata consumed by the shared listing and post layouts.
export function mathPost(note: CollectionEntry<'math'>, listingOrder = 0) {
  const { title, topic, subtitle, date } = note.data;
  return {
    id: note.id,
    source: note.filePath ?? note.id,
    body: note.body ?? '',
    meta: {
      publication: 'published' as const,
      listingOrder,
      title: { s: title },
      description: { l: subtitle },
      tags: [topic],
      date: new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(date)),
      scripts: [],
      styles: [],
    },
  };
}

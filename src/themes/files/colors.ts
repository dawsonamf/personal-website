const posts = ['primary', 'secondary', 'mixed', 'accent'] as const;
export type PaperColor = (typeof posts)[number] | 'yellow' | 'ink';

export function postColor(index: number): PaperColor {
  return posts[index % posts.length];
}

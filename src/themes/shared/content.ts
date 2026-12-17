// Build-only view models. Prose/publication ownership stays with its existing source.
import { listingPosts, postDestination } from '../../build/posts.ts';
import { createProseAccess } from '../../prose/index.ts';
import { prose } from '../../prose/site.ts';
import { href } from '../paths.ts';

export function projectsFor(themeId: string) {
  return prose.data.projects.map((project, index) => ({
    id: project.id,
    title: prose.text(`projects.${index}.title`, 'xs'),
    image: project.image,
    paragraphs: prose.paragraphs(`projects.${index}.description`, 'l'),
    tech: prose.textList(`projects.${index}.tech`, 'xs'),
    links: project.ctas.map((cta, ctaIndex) => ({
      label: prose.text(`projects.${index}.ctas.${ctaIndex}.label`, 'xs'),
      href: href(cta.href, themeId),
      external: cta.external === true,
    })),
  }));
}

export function jobsFor() {
  return prose.data.jobs.map((job, index) => {
    const groups = job.groups.map((group, groupIndex) => {
      const key = `jobs.${index}.groups.${groupIndex}` as const;
      return {
        section: group.section,
        title: prose.get(`${key}.title`, 'xs'),
        bullets: prose.list(`${key}.bullets`, 'l'),
      };
    });
    return {
      id: job.id,
      company: prose.text(`jobs.${index}.company`, 'xs'),
      role: prose.text(`jobs.${index}.role`, 'xs'),
      dates: prose.text(`jobs.${index}.dates`, 'xs'),
      url: job.url,
      sections: job.sections?.map((section, i) => ({
        title: prose.get(`jobs.${index}.sections.${i}.title`, 'xs'),
        groups: groups.filter(group => group.section === section.id),
      })) ?? [{ title: '', groups }],
    };
  });
}

export function postsFor(themeId: string) {
  return listingPosts().map((post) => {
    const copy = createProseAccess(post.meta, post.source);
    const path = postDestination(post);
    const project = prose.data.projects.find(entry => entry.ctas.some(cta => cta.href === path));
    const external = post.meta.publication === 'external';
    return {
      id: post.id,
      title: copy.text('title', 's'),
      description: copy.text('description', 'l'),
      date: post.meta.date,
      tags: copy.textList('tags', 'xs'),
      href: href(path, themeId),
      image: project?.image ?? '/resources/profile_photo.jpg',
      external,
    };
  });
}

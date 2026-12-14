import { posts } from '../lib/posts';

export function GET() {
  return Response.json(posts.map(({ title, category, tags, content, href }) => ({
    title, href, text: [title, category, ...tags, content].join(' ').toLowerCase(),
  })));
}

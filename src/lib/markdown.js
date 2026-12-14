import { createRenderer } from './renderer.js';
import { url } from '../site';

const formulas = import.meta.glob('/src/formulas/*.tex', { eager: true, query: '?raw', import: 'default' });

export const renderMarkdown = createRenderer({
  url,
  formula: name => formulas['/src/formulas/' + name],
});

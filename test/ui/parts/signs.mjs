// Every sign with its name, and the thirteen services.
import { h, SERVICES, sign, SIGNS } from '../../../src/ui/parts/index.mjs';

const wall = (list) => h('div', { style: { display: 'grid', 'grid-template-columns': 'repeat(8, 1fr)', gap: '20px 12px' } }, list);
export const show = () => [
  ['signs', () => wall(Object.keys(SIGNS).map((name) => h('span', { style: { display: 'grid', 'justify-items': 'center', gap: '4px' } }, sign(name, { size: 24 }), h('small.quiet', name))))],
  ['services', () => wall(SERVICES.map(([id, name, words]) => h('span', { style: { display: 'grid', 'justify-items': 'center', gap: '4px' } }, sign(name, { size: 24 }), h('small', words), h('small.quiet', id))))],
  ['sizes and tones', () => h('div.buttons', [16, 18, 20, 22, 24, 30].map((size) => sign('ship', { size })), sign('check', { size: 24, tone: 'good' }), sign('warn', { size: 24, tone: 'care' }), sign('close', { size: 24, tone: 'bad' }), sign('question', { size: 24, tone: 'ask' }))],
];

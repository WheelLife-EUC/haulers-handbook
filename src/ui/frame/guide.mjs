// "Guide me", hung from the bar like the launcher's own tabs: the word opens its page, the switch turns it on and off. Owner: builder "frame".
import { h, press } from '../parts/base.mjs';
import { sign } from '../parts/signs.mjs';

/** guide({ on: false, step: 14, of: 50, open, turn(on), flat }). Without a step (all are done) only the switch says that it is on. flat: it lies in the row of the search, in a small window, and has room for the step only on hover and focus. */
export const guide = ({ on = false, step = null, of = null, open, turn, flat = false }) => h('section.guide', { class: on ? 'on' : '', ear: 'Guide me' },
  press('.word-of', { go: open, key: 'guide', hint: flat && on && step ? `Step ${step} of ${of}` : null }, sign('helmet', { size: 30 }), h('b', 'Guide me'), on && step && h('small', h('span', `Step ${step} `), h('span', `of ${of}`))),
  press('.turn', { go: () => turn(!on), key: 'guide switch', role: 'switch', 'aria-checked': String(on), ear: on ? 'Turn Guide me off' : 'Turn Guide me on' }, h('i.switch')));

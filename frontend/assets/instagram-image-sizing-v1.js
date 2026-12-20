import { j as e } from './radix-C00f4FfC.js';
import { r as React } from './react-vendor-D1vmx4fK.js';
import { normalizeImageSize } from './instagram-image-size-rules-v1.js';

export function SizedInsightImage({ src, alt, value, editing, onChange, onSave, Button }) {
  const [saving, setSaving] = React.useState(false);
  const [status, setStatus] = React.useState('');
  const size = normalizeImageSize(value);
  return e.jsxs('div', {
    className: 'insight-image-sizing',
    'data-no-longpress': true,
    children: [
      e.jsx('div', {
        className: 'insight-image-viewport',
        children: e.jsx('img', {
          src, alt, className: 'insight-sized-image',
          style: { width: `${size}%` },
        }),
      }),
      editing && e.jsxs('div', {
        className: 'insight-image-size-controls',
        children: [
          e.jsx('label', {
            className: 'insight-image-size-label',
            htmlFor: `size-${alt.replaceAll(' ', '-')}`,
            children: 'Small',
          }),
          e.jsx('input', {
            id: `size-${alt.replaceAll(' ', '-')}`,
            type: 'range', min: 50, max: 200, step: 1, value: size,
            'aria-label': `${alt} image size`, disabled: saving,
            onChange: (event) => { setStatus(''); onChange(Number(event.target.value)); },
          }),
          e.jsx('span', { className: 'insight-image-size-label', children: 'Big' }),
          e.jsx('output', { className: 'insight-image-size-value', children: `${size}%` }),
          e.jsx(Button, {
            type: 'button', variant: 'ghost', disabled: saving,
            className: 'insight-image-save',
            'aria-label': `Save ${alt} image size`,
            onClick: async () => {
              setSaving(true); setStatus('');
              try { setStatus(await onSave() ? 'Saved' : 'Could not save. Try again.'); }
              catch { setStatus('Could not save. Try again.'); }
              finally { setSaving(false); }
            },
            children: saving ? 'Saving…' : 'Save',
          }),
          status && e.jsx('span', { role: 'status', className: 'insight-image-size-status', children: status }),
        ],
      }),
    ],
  });
}
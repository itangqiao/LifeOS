import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
import Reading from '../ui';

// The host owns script lifetime and independently pins its integrity before delivery.
const script = document.currentScript;
const container = script?.parentElement;
if (script?.isConnected && container.hasAttribute('data-lifeos-trusted-ui')) {
  const target = container.querySelector(':scope > [data-ui-root]');
  if (target && !target.hasAttribute('data-ui-active')) {
    target.setAttribute('data-ui-active', '');
    const root = createRoot(target);
    script.addEventListener('lifeos:detach', () => {
      root.unmount();
      target.removeAttribute('data-ui-active');
    }, {once:true});
    root.render(createElement(Reading));
  }
}

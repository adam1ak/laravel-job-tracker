export interface ToastComponent {
  element: HTMLDivElement;
  show: (variant: 'success' | 'error', message: string) => void;
  hide: () => void;
}

const BASE_CLASSES =
  'flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-[12.5px] leading-[18px]';

const VARIANT_CLASSES: Record<'success' | 'error', string> = {
  success: 'border-success/30 bg-success-container text-on-success-container',
  error: 'border-error/30 bg-error-container text-on-error-container',
};

export function createToast(): ToastComponent {
  const wrapper = document.createElement('div');
  wrapper.className = 'hidden';

  const messageEl = document.createElement('span');

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '\u00D7';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.className =
    'shrink-0 cursor-pointer rounded px-1 opacity-75 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

  const hide = (): void => {
    wrapper.className = 'hidden';
    wrapper.removeAttribute('role');
    wrapper.removeAttribute('aria-live');
    messageEl.textContent = '';
  };

  closeBtn.addEventListener('click', hide);
  wrapper.append(messageEl, closeBtn);

  return {
    element: wrapper,
    show: (variant: 'success' | 'error', message: string) => {
      messageEl.textContent = message;
      wrapper.setAttribute('role', variant === 'error' ? 'alert' : 'status');
      wrapper.setAttribute('aria-live', variant === 'error' ? 'assertive' : 'polite');
      wrapper.className = `${BASE_CLASSES} ${VARIANT_CLASSES[variant]}`;
    },
    hide,
  };
}

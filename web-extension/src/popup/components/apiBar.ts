const LOCK_ICON_SVG = `
  <svg aria-hidden="true" class="h-3.5 w-3.5 shrink-0 text-on-surface-variant" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
`;

export interface ApiBarComponent {
  element: HTMLDivElement;
  getValue: () => string;
  setValue: (url: string) => void;
}

export function createApiBar(initialUrl: string): ApiBarComponent {
  const wrapper = document.createElement('div');
  wrapper.className =
    'flex items-center gap-2 border-b border-outline-variant/60 bg-surface-low px-4 py-2.5';

  wrapper.innerHTML = LOCK_ICON_SVG;

  const input = document.createElement('input');
  input.type = 'url';
  input.value = initialUrl;
  input.placeholder = 'http://localhost';
  input.setAttribute('aria-label', 'API URL');
  input.className =
    'min-w-0 flex-1 bg-transparent font-mono text-[12px] font-medium text-on-surface outline-none placeholder:text-outline';

  const tag = document.createElement('span');
  tag.textContent = 'API';
  tag.className = 'font-mono text-[11px] font-medium tracking-wide text-on-surface-variant';

  wrapper.append(input, tag);

  return {
    element: wrapper,
    getValue: () => input.value,
    setValue: (url: string) => {
      input.value = url;
    },
  };
}

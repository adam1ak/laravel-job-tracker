export interface PrimaryButtonComponent {
  element: HTMLButtonElement;
  setLoading: (isLoading: boolean, loadingLabel?: string) => void;
}

export function createPrimaryButton(
  defaultLabel: string,
  type: 'submit' | 'button' = 'submit',
): PrimaryButtonComponent {
  const button = document.createElement('button');
  button.type = type;
  button.textContent = defaultLabel;
  button.className =
    'w-full cursor-pointer rounded-lg bg-primary px-4 py-2.5 text-[14px] font-semibold leading-5 text-on-primary transition-colors duration-100 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60';

  return {
    element: button,
    setLoading: (isLoading: boolean, loadingLabel?: string) => {
      button.disabled = isLoading;
      button.textContent = isLoading && loadingLabel ? loadingLabel : defaultLabel;
    },
  };
}

import { createApiBar } from '../components/apiBar';
import { createInputField } from '../components/inputField';
import { createPrimaryButton } from '../components/primaryButton';
import { createToast } from '../components/toast';

export interface LoginViewOptions {
  initialApiUrl: string;
  initialError?: string | null;
  onLogin: (apiUrl: string, email: string, password: string) => Promise<void>;
  onGoToRegister: () => void;
}

export function createLoginView(options: LoginViewOptions): HTMLElement {
  const card = document.createElement('section');
  card.className = 'bg-surface';

  const apiBar = createApiBar(options.initialApiUrl);

  const form = document.createElement('form');
  form.className = 'flex flex-col gap-3 p-4';

  const emailField = createInputField({
    id: 'login-email',
    label: 'Email',
    type: 'email',
    placeholder: 'alex.morgan@studio.io',
    required: true,
    autoComplete: 'email',
  });

  const passwordField = createInputField({
    id: 'login-password',
    label: 'Password',
    type: 'password',
    placeholder: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022',
    required: true,
    autoComplete: 'current-password',
  });

  const toast = createToast();

  if (options.initialError) {
    toast.show('error', options.initialError);
  }

  const submitButton = createPrimaryButton('Login', 'submit');

  const footer = document.createElement('p');
  footer.className = 'm-0 pt-0.5 text-center text-[13px] text-on-surface-variant';
  footer.append(document.createTextNode("Don't have an account? "));

  const registerLink = document.createElement('button');
  registerLink.type = 'button';
  registerLink.textContent = 'Register';
  registerLink.className =
    'cursor-pointer rounded font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
  registerLink.addEventListener('click', () => {
    options.onGoToRegister();
  });

  footer.append(registerLink);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    toast.hide();
    submitButton.setLoading(true, 'Logging in...');

    void options
      .onLogin(apiBar.getValue(), emailField.getValue().trim(), passwordField.getValue())
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Unexpected error occurred.';
        toast.show('error', message);
      })
      .finally(() => {
        submitButton.setLoading(false);
      });
  });

  form.append(
    emailField.element,
    passwordField.element,
    toast.element,
    submitButton.element,
    footer,
  );
  card.append(apiBar.element, form);

  return card;
}

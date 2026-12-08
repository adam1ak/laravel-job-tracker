import { createApiBar } from '../components/apiBar';
import { createInputField } from '../components/inputField';
import { createPrimaryButton } from '../components/primaryButton';
import { createToast } from '../components/toast';

export interface RegisterViewOptions {
  initialApiUrl: string;
  onRegister: (
    apiUrl: string,
    name: string,
    email: string,
    password: string,
    passwordConfirmation: string,
  ) => Promise<void>;
  onGoToLogin: () => void;
}

export function createRegisterView(options: RegisterViewOptions): HTMLElement {
  const card = document.createElement('section');
  card.className = 'bg-surface';

  const apiBar = createApiBar(options.initialApiUrl);

  const form = document.createElement('form');
  form.className = 'flex flex-col gap-3 p-4';

  const nameField = createInputField({
    id: 'register-name',
    label: 'Name',
    type: 'text',
    placeholder: 'Alex Morgan',
    required: true,
    autoComplete: 'name',
  });

  const emailField = createInputField({
    id: 'register-email',
    label: 'Email',
    type: 'email',
    placeholder: 'alex.morgan@studio.io',
    required: true,
    autoComplete: 'email',
  });

  const passwordField = createInputField({
    id: 'register-password',
    label: 'Password',
    type: 'password',
    placeholder: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022',
    required: true,
    autoComplete: 'new-password',
  });

  const confirmPasswordField = createInputField({
    id: 'register-password-confirm',
    label: 'Confirm Password',
    type: 'password',
    placeholder: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022',
    required: true,
    autoComplete: 'new-password',
  });

  const toast = createToast();
  const submitButton = createPrimaryButton('Register', 'submit');

  const footer = document.createElement('p');
  footer.className = 'm-0 pt-0.5 text-center text-[13px] text-on-surface-variant';
  footer.append(document.createTextNode('Already have an account? '));

  const loginLink = document.createElement('button');
  loginLink.type = 'button';
  loginLink.textContent = 'Login';
  loginLink.className =
    'cursor-pointer rounded font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
  loginLink.addEventListener('click', () => {
    options.onGoToLogin();
  });

  footer.append(loginLink);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    toast.hide();

    const password = passwordField.getValue();
    const confirmPassword = confirmPasswordField.getValue();

    if (password !== confirmPassword) {
      toast.show('error', 'Passwords do not match.');
      return;
    }

    submitButton.setLoading(true, 'Creating account...');

    void options
      .onRegister(
        apiBar.getValue(),
        nameField.getValue().trim(),
        emailField.getValue().trim(),
        password,
        confirmPassword,
      )
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Unexpected error occurred.';
        toast.show('error', message);
      })
      .finally(() => {
        submitButton.setLoading(false);
      });
  });

  form.append(
    nameField.element,
    emailField.element,
    passwordField.element,
    confirmPasswordField.element,
    toast.element,
    submitButton.element,
    footer,
  );
  card.append(apiBar.element, form);

  return card;
}

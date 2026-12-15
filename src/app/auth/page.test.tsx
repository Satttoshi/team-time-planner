import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { type LoginState } from '@/lib/auth-actions';

const loginAction = vi.hoisted(() =>
  vi.fn<(prevState: LoginState, formData: FormData) => Promise<LoginState>>()
);
vi.mock('@/lib/auth-actions', () => ({ loginAction }));

import AuthPage from './page';

beforeEach(() => {
  vi.clearAllMocks();
  loginAction.mockResolvedValue({ error: '' });
});

const submitPassword = (password: string) => {
  fireEvent.change(screen.getByLabelText('App Password'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
};

describe('AuthPage', () => {
  it('sends the typed password to the login action under the "app-password" field', async () => {
    render(<AuthPage />);

    submitPassword('hunter2');

    await waitFor(() => {
      expect(loginAction).toHaveBeenCalledTimes(1);
    });
    const [prevState, formData] = loginAction.mock.calls[0];
    expect(prevState).toEqual({ error: '' });
    expect(formData.get('app-password')).toBe('hunter2');
  });

  it('masks the password input', () => {
    render(<AuthPage />);

    expect(screen.getByLabelText('App Password')).toHaveAttribute(
      'type',
      'password'
    );
  });

  it('shows no error before the first attempt', () => {
    render(<AuthPage />);

    expect(screen.queryByText('Invalid password')).not.toBeInTheDocument();
  });

  it('shows the error returned by the login action', async () => {
    loginAction.mockResolvedValue({ error: 'Invalid password' });
    render(<AuthPage />);

    submitPassword('wrong');

    expect(await screen.findByText('Invalid password')).toBeInTheDocument();
  });

  it('locks the form while the login is in flight and unlocks it afterwards', async () => {
    let finishLogin: (state: LoginState) => void = () => {};
    loginAction.mockReturnValue(
      new Promise<LoginState>(resolve => {
        finishLogin = resolve;
      })
    );
    render(<AuthPage />);

    submitPassword('hunter2');

    const pendingButton = await screen.findByRole('button', {
      name: 'Authenticating...',
    });
    expect(pendingButton).toBeDisabled();
    expect(screen.getByLabelText('App Password')).toBeDisabled();

    finishLogin({ error: 'Invalid password' });

    expect(
      await screen.findByRole('button', { name: 'Sign In' })
    ).toBeEnabled();
    expect(screen.getByLabelText('App Password')).toBeEnabled();
  });
});

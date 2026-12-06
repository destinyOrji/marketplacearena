/**
 * Client-side password validator — mirrors backend rules exactly.
 * Sync with: backend-nodejs/utils/validatePassword.js
 */

export interface PasswordCheck {
  valid: boolean;
  message: string;
}

export const validatePassword = (password: string): PasswordCheck => {
  if (!password)
    return { valid: false, message: 'Password is required.' };
  if (password.length < 8)
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  if (!/[A-Z]/.test(password))
    return { valid: false, message: 'Password must contain at least one uppercase letter (A–Z).' };
  if (!/[a-z]/.test(password))
    return { valid: false, message: 'Password must contain at least one lowercase letter (a–z).' };
  if (!/[0-9]/.test(password))
    return { valid: false, message: 'Password must contain at least one number (0–9).' };
  if (!/[^A-Za-z0-9]/.test(password))
    return { valid: false, message: 'Password must contain at least one special character (@, #, $, !, %).' };
  return { valid: true, message: '' };
};

export default validatePassword;

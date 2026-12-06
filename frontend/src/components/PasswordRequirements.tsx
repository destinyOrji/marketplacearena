import React from 'react';

interface Props { password: string; }

const rules = [
  { label: 'At least 8 characters',         test: (p: string) => p.length >= 8 },
  { label: 'One uppercase letter (A–Z)',     test: (p: string) => /[A-Z]/.test(p) },
  { label: 'One lowercase letter (a–z)',     test: (p: string) => /[a-z]/.test(p) },
  { label: 'One number (0–9)',               test: (p: string) => /[0-9]/.test(p) },
  { label: 'One special character (@#$!%)',  test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

const PasswordRequirements: React.FC<Props> = ({ password }) => {
  if (!password) return null;
  return (
    <ul className="mt-2 space-y-1">
      {rules.map(r => {
        const met = r.test(password);
        return (
          <li key={r.label} className={`flex items-center gap-1.5 text-xs font-medium ${met ? 'text-green-600' : 'text-red-500'}`}>
            <span className="flex-shrink-0">{met ? '✓' : '✗'}</span>
            {r.label}
          </li>
        );
      })}
    </ul>
  );
};

export default PasswordRequirements;

import { useEffect, useState } from 'react';
import { apiFetch } from '../hooks/useApi';

interface BankFilterProps {
  value: string;
  onChange: (bank: string) => void;
}

export default function BankFilter({ value, onChange }: BankFilterProps) {
  const [banks, setBanks] = useState<string[]>([]);

  useEffect(() => {
    apiFetch('/api/banks')
      .then(data => setBanks(Array.isArray(data) ? data : []))
      .catch(() => setBanks([]));
  }, []);

  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className="bg-surface-2 border border-border-soft rounded-xl px-4 py-2.5 text-text text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
    >
      <option value="all">All Banks</option>
      {banks.map(b => <option key={b} value={b}>{b}</option>)}
    </select>
  );
}

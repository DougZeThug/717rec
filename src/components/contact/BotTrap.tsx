import React from 'react';

interface BotTrapProps {
  value: string;
  onChange: (value: string) => void;
}

/** A field no person sees. Bots fill it, and the league's server then drops the message. */
export const BotTrap: React.FC<BotTrapProps> = ({ value, onChange }) => (
  <input
    type="text"
    name="website"
    value={value}
    onChange={(e) => onChange(e.target.value)}
    tabIndex={-1}
    autoComplete="off"
    aria-hidden="true"
    className="absolute left-[-9999px] size-0 opacity-0"
  />
);

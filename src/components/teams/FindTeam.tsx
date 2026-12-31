import { Search, X } from 'lucide-react';
import React from 'react';

import { Input } from '@/components/ui/input';

interface FindTeamProps {
  text: string;
  onChange: (text: string) => void;
  onClear: () => void;
  fieldRef: React.Ref<HTMLInputElement>;
}

/** Filters the directory while the reader types. Enter only puts the keyboard away. */
const FindTeam: React.FC<FindTeamProps> = ({ text, onChange, onClear, fieldRef }) => (
  <form
    role="search"
    className="relative max-w-md"
    onSubmit={(event) => {
      event.preventDefault();
      event.currentTarget.querySelector('input')?.blur();
    }}
  >
    <Input
      ref={fieldRef}
      type="search"
      aria-label="Find a team"
      placeholder="Find a team"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="search"
      value={text}
      onChange={(event) => onChange(event.target.value)}
      // 16px at every width: with smaller text an iPhone or iPad zooms into the field.
      className="appearance-none pr-[44px] md:text-base [&::-webkit-search-cancel-button]:hidden"
    />
    <span className="absolute inset-y-0 right-0 grid w-[44px] place-items-center">
      {text ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={onClear}
          className="grid size-full place-items-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : (
        <Search className="size-4 text-muted-foreground" aria-hidden="true" />
      )}
    </span>
  </form>
);

export default FindTeam;

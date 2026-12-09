import { Search } from 'lucide-react';
import React from 'react';

import { Input } from '@/components/ui/input';

interface ScheduleSearchProps {
  value: string;
  onChange: (value: string) => void;
}

const ScheduleSearch: React.FC<ScheduleSearchProps> = ({ value, onChange }) => {
  return (
    <div className="relative w-full sm:w-64">
      <Search
        className="absolute left-3 top-1/2 transform -translate-y-1/2 size-4 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="text"
        placeholder="Search matches"
        aria-label="Search matches"
        value={value}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        className="
          paper-input pl-9 rounded-md font-inter tracking-wide
          placeholder:text-muted-foreground placeholder:italic
          focus:border-cornhole-navy focus:outline-hidden 
          transition
        "
      />
    </div>
  );
};

export default ScheduleSearch;

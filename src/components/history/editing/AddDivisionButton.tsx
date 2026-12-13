import { Check, Plus, X } from 'lucide-react';
import React, { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

interface AddDivisionButtonProps {
  onAddDivision: (name: string) => void;
  existingDivisions: string[];
}

/** Button for adding a new division while editing a historical season. */
const AddDivisionButton: React.FC<AddDivisionButtonProps> = ({
  onAddDivision,
  existingDivisions,
}) => {
  const { isWinterTheme } = useSeasonalThemeBase();
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);

  /** Open the inline input for naming a new division. */
  const handleStartAdd = () => {
    setNewName('');
    setError(null);
    setIsAdding(true);
  };

  /** Close the input and discard the entered name. */
  const handleCancel = () => {
    setNewName('');
    setError(null);
    setIsAdding(false);
  };

  /** Validate the name (non-empty, not a duplicate) and add the division. */
  const handleSave = () => {
    const trimmedName = newName.trim();

    if (!trimmedName) {
      setError('Division name cannot be empty');
      return;
    }

    if (existingDivisions.some((d) => d.toLowerCase() === trimmedName.toLowerCase())) {
      setError('A division with this name already exists');
      return;
    }

    onAddDivision(trimmedName);
    setNewName('');
    setError(null);
    setIsAdding(false);
  };

  /** Enter saves, Escape cancels. */
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  };

  if (isAdding) {
    return (
      <div
        className={cn(
          'rounded-xl border-2 border-dashed p-4 transition-all duration-200',
          'border-primary/50 bg-primary/5'
        )}
      >
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <Input
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setError(null);
              }}
              onKeyDown={handleKeyDown}
              className={cn(error && 'border-destructive')}
              placeholder="Enter division name (e.g., Intermediate 2)"
            />
            {error && <p className="text-destructive-text text-xs mt-1">{error}</p>}
          </div>
          <Button
            variant="default"
            size="icon"
            className="size-9"
            onClick={handleSave}
            aria-label="Save new division"
          >
            <Check className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-9"
            onClick={handleCancel}
            aria-label="Cancel adding division"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Button
      variant="outline"
      className={cn(
        'w-full h-24 rounded-xl border-2 border-dashed',
        // On paper the ink edge stays on hover (button-variants.ts).
        isWinterTheme && 'hover:border-primary/50',
        'hover:bg-primary/5',
        'transition-all duration-200'
      )}
      onClick={handleStartAdd}
    >
      <Plus className="size-5 mr-2" />
      Add Division
    </Button>
  );
};

export default AddDivisionButton;

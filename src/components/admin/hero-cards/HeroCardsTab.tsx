import { Image, Plus } from 'lucide-react';
import React, { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAllHeroCards } from '@/hooks/useHeroCards';
import { HeroCard } from '@/types/heroCard';

import ChallongeFallbackSection from '../challonge-fallback/ChallongeFallbackSection';
import HeroCardForm from './HeroCardForm';
import HeroCardsList from './HeroCardsList';

const HeroCardsHeader: React.FC<{ onCreate: () => void }> = ({ onCreate }) => (
  <CardHeader className="flex flex-row items-center justify-between">
    <CardTitle className="flex items-center gap-2">
      <Image className="size-5" />
      Hero Cards
    </CardTitle>
    <Button onClick={onCreate} size="sm">
      <Plus className="size-4 mr-2" />
      Create Card
    </Button>
  </CardHeader>
);

const HeroCardsTab: React.FC = () => {
  const { data: heroCards, isLoading, isError, refetch } = useAllHeroCards();
  const [editingCard, setEditingCard] = useState<HeroCard | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const handleEdit = (card: HeroCard) => {
    setEditingCard(card);
    setIsCreating(false);
  };

  const handleCreate = () => {
    setEditingCard(null);
    setIsCreating(true);
  };

  const handleClose = () => {
    setEditingCard(null);
    setIsCreating(false);
  };

  if (isCreating || editingCard) {
    return <HeroCardForm key={editingCard?.id ?? 'new'} card={editingCard} onClose={handleClose} />;
  }

  return (
    <div className="space-y-6">
      <Card>
        <HeroCardsHeader onCreate={handleCreate} />
        <CardContent>
          {/* A failed load is not "No hero cards yet": say so, and offer a retry.
              A failed reload keeps the cards already loaded, with the notice above them. */}
          {isError && !isLoading && (
            <div className="space-y-2 py-6 text-center">
              <p className="text-sm text-destructive-text">Couldn&apos;t load the hero cards.</p>
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          )}
          {!(isError && !isLoading && !heroCards) && (
            <HeroCardsList cards={heroCards || []} isLoading={isLoading} onEdit={handleEdit} />
          )}
        </CardContent>
      </Card>
      <ChallongeFallbackSection />
    </div>
  );
};

export default HeroCardsTab;

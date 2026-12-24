import { AlertCircle, Loader2, Plus, Trash2, Trophy } from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  useChallongeFallbackAdminConfig,
  useChallongeFallbackBrackets,
  useChallongeFallbackMutations,
} from '@/hooks/useChallongeFallback';
import type { ChallongeFallbackBracket } from '@/services/ChallongeFallbackService';

type DraftRow = {
  id: string;
  title: string;
  slug: string;
  sort_order: number;
  isNew?: boolean;
};

const toDraft = (rows: ChallongeFallbackBracket[]): DraftRow[] =>
  rows.map((r) => ({ id: r.id, title: r.title, slug: r.slug, sort_order: r.sort_order }));

interface BracketEmbedsHeaderProps {
  onAdd: () => void;
  disabled: boolean;
}

const BracketEmbedsHeader: React.FC<BracketEmbedsHeaderProps> = ({ onAdd, disabled }) => (
  <div className="flex items-center justify-between">
    <h4 className="font-semibold">Bracket embeds</h4>
    <Button variant="outline" size="sm" onClick={onAdd} disabled={disabled}>
      <Plus className="size-4 mr-1" /> Add bracket
    </Button>
  </div>
);

interface ShowEmbedsToggleProps {
  enabled: boolean;
  onChange: (checked: boolean) => void;
  disabled: boolean;
}

const ShowEmbedsToggle: React.FC<ShowEmbedsToggleProps> = ({ enabled, onChange, disabled }) => (
  <div className="flex items-center justify-between gap-4 rounded-md border p-4">
    <div className="space-y-1">
      <Label htmlFor="challonge-enabled" className="text-base">
        Show Challonge bracket embeds on Playoffs page
      </Label>
      <p className="text-sm text-muted-foreground">
        When on, the Challonge embeds appear above the native brackets viewer.
      </p>
    </div>
    <Switch
      id="challonge-enabled"
      checked={enabled}
      onCheckedChange={onChange}
      disabled={disabled}
    />
  </div>
);

interface TitleSubtitleFieldsProps {
  title: string;
  subtitle: string;
  onTitleChange: (value: string) => void;
  onSubtitleChange: (value: string) => void;
}

const TitleSubtitleFields: React.FC<TitleSubtitleFieldsProps> = ({
  title,
  subtitle,
  onTitleChange,
  onSubtitleChange,
}) => (
  <div className="grid gap-4 sm:grid-cols-2">
    <div className="space-y-2">
      <Label htmlFor="challonge-title">Section title</Label>
      <Input
        id="challonge-title"
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        placeholder="2025 Summer 2 Playoffs"
      />
    </div>
    <div className="space-y-2">
      <Label htmlFor="challonge-subtitle">Section subtitle</Label>
      <Input
        id="challonge-subtitle"
        value={subtitle}
        onChange={(e) => onSubtitleChange(e.target.value)}
        placeholder="Live tournament brackets - click any bracket to view details"
      />
    </div>
  </div>
);

const ChallongeFallbackSection: React.FC = () => {
  const {
    data: config,
    isLoading: configLoading,
    isError: configIsError,
    error: configError,
  } = useChallongeFallbackAdminConfig();
  const {
    data: brackets,
    isLoading: bracketsLoading,
    isError: bracketsIsError,
    error: bracketsError,
  } = useChallongeFallbackBrackets('admin');
  const { updateConfig, createBracket, updateBracket, deleteBracket, isMutating } =
    useChallongeFallbackMutations();

  const [enabled, setEnabled] = useState(false);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [pendingDelete, setPendingDelete] = useState<DraftRow | null>(null);

  useEffect(() => {
    if (config) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync state from incoming props/derived values
      setEnabled(config.enabled);
      setTitle(config.header_title);
      setSubtitle(config.header_subtitle);
    }
  }, [config]);

  useEffect(() => {
    if (brackets) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync state from incoming props/derived values
      setDrafts((prevDrafts) => {
        const unsavedRows = prevDrafts.filter(
          (row) =>
            row.isNew &&
            !brackets.some((b) => b.title === row.title.trim() && b.slug === row.slug.trim())
        );
        const savedDrafts = toDraft(brackets);
        return [...savedDrafts, ...unsavedRows];
      });
    }
  }, [brackets]);

  const handleSaveConfig = async () => {
    if (!config) return;
    try {
      await updateConfig({
        id: config.id,
        enabled,
        header_title: title,
        header_subtitle: subtitle,
      });
    } catch {
      // The mutation's onError already shows the red toast. Without this catch
      // the rejection would be unhandled, because the click handler ignores the promise.
    }
  };

  const handleAddRow = () => {
    setDrafts((prev) => [
      ...prev,
      {
        id: `new-${Date.now()}`,
        title: '',
        slug: '',
        sort_order: prev.length,
        isNew: true,
      },
    ]);
  };

  const handleRowChange = (id: string, patch: Partial<DraftRow>) => {
    setDrafts((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleSaveRow = async (row: DraftRow) => {
    if (!row.title.trim() || !row.slug.trim()) return;
    try {
      if (row.isNew) {
        await createBracket({
          title: row.title.trim(),
          slug: row.slug.trim(),
          sort_order: row.sort_order,
        });
      } else {
        await updateBracket({
          id: row.id,
          title: row.title.trim(),
          slug: row.slug.trim(),
          sort_order: row.sort_order,
        });
      }
    } catch {
      // The mutation's onError already shows the red toast. Without this catch
      // the rejection would be unhandled, because the click handler ignores the promise.
    }
  };

  const handleDeleteRow = (row: DraftRow) => {
    if (row.isNew) {
      // An unsaved draft has nothing to lose, so remove it without asking.
      setDrafts((prev) => prev.filter((r) => r.id !== row.id));
      return;
    }
    setPendingDelete(row);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteBracket(pendingDelete.id);
    } catch {
      // The mutation's onError already shows the red toast. Without this catch
      // the rejection would be unhandled, because ConfirmDialog ignores the promise.
    } finally {
      setPendingDelete(null);
    }
  };

  if (configLoading || bracketsLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-10 text-muted-foreground">
          <Loader2 className="size-5 animate-spin mr-2" /> Loading Challonge settings…
        </CardContent>
      </Card>
    );
  }

  if (configIsError || bracketsIsError) {
    const errorMessage =
      configError instanceof Error
        ? configError.message
        : bracketsError instanceof Error
          ? bracketsError.message
          : 'Failed to load Challonge settings';

    return (
      <Card>
        <CardContent className="py-10">
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Trophy className="size-5" />
          Challonge Playoffs Fallback
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <ShowEmbedsToggle enabled={enabled} onChange={setEnabled} disabled={isMutating} />

        <TitleSubtitleFields
          title={title}
          subtitle={subtitle}
          onTitleChange={setTitle}
          onSubtitleChange={setSubtitle}
        />

        <div className="flex justify-end">
          <Button onClick={handleSaveConfig} disabled={isMutating} size="sm">
            Save settings
          </Button>
        </div>

        <div className="space-y-3">
          <BracketEmbedsHeader onAdd={handleAddRow} disabled={isMutating} />

          {drafts.length === 0 && (
            <p className="text-sm text-muted-foreground">No brackets configured yet.</p>
          )}

          <div className="space-y-3">
            {drafts.map((row) => (
              <div
                key={row.id}
                className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_1fr_90px_auto_auto] sm:items-end"
              >
                <div className="space-y-1">
                  <Label htmlFor={`challonge-title-${row.id}`} className="text-xs">
                    Title
                  </Label>
                  <Input
                    id={`challonge-title-${row.id}`}
                    value={row.title}
                    onChange={(e) => handleRowChange(row.id, { title: e.target.value })}
                    placeholder="Competitive"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`challonge-slug-${row.id}`} className="text-xs">
                    Challonge slug
                  </Label>
                  <Input
                    id={`challonge-slug-${row.id}`}
                    value={row.slug}
                    onChange={(e) => handleRowChange(row.id, { slug: e.target.value })}
                    placeholder="5hy558bb"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`challonge-order-${row.id}`} className="text-xs">
                    Order
                  </Label>
                  <Input
                    id={`challonge-order-${row.id}`}
                    type="number"
                    value={row.sort_order}
                    onChange={(e) =>
                      handleRowChange(row.id, { sort_order: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <Button
                  size="sm"
                  onClick={() => handleSaveRow(row)}
                  disabled={isMutating || !row.title.trim() || !row.slug.trim()}
                >
                  {row.isNew ? 'Add' : 'Save'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleDeleteRow(row)}
                  disabled={isMutating}
                  aria-label="Remove bracket"
                >
                  <Trash2 className="size-4 text-destructive-text" />
                </Button>
              </div>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            Slug is the part of the Challonge URL after challonge.com/ (e.g. for
            challonge.com/5hy558bb use &quot;5hy558bb&quot;).
          </p>
        </div>
      </CardContent>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={() => setPendingDelete(null)}
        title="Remove this saved bracket?"
        description={
          <>
            <strong>{pendingDelete?.title || 'This bracket'}</strong> will no longer be offered as a
            Challonge fallback. You can add it again by retyping its title and slug.
          </>
        }
        onConfirm={handleConfirmDelete}
        isPending={isMutating}
        confirmLabel="Remove"
        pendingLabel="Removing..."
      />
    </Card>
  );
};

export default ChallongeFallbackSection;

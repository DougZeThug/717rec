import { Eye, EyeOff, Loader2, Radio } from 'lucide-react';
import React, { useState } from 'react';
import { Link } from 'react-router';

import { LiveBlindDrawView } from '@/components/live-blind-draw/LiveBlindDrawView';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingState } from '@/components/ui/loading-state';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  useScoreholioLiveMutations,
  useScoreholioLiveSettings,
  useScoreholioOverlayKey,
} from '@/hooks/useScoreholioLive';
import type { ScoreholioLiveSettings } from '@/services/ScoreholioLiveService';
import {
  draftToInput,
  hasLinkContent,
  hasLiveContent,
  type LiveDraft,
  normalizeOverlayKey,
} from '@/utils/scoreholioUrl';

/** Preview never sends a read or read/write key to Scoreholio. */
const safeOverlayKey = (value: string): string | null => {
  try {
    return normalizeOverlayKey(value);
  } catch {
    return null;
  }
};

const LiveAdminHeader: React.FC = () => (
  <CardHeader>
    <CardTitle className="flex items-center gap-2">
      <Radio className="size-5 text-muted-foreground" /> Live Blind Draw (Scoreholio)
    </CardTitle>
    <p className="text-sm text-muted-foreground">
      Shows the official Scoreholio live pages on{' '}
      <Link className="underline" to="/live">
        /live
      </Link>
      . Each week: paste the new tournament link, then Save.
    </p>
  </CardHeader>
);

const EnabledToggle: React.FC<{ checked: boolean; onChange: (checked: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <div className="flex items-center justify-between gap-4 rounded-md border p-4">
    <div className="space-y-1">
      <Label htmlFor="live-enabled" className="text-base">
        Show the live page to everyone
      </Label>
      <p className="text-sm text-muted-foreground">
        When off, visitors see &quot;No live blind draw right now&quot;.
      </p>
    </div>
    <Switch id="live-enabled" checked={checked} onCheckedChange={onChange} />
  </div>
);

const OverlayKeyField: React.FC<{
  value: string;
  onChange: (value: string) => void;
  show: boolean;
  onToggleShow: () => void;
}> = ({ value, onChange, show, onToggleShow }) => (
  <div className="space-y-2">
    <Label htmlFor="live-key">Overlay key (starts with sh_ovl_)</Label>
    <div className="flex gap-2">
      <Input
        id="live-key"
        type={show ? 'text' : 'password'}
        autoComplete="off"
        value={value}
        maxLength={200}
        onChange={(e) => onChange(e.target.value)}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={show ? 'Hide key' : 'Show key'}
        onClick={onToggleShow}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </Button>
    </div>
    <p className="text-xs text-muted-foreground">
      Scoreholio says overlay keys are safe in web pages and can only show live scores. Visitors get
      it only while the page is on. Never paste a read or read/write key here.
    </p>
  </div>
);

interface FormProps {
  settings: ScoreholioLiveSettings;
  keyRow: { id: string; overlayKey: string | null } | null;
  mutations: ReturnType<typeof useScoreholioLiveMutations>;
}

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  help?: string;
  maxLength?: number;
  inputMode?: 'url' | 'numeric';
  multiline?: boolean;
}

const TextField: React.FC<TextFieldProps> = ({
  id,
  label,
  value,
  onChange,
  placeholder,
  help,
  maxLength,
  inputMode,
  multiline,
}) => (
  <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    {multiline ? (
      <Textarea
        id={id}
        rows={4}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    ) : (
      <Input
        id={id}
        inputMode={inputMode}
        placeholder={placeholder}
        value={value}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
      />
    )}
    {help && <p className="text-xs text-muted-foreground">{help}</p>}
  </div>
);

const OverlayCourtFields: React.FC<{
  gameId: string;
  courts: string;
  onGameId: (value: string) => void;
  onCourts: (value: string) => void;
}> = ({ gameId, courts, onGameId, onCourts }) => (
  <div className="space-y-2 rounded-md border p-4">
    <p className="text-sm font-medium">Live court scores (Overlay key)</p>
    <Label htmlFor="live-game">Scoreholio tournament ID</Label>
    <Input
      id="live-game"
      placeholder="Tournament ID from Scoreholio"
      value={gameId}
      maxLength={64}
      onChange={(e) => onGameId(e.target.value)}
    />
    <Label htmlFor="live-court-numbers">Court numbers</Label>
    <Input
      id="live-court-numbers"
      inputMode="numeric"
      placeholder="1, 2, 3, 4"
      value={courts}
      onChange={(e) => onCourts(e.target.value)}
    />
    <p className="text-xs text-muted-foreground">
      With the overlay key below, /live shows our own live score cards for these courts.
    </p>
  </div>
);

const ErrorAlert: React.FC<{ message: string | null }> = ({ message }) =>
  message ? (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  ) : null;

const SaveActions: React.FC<{
  isSaving: boolean;
  preview: boolean;
  onSave: () => void;
  onTogglePreview: () => void;
}> = ({ isSaving, preview, onSave, onTogglePreview }) => (
  <div className="flex flex-wrap gap-2">
    <Button onClick={onSave} disabled={isSaving}>
      {isSaving && <Loader2 className="mr-1 size-4 animate-spin" />} Save
    </Button>
    <Button variant="outline" onClick={onTogglePreview}>
      {preview ? 'Hide preview' : 'Preview'}
    </Button>
  </div>
);

const PreviewBody: React.FC<{
  error: string | null;
  input: ReturnType<typeof draftToInput> | null;
  overlayKey: string | null;
}> = ({ error, input, overlayKey }) => {
  if (error) return <ErrorAlert message={error} />;
  if (input && (hasLinkContent(input) || (overlayKey && hasLiveContent(input)))) {
    return <LiveBlindDrawView settings={input} overlayKey={overlayKey} headingAs="h2" />;
  }
  return (
    <p className="text-sm text-muted-foreground">
      {input && hasLiveContent(input)
        ? 'Add a valid Overlay key (starts with sh_ovl_) to preview the live court cards.'
        : 'Add a Scoreholio link, or the Overlay key with a tournament ID and courts, to preview.'}
    </p>
  );
};

const PreviewCard: React.FC<React.ComponentProps<typeof PreviewBody>> = (props) => (
  <Card>
    <CardHeader>
      <CardTitle className="text-base">Preview (only you can see this)</CardTitle>
    </CardHeader>
    <CardContent>
      <PreviewBody {...props} />
    </CardContent>
  </Card>
);

const LiveBlindDrawForm: React.FC<FormProps> = ({ settings, keyRow, mutations }) => {
  const { saveAll, isSaving } = mutations;
  const [draft, setDraft] = useState<LiveDraft>(() => ({
    enabled: settings.enabled,
    title: settings.title,
    dashboardUrl: settings.dashboardUrl ?? '',
    bracketUrl: settings.bracketUrl ?? '',
    courtUrls: settings.courtUrls.join('\n'),
    overlayGameId: settings.overlayGameId ?? '',
    overlayCourts: settings.overlayCourts.join(', '),
  }));
  const [overlayKey, setOverlayKey] = useState(keyRow?.overlayKey ?? '');
  const [showKey, setShowKey] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);

  const previewKey = safeOverlayKey(overlayKey);
  let previewInput: ReturnType<typeof draftToInput> | null = null;
  let previewError: string | null = null;
  try {
    previewInput = draftToInput(draft);
  } catch (e) {
    previewError = e instanceof Error ? e.message : 'Check the links.';
  }

  const handleSave = async () => {
    setFormError(null);
    let input: ReturnType<typeof draftToInput>;
    let cleanKey: string | null;
    try {
      input = draftToInput(draft);
      cleanKey = normalizeOverlayKey(overlayKey);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Check the links.');
      return;
    }
    if (input.enabled && !hasLiveContent(input)) {
      setFormError('Add at least one Scoreholio link before you turn the page on.');
      return;
    }
    // Court cards need the overlay key; without it /live would show nothing.
    if (input.enabled && !hasLinkContent(input) && !cleanKey) {
      setFormError('Add the Overlay key, or a Scoreholio link, before you turn the page on.');
      return;
    }
    try {
      const keyChanged = keyRow && (keyRow.overlayKey ?? null) !== cleanKey;
      await saveAll({
        settings: { id: settings.id, ...input },
        key: keyChanged && keyRow ? { id: keyRow.id, key: cleanKey } : null,
      });
    } catch {
      // The mutation already shows an error toast.
    }
  };

  const set = (patch: Partial<LiveDraft>) => setDraft({ ...draft, ...patch });

  return (
    <div className="space-y-6">
      <Card>
        <LiveAdminHeader />
        <CardContent className="space-y-5">
          <EnabledToggle
            checked={draft.enabled}
            onChange={(checked) => set({ enabled: checked })}
          />

          <TextField
            id="live-title"
            label="Page title"
            value={draft.title}
            maxLength={80}
            onChange={(v) => set({ title: v })}
          />
          <TextField
            id="live-dashboard"
            label="Tournament dashboard link"
            inputMode="url"
            placeholder="https://app.scoreholio.com/..."
            value={draft.dashboardUrl}
            onChange={(v) => set({ dashboardUrl: v })}
            help="In Scoreholio: open the tournament, then copy its Dashboard link."
          />
          <TextField
            id="live-bracket"
            label="Bracket link (optional)"
            inputMode="url"
            placeholder="https://app.scoreholio.com/..."
            value={draft.bracketUrl}
            onChange={(v) => set({ bracketUrl: v })}
          />
          <TextField
            id="live-courts"
            label="Court stream widget links (optional, one per line)"
            multiline
            placeholder="https://app.scoreholio.com/overlay?..."
            value={draft.courtUrls}
            onChange={(v) => set({ courtUrls: v })}
            help="In Scoreholio: Tournament admin → pick a court → Display → Stream Widget → Copy Link."
          />
          <OverlayCourtFields
            gameId={draft.overlayGameId}
            courts={draft.overlayCourts}
            onGameId={(v) => set({ overlayGameId: v })}
            onCourts={(v) => set({ overlayCourts: v })}
          />

          <OverlayKeyField
            value={overlayKey}
            onChange={setOverlayKey}
            show={showKey}
            onToggleShow={() => setShowKey((v) => !v)}
          />

          <ErrorAlert message={formError} />
          <SaveActions
            isSaving={isSaving}
            preview={preview}
            onSave={handleSave}
            onTogglePreview={() => setPreview((v) => !v)}
          />
        </CardContent>
      </Card>

      {preview && <PreviewCard error={previewError} input={previewInput} overlayKey={previewKey} />}
    </div>
  );
};

const LiveBlindDrawAdminTab: React.FC = () => {
  const { data: settings, isLoading } = useScoreholioLiveSettings('admin');
  const { data: keyRow, isLoading: keyLoading } = useScoreholioOverlayKey(true);
  // Mutations live here so a reload of the form keeps the pending save state.
  const mutations = useScoreholioLiveMutations();
  const freshKey = `${settings?.updatedAt ?? ''}|${keyRow?.overlayKey ?? ''}`;
  // Hold the form steady while a save runs; reload it once both writes finish.
  const [formKey, setFormKey] = useState(freshKey);
  if (!mutations.isSaving && formKey !== freshKey) setFormKey(freshKey);

  if (isLoading || keyLoading) return <LoadingState message="Loading…" variant="section" />;
  if (!settings) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Live blind draw settings are missing.</AlertDescription>
      </Alert>
    );
  }
  return (
    <LiveBlindDrawForm
      key={formKey}
      settings={settings}
      keyRow={keyRow ?? null}
      mutations={mutations}
    />
  );
};

export default LiveBlindDrawAdminTab;

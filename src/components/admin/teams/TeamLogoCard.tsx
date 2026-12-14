import { Check, Loader2, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/useToast';
import { useUpdateTeam } from '@/hooks/useUpdateTeam';
import { Team } from '@/types';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { uploadTeamImage } from '@/utils/imageUpload';
import { errorLog } from '@/utils/logger';
import {
  getLogoStatus,
  getStatusColor,
  getStatusDotClass,
  getStatusLabel,
} from '@/utils/logoStatusUtils';

interface TeamLogoCardProps {
  team: Team;
  onUpdate: () => void;
}

const TeamLogoCard: React.FC<TeamLogoCardProps> = ({ team, onUpdate }) => {
  const [isUploading, setIsUploading] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { updateTeam } = useUpdateTeam();

  const status = getLogoStatus(team.imageUrl);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const imageUrl = await uploadTeamImage(file, team.id);
      await updateTeam(team.id, { ...team, imageUrl });

      toast({
        title: 'Logo updated',
        description: `${team.name}'s logo has been optimized and uploaded.`,
      });

      setJustUpdated(true);
      setTimeout(() => setJustUpdated(false), 2000);
      onUpdate();
    } catch (error) {
      errorLog('Error uploading logo:', error);
      toast({
        title: "Couldn't upload logo",
        description: getUIErrorMessage(error, 'Failed to upload logo'),
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <Card className={`transition-all duration-300 ${justUpdated ? 'ring-2 ring-green-500' : ''}`}>
      <CardContent className="p-4 flex flex-col items-center gap-3">
        {/* Logo Preview */}
        <div className="size-20 rounded-lg overflow-hidden bg-muted flex items-center justify-center">
          {/* `fill`: the logo takes the 80px of this box. At `lg` it was 144px, so only the middle 80px showed. */}
          <TeamLogo imageUrl={team.imageUrl} teamName={team.name} size="fill" />
        </div>

        {/* Team Name */}
        <h3 className="font-medium text-sm text-center line-clamp-2 min-h-10">{team.name}</h3>

        {/* Status Badge */}
        <div className="flex items-center gap-1.5">
          <span className={`inline-block size-2.5 ${getStatusDotClass(status)}`} aria-hidden />
          <span className={`text-xs font-medium ${getStatusColor(status)}`}>
            {getStatusLabel(status)}
          </span>
        </div>

        {/* Upload Button */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileSelect}
          className="hidden"
          aria-label="Upload team logo"
        />
        <Button
          variant={status === 'optimized' ? 'outline' : 'default'}
          size="sm"
          // Under 355px wide the two-column cards are too narrow for "Add Logo" on one line.
          className="w-full max-[355px]:whitespace-normal"
          onClick={handleUploadClick}
          disabled={isUploading}
        >
          {isUploading ? (
            <>
              <Loader2 className="size-3 mr-1.5 animate-spin" />
              Uploading...
            </>
          ) : justUpdated ? (
            <>
              <Check className="size-3 mr-1.5" />
              Updated!
            </>
          ) : (
            <>
              <Upload className="size-3 mr-1.5" />
              {status === 'missing' ? 'Add Logo' : 'Update Logo'}
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
};

export default TeamLogoCard;

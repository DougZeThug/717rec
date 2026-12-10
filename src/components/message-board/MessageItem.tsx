import React, { useEffect, useRef, useState } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/contexts/auth-context';
import { useLongPress } from '@/hooks/useLongPress';
import { useMobile } from '@/hooks/useMobile';
import { useTeamPowerScores } from '@/hooks/useTeamPowerScores';
import { cn } from '@/lib/utils';
import { animations, gradients } from '@/styles/design-system';
import { Message } from '@/types/reactions';
import { formatNotificationDate } from '@/utils/formatNotificationDate';

import { MessageContent, MessageControls, MessageHeader } from './message-item';
import MessageEditForm from './message-item/MessageEditForm';
import { MessageReactions } from './reactions';

interface MessageItemProps {
  message: Message;
  onDelete?: (messageId: string) => Promise<void>;
  onEdit?: (messageId: string, content: string) => Promise<void>;
}

const MessageItem: React.FC<MessageItemProps> = ({ message, onDelete, onEdit }) => {
  const { user } = useAuth();
  const isMobile = useMobile();
  const [showOptions, setShowOptions] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const { getTeamPowerScore } = useTeamPowerScores();
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // Get power score for the team
  const powerScore = getTeamPowerScore(message.team_id);

  // A clock time alone made a message from weeks ago look like it was posted
  // this afternoon. Show how long ago it was, with the full date on hover and
  // for assistive tech.
  const { absolute, relative, iso } = formatNotificationDate(message.created_at);

  // Check if the current user is the author of the message
  const isAuthor = user?.id === message.user_id;

  // Only show Announcement badge
  const isAnnouncement = message.category === 'Announcement';

  // Handle the delete action
  const handleDelete = async () => {
    if (onDelete) {
      setIsDeleting(true);
      try {
        await onDelete(message.id);
      } finally {
        setIsDeleting(false);
        setShowOptions(false);
      }
    }
  };

  // Handle edit action
  const handleEdit = () => {
    setIsEditing(true);
    setShowOptions(false);
  };

  // Handle saving edited message
  const handleSaveEdit = async (content: string) => {
    if (onEdit) {
      try {
        await onEdit(message.id, content);
        setIsEditing(false);
      } catch {
        // Error toast shown by API layer; keep form open so edits are preserved for retry.
      }
    }
  };

  // Configure the long press handler for mobile
  const longPressHandlers = useLongPress({
    onLongPress: () => {
      if (isAuthor && isMobile) {
        setShowOptions(true);
      } else {
        setShowReactionPicker(true);
      }
    },
  });

  // For desktop, we use click/hover
  const handleDesktopClick = () => {
    if (isAuthor && !isMobile) {
      setShowOptions(!showOptions);
    }
  };

  // Close options when clicking outside
  useEffect(() => {
    if (showOptions) {
      // A click INSIDE the card is the card's own business. Without this check
      // the click that opens the options bubbles up to this listener, which
      // closes them again in the same moment, so a click on the card surface
      // never opened them. (Checked in a real browser; jsdom tests run inside
      // act() and never showed it.)
      const handleClickOutside = (event: MouseEvent) => {
        if (cardRef.current?.contains(event.target as Node)) return;
        setShowOptions(false);
      };
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
    return undefined;
  }, [showOptions]);

  const handleCardKeyDown = (e: React.KeyboardEvent) => {
    if (isAuthor && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      handleDesktopClick();
    }
  };

  return (
    <Card
      ref={cardRef}
      className={cn(
        'mb-2 overflow-hidden relative border shadow-xs transition-all duration-200',
        isAuthor ? gradients.card.highlight : gradients.card.default,
        isAuthor ? 'hover:shadow-md' : '',
        isAnnouncement ? 'paper-announce border-l-4 border-l-primary' : '',
        isAuthor
          ? 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary'
          : '',
        animations.fadeIn
      )}
      {...longPressHandlers}
      onClick={isAuthor ? handleDesktopClick : undefined}
      onKeyDown={isAuthor ? handleCardKeyDown : undefined}
      role={isAuthor ? 'button' : undefined}
      tabIndex={isAuthor ? 0 : undefined}
    >
      {/* pr-12 leaves room for the options button in the corner (authors only). */}
      <CardContent className={cn('p-3', isAuthor && !isEditing && 'pr-12')}>
        <MessageHeader
          username={message.username}
          teamName={message.team_name}
          timeString={relative}
          timeTitle={absolute}
          timeDateTime={iso}
          powerScore={powerScore}
          isAnnouncement={isAnnouncement}
        />

        {isEditing ? (
          <MessageEditForm
            content={message.content}
            onSave={handleSaveEdit}
            onCancel={() => setIsEditing(false)}
          />
        ) : (
          <MessageContent
            content={message.content}
            isEdited={message.is_edited}
            updatedAt={message.updated_at}
          />
        )}

        {/* Message Reactions */}
        {!isEditing && (
          <MessageReactions
            messageId={message.id}
            showPicker={showReactionPicker}
            onPickerClose={() => setShowReactionPicker(false)}
          />
        )}
      </CardContent>

      {/* Message Controls for editing/deleting messages */}
      {!isEditing && (
        <MessageControls
          isAuthor={isAuthor}
          showOptions={showOptions}
          isDeleting={isDeleting}
          showDeleteConfirm={showDeleteConfirm}
          setShowDeleteConfirm={setShowDeleteConfirm}
          setShowOptions={setShowOptions}
          onDelete={handleDelete}
          onEdit={handleEdit}
        />
      )}
    </Card>
  );
};

export default MessageItem;

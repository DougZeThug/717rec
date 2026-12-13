import { Loader2, MoreHorizontal, Trash } from 'lucide-react';
import React, { useState } from 'react';

import TeamNameDisplay from '@/components/message-board/TeamNameDisplay';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/auth-context';
import { MatchComment } from '@/hooks/matches/useMatchComments';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { animations } from '@/styles/design-system';

interface MatchCommentItemProps {
  comment: MatchComment;
  onDelete: (id: string) => Promise<boolean>;
}

const CommentBody: React.FC<{ comment: MatchComment }> = ({ comment }) => (
  <div className="flex-1 min-w-0">
    <div className="flex items-center gap-2">
      <TeamNameDisplay username={comment.username} teamName={comment.team_name} compact />
    </div>
    <div className="mt-1 text-sm whitespace-pre-wrap wrap-break-word">{comment.content}</div>
  </div>
);

interface CommentActionsMenuProps {
  isDeleting: boolean;
  onDeleteClick: () => void;
}

const CommentActionsMenu: React.FC<CommentActionsMenuProps> = ({ isDeleting, onDeleteClick }) => {
  // On paper a focused row is cream on ink, so the red is for winter only.
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="size-8 p-0 rounded-full" disabled={isDeleting}>
          {isDeleting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <MoreHorizontal className="size-4" />
          )}
          <span className="sr-only">{isDeleting ? 'Deleting...' : 'Open menu'}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuItem
          onClick={onDeleteClick}
          disabled={isDeleting}
          className={cn(
            'text-destructive-text',
            !paper && 'focus:text-destructive-text',
            'cursor-pointer'
          )}
        >
          <Trash className="size-4 mr-2" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

interface DeleteCommentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isDeleting: boolean;
  onConfirm: () => void;
}

const DeleteCommentDialog: React.FC<DeleteCommentDialogProps> = ({
  open,
  onOpenChange,
  isDeleting,
  onConfirm,
}) => (
  <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete Comment</AlertDialogTitle>
        <AlertDialogDescription>
          Are you sure you want to delete this comment? This action cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
        <AlertDialogAction
          onClick={(e) => {
            e.preventDefault();
            onConfirm();
          }}
          disabled={isDeleting}
          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        >
          {isDeleting ? (
            <>
              <Loader2 className="size-4 mr-2 animate-spin" />
              Deleting...
            </>
          ) : (
            'Delete'
          )}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

const MatchCommentItem: React.FC<MatchCommentItemProps> = ({ comment, onDelete }) => {
  const { user } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const isAuthor = user?.id === comment.user_id;

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      await onDelete(comment.id);
      setShowDeleteConfirm(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div
        className={cn(
          'py-2 flex',
          animations.fadeIn,
          isDeleting && 'opacity-50 pointer-events-none'
        )}
      >
        {/* Comment content */}
        <CommentBody comment={comment} />

        {/* Comment actions. Always shown: a phone has no hover, so they were invisible there. */}
        {isAuthor && (
          <div className="ml-2">
            <CommentActionsMenu
              isDeleting={isDeleting}
              onDeleteClick={() => setShowDeleteConfirm(true)}
            />
          </div>
        )}
      </div>

      <DeleteCommentDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        isDeleting={isDeleting}
        onConfirm={handleDelete}
      />
    </>
  );
};

export default MatchCommentItem;

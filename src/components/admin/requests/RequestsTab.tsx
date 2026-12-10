import { Check, Clock, Inbox, Loader2, X } from 'lucide-react';
import React, { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ToastAction } from '@/components/ui/toast';
import {
  useAllRequests,
  usePendingRequestsCount,
  useUpdateRequestStatus,
} from '@/hooks/useTeamRequests';
import { useToast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import {
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
  TeamRequestStatus,
  type TeamRequestWithTeam,
} from '@/types/teamRequest';
import { switchAdminTab } from '@/utils/adminTabs';
import { formatDatelineDate } from '@/utils/dateline';
import { formatWithPattern } from '@/utils/formatDateSafe';

import { buildTimeslotHandoff } from './requestHandoff';

interface RequestBadgesProps {
  request: TeamRequestWithTeam;
}

/** Team name plus the request type and status badges. */
const RequestBadges: React.FC<RequestBadgesProps> = ({ request }) => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="font-semibold">{request.teams?.name || 'Unknown Team'}</span>
    <Badge variant={request.request_type === 'EMERGENCY_CANCEL' ? 'destructive' : 'outline'}>
      {REQUEST_TYPE_LABELS[request.request_type]}
    </Badge>
    <Badge
      variant={
        request.status === 'APPROVED'
          ? 'default'
          : request.status === 'DENIED'
            ? 'destructive'
            : 'secondary'
      }
    >
      {REQUEST_STATUS_LABELS[request.status]}
    </Badge>
  </div>
);

interface RequestActionDialogProps {
  open: boolean;
  onClose: () => void;
  actionType: 'approve' | 'reject' | null;
  adminNotes: string;
  onAdminNotesChange: (notes: string) => void;
  onConfirm: () => void;
  isPending: boolean;
}

/** Approve or reject dialog with the optional admin notes box. */
const RequestActionDialog: React.FC<RequestActionDialogProps> = ({
  open,
  onClose,
  actionType,
  adminNotes,
  onAdminNotesChange,
  onConfirm,
  isPending,
}) => (
  <Dialog open={open} onOpenChange={onClose}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{actionType === 'approve' ? 'Approve Request' : 'Reject Request'}</DialogTitle>
        <DialogDescription>
          {actionType === 'approve'
            ? 'Approve this request? You can add optional notes.'
            : 'Reject this request? Consider adding a reason.'}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <Textarea
          aria-label="Admin notes"
          placeholder="Add notes (optional)..."
          value={adminNotes}
          onChange={(e) => onAdminNotesChange(e.target.value)}
          className="min-h-[100px]"
        />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={onConfirm}
          disabled={isPending}
          variant={actionType === 'approve' ? 'default' : 'destructive'}
        >
          {isPending && <Loader2 className="size-4 animate-spin mr-2" />}
          {actionType === 'approve' ? 'Approve' : 'Reject'}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

interface StatusFilterSelectProps {
  value: TeamRequestStatus | 'ALL';
  onChange: (value: TeamRequestStatus | 'ALL') => void;
}

/** Status filter dropdown for the request list. */
const StatusFilterSelect: React.FC<StatusFilterSelectProps> = ({ value, onChange }) => (
  <Select value={value} onValueChange={(next) => onChange(next as TeamRequestStatus | 'ALL')}>
    <SelectTrigger className="min-h-[44px] w-[150px]">
      <SelectValue placeholder="Filter by status" />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="ALL">All Requests</SelectItem>
      <SelectItem value="PENDING">Pending</SelectItem>
      <SelectItem value="APPROVED">Approved</SelectItem>
      <SelectItem value="DENIED">Rejected</SelectItem>
    </SelectContent>
  </Select>
);

const RequestsTab: React.FC = () => {
  const [statusFilter, setStatusFilter] = useState<TeamRequestStatus | 'ALL'>('PENDING');
  const [selectedRequest, setSelectedRequest] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [actionType, setActionType] = useState<'approve' | 'reject' | null>(null);

  const { data: requests, isLoading } = useAllRequests(
    statusFilter === 'ALL' ? undefined : statusFilter
  );
  const { data: pendingCount } = usePendingRequestsCount();
  const updateMutation = useUpdateRequestStatus();
  const { toast } = useToast();

  const handleAction = async () => {
    if (!selectedRequest || !actionType) return;

    // Read the request before the list refetches, so the toast can name the
    // team and the change the admin now has to make.
    const request = requests?.find((r) => r.id === selectedRequest);

    // Every approval has follow-up work in Timeslots, so every approval gets
    // its own toast and the mutation's generic one is suppressed.
    const isApproval = actionType === 'approve';

    try {
      await updateMutation.mutateAsync({
        id: selectedRequest,
        status: isApproval ? 'APPROVED' : 'DENIED',
        admin_notes: adminNotes || undefined,
        suppressSuccessToast: isApproval && Boolean(request),
      });
    } catch {
      // The mutation already raised a destructive toast. Leave the dialog open
      // so the admin can retry or cancel, rather than resetting as if it
      // worked. See UX audit A-05.
      return;
    }

    // Approving only flips a status word: nothing in the schedule moves. Send
    // the admin to where the change is made, carrying the night, the team and
    // the block, so it is one press when they get there. See UX audit A-05/L4.
    if (isApproval && request) {
      const { search, description } = buildTimeslotHandoff(request);
      toast({
        title: 'Request approved',
        description,
        action: (
          <ToastAction altText="Open Timeslots" onClick={() => switchAdminTab('timeslots', search)}>
            Open Timeslots
          </ToastAction>
        ),
      });
    }

    setSelectedRequest(null);
    setAdminNotes('');
    setActionType(null);
  };

  const openActionDialog = (requestId: string, action: 'approve' | 'reject') => {
    setSelectedRequest(requestId);
    setActionType(action);
    setAdminNotes('');
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 pb-4">
        <CardTitle className="flex items-center gap-2">
          <Inbox className="size-5" />
          Team Requests
          {pendingCount !== undefined && pendingCount > 0 && (
            <Badge variant="destructive" className="ml-2 shrink-0 whitespace-nowrap">
              {pendingCount} pending
            </Badge>
          )}
        </CardTitle>
        <StatusFilterSelect value={statusFilter} onChange={setStatusFilter} />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : requests && requests.length > 0 ? (
          <div className="space-y-3">
            {requests.map((request) => (
              <div
                key={request.id}
                className={cn(
                  'border rounded-lg p-4 space-y-3',
                  request.status === 'PENDING' && 'border-amber-500/50 bg-amber-500/5'
                )}
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 grow basis-64 space-y-1">
                    <RequestBadges request={request} />
                    <p className="text-sm text-muted-foreground" suppressHydrationWarning>
                      Submitted {formatWithPattern(request.created_at, "MMM d, yyyy 'at' h:mm a")}
                      {request.submitted_by_name && ` by ${request.submitted_by_name}`}
                    </p>
                  </div>

                  {/* Actions for pending requests */}
                  {request.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-success hover:text-success hover:bg-success/10"
                        onClick={() => openActionDialog(request.id, 'approve')}
                      >
                        <Check className="size-4 mr-1" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-destructive-text hover:text-destructive-text hover:bg-destructive/10"
                        onClick={() => openActionDialog(request.id, 'reject')}
                      >
                        <X className="size-4 mr-1" />
                        Reject
                      </Button>
                    </div>
                  )}
                </div>

                {/* Request details */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                  {request.match_date && (
                    <div>
                      <span className="text-muted-foreground">Date:</span>{' '}
                      <span className="font-medium" suppressHydrationWarning>
                        {formatDatelineDate(request.match_date)}
                      </span>
                    </div>
                  )}
                  {request.current_timeslot && (
                    <div>
                      <span className="text-muted-foreground">Current:</span>{' '}
                      <span className="font-medium">{request.current_timeslot}</span>
                    </div>
                  )}
                  {request.requested_timeslot && (
                    <div>
                      <span className="text-muted-foreground">Requested:</span>{' '}
                      <span className="font-medium">{request.requested_timeslot}</span>
                    </div>
                  )}
                </div>

                {/* Reason */}
                {request.reason && (
                  <div className="text-sm">
                    <span className="text-muted-foreground">Reason:</span>{' '}
                    <span>{request.reason}</span>
                  </div>
                )}

                {/* Admin notes */}
                {request.admin_notes && (
                  <div className="text-sm bg-muted/50 p-2 rounded">
                    <span className="text-muted-foreground">Admin notes:</span>{' '}
                    <span>{request.admin_notes}</span>
                  </div>
                )}

                {/* Processed info */}
                {request.processed_at && (
                  <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                    Processed {formatWithPattern(request.processed_at, "MMM d, yyyy 'at' h:mm a")}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            <Clock className="size-12 mx-auto mb-3 opacity-50" />
            <p>No requests found</p>
            {statusFilter !== 'ALL' && <p className="text-sm mt-1">Try changing the filter</p>}
          </div>
        )}
      </CardContent>

      {/* Action Dialog */}
      <RequestActionDialog
        open={Boolean(selectedRequest)}
        onClose={() => setSelectedRequest(null)}
        actionType={actionType}
        adminNotes={adminNotes}
        onAdminNotesChange={setAdminNotes}
        onConfirm={handleAction}
        isPending={updateMutation.isPending}
      />
    </Card>
  );
};

export default RequestsTab;

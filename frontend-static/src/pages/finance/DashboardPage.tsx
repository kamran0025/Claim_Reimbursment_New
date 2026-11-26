import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { ErrorState } from '@/components/common/ErrorState';
import { PageSpinner } from '@/components/ui/Spinner';
import { Button } from '@/components/ui/Button';
import { useFinanceDashboard, useSendReminderEmails } from '@/features/finance/hooks/useFinance';
import { useToast } from '@/app/toast';
import { formatInr } from '@/utils/format';
import { CLAIM_STATUS_LABELS, ClaimStatus } from '@/types/enums';

export function FinanceDashboardPage() {
  const { data, isLoading, isError, error, refetch } = useFinanceDashboard();
  const toast = useToast();
  const sendReminders = useSendReminderEmails();

  const onSendReminders = async () => {
    try {
      const result = await sendReminders.run();
      if (result.claimsReminded === 0) {
        toast.success('No reminders to send', 'There are no claims awaiting a decision.');
      } else if (result.emailsFailed > 0) {
        toast.error(
          'Some reminders failed',
          `${result.emailsSent} sent, ${result.emailsFailed} failed for ${result.claimsReminded} claim(s).`,
        );
      } else {
        toast.success('Reminder emails sent', `${result.emailsSent} email(s) sent for ${result.claimsReminded} pending claim(s).`);
      }
    } catch (err) {
      toast.error('Could not send reminders', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div>
      <PageHeader
        title="Finance Dashboard"
        subtitle="Organization-wide claim overview."
        actions={
          <Button size="sm" onClick={onSendReminders} isLoading={sendReminders.isPending}>
            Send Reminder Emails
          </Button>
        }
      />

      {isLoading && <PageSpinner />}
      {isError && <ErrorState error={error} onRetry={() => refetch()} />}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatCard label="Total claims" value={data.totalClaims} accent="slate" />
            <StatCard label="Total approved" value={formatInr(data.totalApprovedAmount)} accent="green" />
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4">
            {Object.entries(data.counts)
              .filter(([status]) => status !== ClaimStatus.DRAFT)
              .map(([status, count]) => (
                <StatCard key={status} label={CLAIM_STATUS_LABELS[status as keyof typeof CLAIM_STATUS_LABELS]} value={count} />
              ))}
          </div>
        </>
      )}
    </div>
  );
}

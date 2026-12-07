import { Chip } from '@mui/material';

const styles = {
  Draft: 'default',
  'Needs review': 'warning',
  'In review': 'warning',
  'Sent back': 'error',
  Approved: 'success',
  Scheduled: 'success',
  Published: 'success',
  Posted: 'success',
};
const labels = { 'In review': 'With the Approver', 'Needs review': 'Ready for your review', Posted: 'Posted on your accounts' };

export default function StatusChip({ status }) {
  return <Chip size="small" variant="outlined" label={labels[status] || status} color={styles[status] || 'default'} />;
}

const STYLES = {
  HELD: 'text-amber-700 bg-amber-50',
  CONFIRMED: 'text-primary-700 bg-primary-50',
  CANCELLED: 'text-urgency-high bg-urgency-highBg',
  COMPLETED: 'text-urgency-low bg-urgency-lowBg',
  EXPIRED: 'text-muted bg-line/60',
  NO_SHOW: 'text-muted bg-line/60',
};

export default function StatusBadge({ status }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${STYLES[status] || 'bg-line text-muted'}`}>
      {status?.toLowerCase().replace('_', ' ')}
    </span>
  );
}

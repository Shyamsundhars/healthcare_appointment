const STYLES = {
  LOW: 'text-urgency-low bg-urgency-lowBg',
  MEDIUM: 'text-urgency-medium bg-urgency-mediumBg',
  HIGH: 'text-urgency-high bg-urgency-highBg',
};

const LABELS = { LOW: 'Low urgency', MEDIUM: 'Medium urgency', HIGH: 'High urgency' };

export default function UrgencyBadge({ level }) {
  if (!level) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${STYLES[level] || STYLES.MEDIUM}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {LABELS[level] || level}
    </span>
  );
}

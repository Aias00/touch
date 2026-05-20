export function JsonPreview({
  value,
  placeholder,
  metadata,
  className,
}: {
  value: string;
  placeholder?: string;
  metadata?: Record<string, any>;
  className?: string;
}) {
  if (!value) {
    if (placeholder) {
      return <div className={className}>{placeholder}</div>;
    }

    return null;
  }

  if (typeof value !== 'string') {
    return <div className={className}>{value}</div>;
  }

  let displayValue = value;
  try {
    displayValue = JSON.stringify(JSON.parse(value), null, 2);
  } catch (error) {
    displayValue = value;
  }

  return <pre className={className}>{displayValue}</pre>;
}

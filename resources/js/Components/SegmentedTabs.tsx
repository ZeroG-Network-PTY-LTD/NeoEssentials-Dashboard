import { LucideIcon } from 'lucide-react';

export interface SegmentedTabOption<T extends string> {
  id: T;
  label: string;
  /** Accepted for compatibility; not drawn (Ground Station has no decorative icons). */
  icon?: LucideIcon;
}

/**
 * Ground Station switchbank built from a radio group (one choice, arrow keys move it).
 * The checked segment inverts; labels render mono uppercase. Props unchanged.
 */
export default function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  name,
}: {
  tabs: SegmentedTabOption<T>[];
  value: T;
  onChange: (id: T) => void;
  name: string;
}) {
  return (
    <div role="radiogroup" className="switchbank flex-wrap">
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <label key={tab.id}>
            <input
              type="radio"
              name={name}
              checked={active}
              onChange={() => onChange(tab.id)}
              className="sr-only"
            />
            {tab.label}
          </label>
        );
      })}
    </div>
  );
}

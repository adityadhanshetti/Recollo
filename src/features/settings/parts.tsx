import { useId, type ReactNode } from "react";
import { Switch } from "../../components/ui/Switch";

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-soft">{title}</h2>
      <div className="divide-y divide-line rounded-xl pane border border-line bg-card">{children}</div>
    </section>
  );
}

interface RowProps {
  title: string;
  detail: string;
  children: (titleId: string, detailId: string) => ReactNode;
}

export function Row({ title, detail, children }: RowProps) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6 p-4">
      <div>
        <h3 id={`${id}-title`} className="font-medium">
          {title}
        </h3>
        <p id={`${id}-detail`} className="text-soft">
          {detail}
        </p>
      </div>
      {children(`${id}-title`, `${id}-detail`)}
    </div>
  );
}

interface SwitchRowProps {
  title: string;
  detail: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function SwitchRow({ title, detail, checked, onChange }: SwitchRowProps) {
  return (
    <Row title={title} detail={detail}>
      {(titleId, detailId) => <Switch checked={checked} labelledBy={titleId} describedBy={detailId} onChange={onChange} />}
    </Row>
  );
}

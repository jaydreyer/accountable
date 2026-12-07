import type { ReactNode } from "react";
import { Dialog } from "radix-ui";
import { Icon } from "./Icon";

/** A panel that slides in from the right, for forms (spec "Forms"). */
export function SidePanel({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="side-panel" aria-describedby={undefined}>
          <div className="side-panel-head">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="btn btn-plain" aria-label="Close">
              <Icon name="close" />
            </Dialog.Close>
          </div>
          <div className="side-panel-body">{children}</div>
          {footer && <div className="side-panel-foot">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

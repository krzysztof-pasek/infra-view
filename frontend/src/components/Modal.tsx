import type { ReactNode } from "react";

function openModal(dialog: HTMLDialogElement) {
  dialog.showModal();
  dialog.querySelector<HTMLElement>(".small input, .close")?.focus();
  return () => dialog.close();
}

type Props = {
  title: string;
  action?: ReactNode;
  small?: boolean;
  error?: string;
  onClose: () => void;
  children: ReactNode;
};

export function Modal({ title, action, small, error, onClose, children }: Props) {
  const buttons = (
    <div className="toolbar">
      {action}
      <button className="close" onClick={onClose}>
        Zamknij
      </button>
    </div>
  );

  return (
    <dialog
      ref={openModal}
      className={small ? "glass small" : "glass"}
      aria-label={title}
      closedby="any"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClose={event => {
        if (!event.currentTarget.open) {
          event.currentTarget.showModal();
          onClose();
        }
      }}
    >
      <div className="modal-header">
        <h2>{title}</h2>
        {!small && buttons}
      </div>

      {children}
      {error && (
        <p className="orange" role="alert">
          {error}
        </p>
      )}
      {small && buttons}
    </dialog>
  );
}

type ConfirmProps = {
  title: string;
  text: string;
  button: string;
  onYes: () => void;
  onNo: () => void;
};

export function Confirm({ title, text, button, onYes, onNo }: ConfirmProps) {
  const yes = (
    <button className="primary" onClick={onYes}>
      {button}
    </button>
  );

  return (
    <Modal title={title} action={yes} small onClose={onNo}>
      <p>{text}</p>
    </Modal>
  );
}

export function Waiting() {
  return (
    <dialog ref={openModal} className="glass waiting" closedby="none">
      <p className="status" role="status">
        <span className="spinner" />
        Oczekiwanie na połączenie z serwerem
      </p>
    </dialog>
  );
}
